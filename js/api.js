/**
 * ============================================================================
 * Couple Finance v1.1.0 — api.js
 * Klien REST API GAS (anti-preflight text/plain) + Lapisan SWR Cache, Dedupe,
 * Write-Epoch, Batcher per-tik, Prefetch Niat, & Boot 1 Panggilan (gas-scale-turbo2)
 * ============================================================================
 */
(function (global) {
  'use strict';

  var CFG = global.APP_CONFIG || {};

  function debounce(fn, ms) {
    var t;
    return function () {
      var a = arguments, s = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(s, a); }, ms);
    };
  }

  function hashData(d) {
    var s = JSON.stringify(d || '');
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return h;
  }

  var BACA = {};
  function aksiBaca(daftar) {
    daftar.split(/\s+/).forEach(function (a) { if (a) BACA[a] = 1; });
  }
  aksiBaca('auth.status auth.boot bundle.utama aruskas.list darurat.list dca.list harga.list pengaturan.ambil migrasi.pindai notif.kuras audit.list sistem.backupJson dividen.list');

  function ApiError(code, message, fields) {
    this.code = code || 'SERVER';
    this.message = message || 'Terjadi kesalahan pada server.';
    this.fields = fields || null;
  }
  ApiError.prototype = Object.create(Error.prototype);

  function jeda(ms) {
    return new Promise(function (ok) { setTimeout(ok, ms); });
  }

  // Bilah loading tipis di bagian atas layar
  var Muat = {
    aktif: 0,
    mulai: function () {
      this.aktif++;
      var bar = document.getElementById('loading-bar');
      var fill = document.getElementById('bar-muat');
      if (bar) bar.classList.add('loading');
      if (fill) fill.style.width = '72%';
    },
    selesai: function () {
      this.aktif = Math.max(0, this.aktif - 1);
      if (this.aktif > 0) return;
      var bar = document.getElementById('loading-bar');
      var fill = document.getElementById('bar-muat');
      if (fill) fill.style.width = '100%';
      setTimeout(function () {
        if (Muat.aktif === 0 && bar) {
          bar.classList.remove('loading');
          if (fill) fill.style.width = '0%';
        }
      }, 200);
    }
  };

  var API = {
    token: '',
    putus: false,
    lastMs: 0,
    versiServer: '',
    isConfigured: function () {
      var u = String((global.APP_CONFIG && global.APP_CONFIG.GAS_URL) || '').trim();
      return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u);
    },
    panggil: function (action, payload, o) {
      o = o || {};
      var self = this;
      var copyPayload = payload ? JSON.parse(JSON.stringify(payload)) : {};
      if (!BACA[action] && action !== 'batch' && !copyPayload.clientTxId && !copyPayload.id) {
        copyPayload.clientTxId = 'tx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      }
      var req = { action: action, token: this.token, payload: copyPayload };
      if (o.sesudah) req.payload._sesudah = o.sesudah;
      if (!o.diam) Muat.mulai();

      return this._kirim(req, o, 0).then(function (res) {
        if (!o.diam) Muat.selesai();
        if (res.tokenBaru) {
          self.token = res.tokenBaru;
          Sesi.simpanToken(res.tokenBaru);
        }
        if (res.ms != null) self.lastMs = res.ms;
        if (res.v) self.versiServer = res.v;
        if (res.nq > 0) kurasNotif();
        if (!res.ok) {
          var er = res.error || {};
          if (er.code === 'AUTH_REQUIRED' && action !== 'auth.login' && action !== 'auth.status') {
            Sesi.berakhir(er.message);
          }
          throw new ApiError(er.code, er.message, er.fields);
        }
        if (!BACA[action] && action !== 'batch') {
          Data.setelahTulis(o.sesudah, res.sesudah);
        }
        return o.lengkap ? res : res.data;
      }, function (err) {
        if (!o.diam) Muat.selesai();
        throw err instanceof ApiError ? err : new ApiError('JARINGAN', (err && err.message) || 'Koneksi gagal.');
      });
    },
    _kirim: function (req, o, coba) {
      var self = this;
      // Mode Demo eksplisit oleh pengguna
      if (global.CFLogic && global.CFLogic.isDemoMode()) {
        return jeda(45).then(function () {
          return global.CFLogic.demoHandle(req);
        });
      }
      var gasUrl = String((global.APP_CONFIG && global.APP_CONFIG.GAS_URL) || '').trim();
      if (!this.isConfigured()) {
        return Promise.reject(new ApiError('NOT_CONFIGURED', 'URL backend Apps Script belum diisi di js/config.js.'));
      }

      var ctrl = global.AbortController ? new AbortController() : null;
      var batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, o.batasMs || 45000);
      var bolehUlang = BACA[req.action] || req.action === 'batch';

      return fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // Wajib text/plain agar bebas preflight CORS
        body: JSON.stringify(req),
        redirect: 'follow',
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) {
        clearTimeout(batas);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }).then(function (t) {
        try { return JSON.parse(t); }
        catch (e) { throw new Error('Respons bukan JSON. Pastikan URL /exec dan akses "Siapa saja".'); }
      }).then(function (res) {
        self.putus = false;
        if (!res.ok && res.error && res.error.code === 'SERVER_BUSY' && coba < 2) {
          return jeda(700 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        }
        return res;
      }, function (err) {
        clearTimeout(batas);
        if (bolehUlang && coba < 2) {
          return jeda(600 * (coba + 1)).then(function () { return self._kirim(req, o, coba + 1); });
        }
        self.putus = true;
        throw new ApiError(
          'JARINGAN',
          (err && err.name === 'AbortError')
            ? 'Server tidak merespons (batas waktu). Coba lagi.'
            : 'Tidak dapat terhubung ke server Apps Script.'
        );
      });
    },
    hangatkan: function (lingkup) {
      if (!this.isConfigured() || (global.CFLogic && global.CFLogic.isDemoMode())) return;
      try {
        var k = 'cf_warm_' + lingkup;
        var t = +sessionStorage.getItem(k) || 0;
        if (Date.now() - t < 240000) return;
        sessionStorage.setItem(k, String(Date.now()));
        fetch(global.APP_CONFIG.GAS_URL + '?w=' + encodeURIComponent(lingkup), { mode: 'no-cors' }).catch(function () {});
      } catch (e) {}
    }
  };

  var kurasNotif = debounce(function () {
    API.panggil('notif.kuras', {}, { diam: true }).catch(function () {});
  }, 600);

  var Data = {
    c: {},
    inflight: {},
    epoch: 0,
    dipakai: {},
    antre: null,
    SEGAR: 30000,
    kunci: function (a, p) {
      return a + '|' + JSON.stringify(p || {});
    },
    ambil: function (a, p, o) {
      o = o || {};
      var k = this.kunci(a, p);
      var e = this.c[k];
      var segar = o.ttl == null ? this.SEGAR : o.ttl;
      this.dipakai[k] = 1;
      if (e && !o.paksa && !e.tulis && !(p && p._fresh)) {
        if (e.basi || (Date.now() - e.t > segar)) {
          this._jaringan(a, p, k, true);
        }
        return Promise.resolve(e.d);
      }
      return this._jaringan(a, p, k, false);
    },
    _jaringan: function (a, p, k, latar) {
      var self = this;
      var ep = this.epoch;
      if (this.inflight[k]) return this.inflight[k];
      var pr = this._antre(a, p, latar).then(function (d) {
        delete self.inflight[k];
        if (ep !== self.epoch && latar) return d;
        var lama = self.c[k];
        var h = hashData(d);
        self.c[k] = { d: d, t: Date.now(), h: h };
        self.simpanSesi();
        if (latar && lama && lama.h !== h && self.dipakai[k] && global.Router && global.Router.segarkanDiam) {
          global.Router.segarkanDiam();
        }
        return d;
      }, function (er) {
        delete self.inflight[k];
        if (latar) return null;
        throw er;
      });
      this.inflight[k] = pr;
      return pr;
    },
    _antre: function (a, p, diam) {
      var self = this;
      return new Promise(function (ok, gagal) {
        if (!self.antre) {
          self.antre = [];
          setTimeout(function () { self._kirimAntre(); }, 0);
        }
        self.antre.push({ a: a, p: p, ok: ok, gagal: gagal, diam: diam });
      });
    },
    _kirimAntre: function () {
      var q = this.antre;
      this.antre = null;
      while (q && q.length) {
        var paket = q.splice(0, 10);
        if (paket.length === 1) {
          var j = paket[0];
          API.panggil(j.a, j.p, { diam: j.diam }).then(j.ok, j.gagal);
          continue;
        }
        (function (pk) {
          API.panggil('batch', {
            calls: pk.map(function (x) { return { action: x.a, payload: x.p }; })
          }, { diam: pk.every(function (x) { return x.diam; }) }).then(function (hasil) {
            pk.forEach(function (x, i) {
              var r = (hasil && hasil[i]) || {};
              if (r.tokenBaru) {
                API.token = r.tokenBaru;
                Sesi.simpanToken(r.tokenBaru);
              }
              if (r.ok) x.ok(r.data);
              else {
                if (r.error && r.error.code === 'AUTH_REQUIRED') Sesi.berakhir(r.error.message);
                x.gagal(new ApiError((r.error || {}).code, (r.error || {}).message));
              }
            });
          }, function (er) {
            pk.forEach(function (x) { x.gagal(er); });
          });
        })(paket);
      }
    },
    setelahTulis: function (minta, hasil) {
      this.epoch++;
      var c = this.c;
      var self = this;
      Object.keys(c).forEach(function (k) { c[k].basi = true; c[k].tulis = true; });
      (hasil || []).forEach(function (r, i) {
        var q = minta && minta[i];
        if (r && r.ok && q) {
          self.c[self.kunci(q[0], q[1])] = { d: r.data, t: Date.now(), h: hashData(r.data) };
        }
      });
      this.simpanSesi();
    },
    hapusSemua: function () {
      this.c = {};
      this.inflight = {};
      this.epoch++;
      try { sessionStorage.removeItem('cf_swr_' + Sesi.uid); } catch (e) {}
    },
    prefetch: function (daftar, segera) {
      var self = this;
      var f = function () {
        (daftar || []).forEach(function (x) {
          var k = self.kunci(x[0], x[1]);
          if (!self.c[k] && !self.inflight[k]) self._jaringan(x[0], x[1] || {}, k, true);
        });
      };
      if (segera) f();
      else if (global.requestIdleCallback) requestIdleCallback(f, { timeout: 2500 });
      else setTimeout(f, 900);
    },
    simpanSesi: debounce(function () {
      try {
        var o = {};
        Object.keys(Data.c).sort(function (a, b) { return Data.c[b].t - Data.c[a].t; }).slice(0, 30).forEach(function (k) {
          o[k] = Data.c[k];
        });
        sessionStorage.setItem('cf_swr_' + Sesi.uid, JSON.stringify(o));
      } catch (e) {}
    }, 800),
    pulihkanSesi: function () {
      try {
        var o = JSON.parse(sessionStorage.getItem('cf_swr_' + Sesi.uid) || '{}');
        Object.keys(o).forEach(function (k) {
          o[k].basi = true;
          Data.c[k] = o[k];
        });
      } catch (e) {}
    }
  };

  var SESI_KEY = 'cf_session_v1';
  var Sesi = {
    uid: 'guest',
    onExpire: null,
    aktif: function () {
      try {
        var raw = sessionStorage.getItem(SESI_KEY);
        if (!raw) return null;
        var s = JSON.parse(raw);
        if (s && s.token && s.me) {
          API.token = s.token;
          this.uid = s.me.profil || 'Suami';
          return s;
        }
      } catch (e) {}
      return null;
    },
    simpan: function (token, me) {
      API.token = token;
      this.uid = (me && me.profil) || 'Suami';
      try {
        sessionStorage.setItem(SESI_KEY, JSON.stringify({ token: token, me: me }));
      } catch (e) {}
    },
    simpanToken: function (token) {
      var cur = this.aktif();
      if (cur) this.simpan(token, cur.me);
    },
    bootTersimpan: function () {
      try {
        var raw = sessionStorage.getItem('cf_boot_' + this.uid);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    },
    terapkanBoot: function (b) {
      try { sessionStorage.setItem('cf_boot_' + this.uid, JSON.stringify(b)); } catch (e) {}
    },
    masuk: function (profil, pin) {
      Data.hapusSemua();
      return T('auth.login', { profil: profil, pin: pin }, {
        lengkap: true,
        sesudah: [['auth.boot', {}], ['bundle.utama', {}]]
      }).then(function (res) {
        Sesi.simpan(res.data.token, res.data.me);
        var boot = res.sesudah && res.sesudah[0];
        var bundle = res.sesudah && res.sesudah[1];
        if (bundle && bundle.ok) {
          Data.c[Data.kunci('bundle.utama', {})] = { d: bundle.data, t: Date.now(), h: hashData(bundle.data) };
          Data.simpanSesi();
        }
        if (boot && boot.ok) {
          Sesi.terapkanBoot(boot.data);
          return boot.data;
        }
        return API.panggil('auth.boot', {}).then(function (b) {
          Sesi.terapkanBoot(b);
          return b;
        });
      });
    },
    gantiProfil: function (profil) {
      return T('auth.gantiProfil', { profil: profil }).then(function (res) {
        Sesi.simpan(res.token || API.token, res.me);
        var b = Sesi.bootTersimpan();
        if (b) { b.me = res.me; Sesi.terapkanBoot(b); }
        return res.me;
      });
    },
    keluar: function () {
      Data.hapusSemua();
      try {
        sessionStorage.removeItem(SESI_KEY);
        sessionStorage.removeItem('cf_boot_Suami');
        sessionStorage.removeItem('cf_boot_Istri');
      } catch (e) {}
      API.token = '';
      this.uid = 'guest';
    },
    berakhir: function (msg) {
      this.keluar();
      if (typeof this.onExpire === 'function') this.onExpire(msg || 'Sesi berakhir. Silakan masukkan PIN kembali.');
    }
  };

  function Q(a, p, o) { return Data.ambil(a, p, o); }
  function T(a, p, o) { return API.panggil(a, p, o); }

  global.Muat = Muat;
  global.API = API;
  global.Data = Data;
  global.Sesi = Sesi;
  global.Q = Q;
  global.T = T;
  global.ApiError = ApiError;
  global.aksiBaca = aksiBaca;
  global.hashData = hashData;
})(window);

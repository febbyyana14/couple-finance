/**
 * ============================================================================
 * Couple Finance v1.1.0 — router.js
 * Router SPA Instan (Skeleton tertunda 90ms, Penjaga seq, Segarkan Diam, Prefetch Niat)
 * ============================================================================
 */
(function (global) {
  'use strict';

  var rute = {};
  var seq = 0;
  var aktifId = 'dashboard';
  var HST = {};
  var debounceSegar = null;

  function parseHash() {
    var h = String(global.location.hash || '#/dashboard').replace(/^#\/?/, '');
    var parts = h.split('?');
    var id = parts[0] || 'dashboard';
    var q = {};
    if (parts[1]) {
      parts[1].split('&').forEach(function (kv) {
        var pair = kv.split('=');
        if (pair[0]) q[decodeURIComponent(pair[0])] = decodeURIComponent(pair[1] || '');
      });
    }
    if (!rute[id]) id = 'dashboard';
    return { id: id, q: q };
  }

  function buatSkeletonHtml() {
    return '<div class="page-stack">' +
      '<div class="kpi-grid-4">' +
        '<div class="card skeleton" style="height:110px"></div>' +
        '<div class="card skeleton" style="height:110px"></div>' +
        '<div class="card skeleton" style="height:110px"></div>' +
        '<div class="card skeleton" style="height:110px"></div>' +
      '</div>' +
      '<div class="card skeleton" style="height:260px"></div>' +
    '</div>';
  }

  var Router = {
    HST: HST,
    onNavigate: null,
    daftar: function (id, cfg) {
      rute[id] = cfg;
    },
    aktif: function () {
      return aktifId;
    },
    arah: function (id, q) {
      var qs = '';
      if (q && Object.keys(q).length) {
        qs = '?' + Object.keys(q).map(function (k) {
          return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]);
        }).join('&');
      }
      var targetHash = '#/' + id + qs;
      if (global.location.hash === targetHash) {
        this.tampilkan();
      } else {
        global.location.hash = targetHash;
      }
    },
    tampilkan: function (opts) {
      opts = opts || {};
      var parsed = parseHash();
      var id = parsed.id;
      var def = rute[id];
      if (!def) return;

      aktifId = id;
      if (typeof this.onNavigate === 'function') this.onNavigate(id);

      var mySeq = ++seq;
      var mainEl = document.getElementById('app-main');
      if (!mainEl) return;

      var offDom = document.createElement('div');
      var nantiList = [];
      var ctx = {
        id: id,
        q: parsed.q,
        el: offDom,
        basi: function () { return mySeq !== seq; },
        nanti: function (fn) { if (typeof fn === 'function') nantiList.push(fn); }
      };

      var skelTimer = null;
      if (!opts.diam) {
        skelTimer = setTimeout(function () {
          if (mySeq === seq && mainEl) {
            mainEl.innerHTML = buatSkeletonHtml();
          }
        }, 90);
      } else {
        mainEl.classList.add('is-reloading');
      }

      var scrollBefore = opts.diam ? global.scrollY : 0;

      Promise.resolve(def.render(ctx)).then(function () {
        if (skelTimer) clearTimeout(skelTimer);
        if (mySeq !== seq) return;
        mainEl.classList.remove('is-reloading');
        mainEl.innerHTML = '';
        while (offDom.firstChild) mainEl.appendChild(offDom.firstChild);
        nantiList.forEach(function (fn) { try { fn(mainEl); } catch (e) { console.error(e); } });
        if (opts.diam) global.scrollTo(0, scrollBefore);
        else global.scrollTo(0, 0);
      }).catch(function (err) {
        if (skelTimer) clearTimeout(skelTimer);
        if (mySeq !== seq) return;
        mainEl.classList.remove('is-reloading');
        console.error('Render error:', err);
        mainEl.innerHTML = '<div class="card"><div class="empty-state"><h3>Gagal Memuat Halaman</h3><p>' +
          String((err && err.message) || 'Terjadi kesalahan jaringan.') +
          '</p><button class="btn btn-primary" onclick="Router.muatUlang()">Coba Lagi</button></div></div>';
      });
    },
    segarkanDiam: function () {
      clearTimeout(debounceSegar);
      var self = this;
      debounceSegar = setTimeout(function () {
        self.tampilkan({ diam: true });
      }, 120);
    },
    muatUlang: function () {
      this.tampilkan({ diam: true });
    }
  };

  // Prefetch saat kursor mendekat / sentuhan jari / fokus keyboard pada tautan menu
  var niatTerakhir = {};
  ['mouseover', 'touchstart', 'focusin'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href^="#/"]') : null;
      if (!a) return;
      var id = a.getAttribute('href').slice(2).split(/[?/]/)[0];
      var d = rute[id];
      if (!d || !d.muat || !global.Data || !global.Sesi || !global.Sesi.aktif()) return;
      if (Date.now() - (niatTerakhir[id] || 0) < 30000) return;
      niatTerakhir[id] = Date.now();
      global.Data.prefetch(d.muat({}), true);
    }, { passive: true });
  });

  global.addEventListener('hashchange', function () {
    if (global.Sesi && global.Sesi.aktif()) Router.tampilkan();
  });

  global.Router = Router;
})(window);

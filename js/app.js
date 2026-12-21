/**
 * ============================================================================
 * Couple Finance v1.1.0 — app.js
 * Pengendali Antarmuka SPA Lengkap (6 Layar Stitch, Modal, Kompresi Struk,
 * Export CSV UTF-8 BOM, Laporan Bulanan PDF A4, Dark Mode, & Pencarian Global)
 * ============================================================================
 */
(function (global) {
  'use strict';

  var selectedProfile = 'Suami';
  var authNames = { Suami: 'Suami', Istri: 'Istri' };
  var authAvatars = { Suami: '', Istri: '' };
  var appBranding = { nama: 'Couple Finance', tagline: 'Keuangan Transparan, Tumbuh Bersama', logo: '' };
  var pinBuffer = '';
  var authVerifying = false;
  var authLocked = false;
  var saldoTersembunyi = false;
  var lockTimerId = null;

  function terapkanBranding(info) {
    if (info) {
      if (info.nama || info.app || info.NamaAplikasi) appBranding.nama = info.nama || info.app || info.NamaAplikasi;
      if (info.tagline !== undefined || info.TaglineAplikasi !== undefined) appBranding.tagline = info.tagline !== undefined ? info.tagline : info.TaglineAplikasi;
      if (info.logo !== undefined || info.logoData !== undefined || info.LogoAplikasiData !== undefined) {
        appBranding.logo = info.logo !== undefined ? info.logo : (info.logoData !== undefined ? info.logoData : info.LogoAplikasiData);
      }
      if (info.avatarSuami !== undefined || info.AvatarSuamiData !== undefined) authAvatars.Suami = info.avatarSuami !== undefined ? info.avatarSuami : info.AvatarSuamiData;
      if (info.avatarIstri !== undefined || info.AvatarIstriData !== undefined) authAvatars.Istri = info.avatarIstri !== undefined ? info.avatarIstri : info.AvatarIstriData;
    }
    if (appBranding.nama) document.title = appBranding.nama + ' — ' + (appBranding.tagline || 'Keuangan Pasangan');
    ['#auth-brand-name', '#sidebar-brand-title', '#mobile-brand-title'].forEach(function (sel) {
      var el = $(sel);
      if (el) el.textContent = appBranding.nama || 'Couple Finance';
    });
    if ($('#auth-brand-tagline')) $('#auth-brand-tagline').textContent = appBranding.tagline || 'Keuangan Transparan, Tumbuh Bersama';
    ['#auth-logo-icon', '#sidebar-logo-box', '#mobile-logo-box'].forEach(function (sel) {
      var box = $(sel);
      if (!box) return;
      if (appBranding.logo) {
        box.innerHTML = '<img src="' + esc(appBranding.logo) + '" alt="Logo" style="width:100%;height:100%;object-fit:cover;border-radius:inherit" />';
      } else {
        box.innerHTML = global.Ikon('logo', sel === '#auth-logo-icon' ? 20 : 22);
      }
    });
  }

  function kompresIkonKecil(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !file.type || file.type.indexOf('image/') !== 0) {
        return reject(new Error('Pilih berkas gambar (PNG/JPG/WebP).'));
      }
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          var size = 128;
          var canvas = document.createElement('canvas');
          canvas.width = size; canvas.height = size;
          var ctx2d = canvas.getContext('2d');
          var minSide = Math.min(img.width, img.height);
          var sx = (img.width - minSide) / 2, sy = (img.height - minSide) / 2;
          ctx2d.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = function () { reject(new Error('Gagal memproses gambar.')); };
        img.src = ev.target.result;
      };
      reader.onerror = function () { reject(new Error('Gagal membaca berkas.')); };
      reader.readAsDataURL(file);
    });
  }

  try {
    saldoTersembunyi = sessionStorage.getItem('cf_hide_balance') === '1';
  } catch (e) {}

  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function isiSlotIkon(root) {
    $$('[data-icon-slot]', root).forEach(function (el) {
      var name = el.getAttribute('data-icon-slot');
      var sz = name === 'logo' ? 22 : (name === 'plus' ? 22 : 18);
      if (name === 'theme') {
        var dark = document.documentElement.classList.contains('dark');
        el.innerHTML = global.Ikon(dark ? 'sun' : 'moon', 18);
      } else {
        el.innerHTML = global.Ikon(name, sz);
      }
    });
    var authLogo = $('#auth-logo-icon');
    if (authLogo && !authLogo.innerHTML) authLogo.innerHTML = global.Ikon('logo', 20);
  }

  function toast(msg, type) {
    type = type || 'success';
    var root = $('#toast-root');
    if (!root) return;
    var item = document.createElement('div');
    item.className = 'toast-item toast-' + type;
    var iconName = type === 'error' ? 'alert' : (type === 'warning' ? 'alert' : (type === 'info' ? 'info' : 'check'));
    item.innerHTML = '<span class="toast-icon">' + global.Ikon(iconName, 16) + '</span><span>' + esc(msg) + '</span>';
    root.appendChild(item);
    setTimeout(function () {
      item.style.opacity = '0';
      item.style.transform = 'translateY(-6px)';
      setTimeout(function () { item.remove(); }, 220);
    }, 3200);
  }

  function toggleTheme() {
    var html = document.documentElement;
    var isDark = html.classList.toggle('dark');
    try { sessionStorage.setItem('cf_theme', isDark ? 'dark' : 'light'); } catch (e) {}
    isiSlotIkon(document);
  }

  function hariIni() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function maskMoney(str) {
    return saldoTersembunyi ? 'Rp ••••••••' : str;
  }

  function formatTglDMY(iso) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? (m[3] + '-' + m[2] + '-' + m[1]) : String(iso || '');
  }

  function formatRibuanInput(v) {
    var s = String(v === undefined || v === null ? '' : v).trim();
    if (!s) return '';
    var neg = s.charAt(0) === '-';
    var digits = s.replace(/\D/g, '');
    if (!digits) return neg ? '-' : '';
    return (neg ? '-' : '') + digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function parseUang(v) {
    var s = String(v === undefined || v === null ? '' : v).trim();
    if (!s) return 0;
    var neg = s.charAt(0) === '-';
    var digits = s.replace(/\D/g, '');
    if (!digits) return 0;
    return (neg ? -1 : 1) * Number(digits);
  }

  function ikatInputRibuan(root) {
    $$('.cf-money-input', root).forEach(function (inp) {
      if (inp.value) inp.value = formatRibuanInput(inp.value);
    });
  }

  function parseListPeng(val, fallback) {
    if (Array.isArray(val) && val.length) return val.slice();
    if (typeof val === 'string' && val.trim().charAt(0) === '[') {
      try {
        var arr = JSON.parse(val);
        if (Array.isArray(arr) && arr.length) return arr;
      } catch (e) {}
    }
    return fallback.slice();
  }

  function badgePelaku(p) {
    var cls = p === 'Istri' ? 'badge-istri' : (p === 'Suami' ? 'badge-suami' : (p === 'Anak' ? 'badge-warning' : 'badge-bersama'));
    return '<span class="badge ' + cls + '">' + esc(p || 'Bersama') + '</span>';
  }

  // ============================================================================
  // KOMPRESI GAMBAR BUKTI TRANSAKSI DI BROWSER (Canvas max 1024px JPEG 0.75)
  // ============================================================================
  function kompresGambar(file) {
    return new Promise(function (resolve, reject) {
      if (!file || !file.type || file.type.indexOf('image/') !== 0) {
        return reject(new Error('Pilih berkas gambar (JPG/PNG/WebP).'));
      }
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          var maxDim = 1024;
          var w = img.width, h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) { h = Math.round(h * maxDim / w); w = maxDim; }
            else { w = Math.round(w * maxDim / h); h = maxDim; }
          }
          var canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          var ctx2d = canvas.getContext('2d');
          ctx2d.drawImage(img, 0, 0, w, h);
          var dataUrl = canvas.toDataURL('image/jpeg', 0.75);
          resolve({
            base64: dataUrl.split(',')[1],
            mimeType: 'image/jpeg',
            fileName: 'bukti_' + Date.now() + '.jpg',
            previewUrl: dataUrl
          });
        };
        img.onerror = function () { reject(new Error('Gagal memproses gambar.')); };
        img.src = ev.target.result;
      };
      reader.onerror = function () { reject(new Error('Gagal membaca berkas.')); };
      reader.readAsDataURL(file);
    });
  }

  // ============================================================================
  // EXPORT CSV (UTF-8 BOM KOMPATIBEL EXCEL)
  // ============================================================================
  function unduhCSV(filename, headers, rows) {
    var escapeCell = function (v) {
      var s = String(v === undefined || v === null ? '' : v);
      if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    };
    var csv = '\uFEFF' + headers.map(escapeCell).join(',') + '\r\n' +
      rows.map(function (r) { return r.map(escapeCell).join(','); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
    toast('Berkas CSV berhasil diunduh.', 'success');
  }

  // ============================================================================
  // MODAL ENGINE
  // ============================================================================
  function bukaModal(judul, bodyHtml, footerHtml, lebarBesar) {
    var root = $('#modal-root');
    if (!root) return;
    root.innerHTML =
      '<div class="modal-dialog ' + (lebarBesar ? 'modal-lg' : '') + '">' +
        '<div class="modal-header">' +
          '<h3 class="modal-title">' + esc(judul) + '</h3>' +
          '<button type="button" class="icon-btn-sm" id="modal-close-x" aria-label="Tutup">' + global.Ikon('x', 18) + '</button>' +
        '</div>' +
        '<div class="modal-body">' + bodyHtml + '</div>' +
        (footerHtml ? '<div class="modal-footer">' + footerHtml + '</div>' : '') +
      '</div>';
    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');
    ikatInputRibuan(root);
    $('#modal-close-x').onclick = tutupModal;
    root.onclick = function (e) { if (e.target === root) tutupModal(); };
  }

  function tutupModal() {
    var root = $('#modal-root');
    if (!root) return;
    root.classList.add('hidden');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '';
  }

  // ============================================================================
  // SCREEN 1: AUTH & PROFILE LOCK (Minimalist Premium Banking)
  // ============================================================================
  function sinkronDotsPin(shake) {
    var dots = $$('#pin-dots-wrap .auth3-dot');
    dots.forEach(function (d, idx) {
      d.classList.toggle('filled', idx < pinBuffer.length);
    });
    var kb = $('#pin-kb-input');
    if (kb) kb.value = pinBuffer;
    if (shake) {
      var row = $('#pin-dots-wrap');
      if (row) {
        row.classList.remove('shake');
        void row.offsetWidth;
        row.classList.add('shake');
      }
    }
  }

  function setAuthKeypadDisabled(disabled) {
    $$('#auth-view .auth3-key').forEach(function (k) { k.disabled = !!disabled; });
  }

  function nilaiPin() {
    return pinBuffer;
  }

  function bersihkanPin(shake) {
    pinBuffer = '';
    sinkronDotsPin(!!shake);
  }

  function tampilkanCooldown(sisaDetik) {
    clearInterval(lockTimerId);
    var banner = $('#pin-lockout-banner');
    var timerEl = $('#pin-cooldown-timer');
    if (!banner || !timerEl) return;
    if (!sisaDetik || sisaDetik <= 0) {
      authLocked = false;
      banner.classList.add('hidden');
      setAuthKeypadDisabled(false);
      return;
    }
    authLocked = true;
    banner.classList.remove('hidden');
    setAuthKeypadDisabled(true);
    var rem = Math.ceil(sisaDetik);
    var tick = function () {
      var m = String(Math.floor(rem / 60)).padStart(2, '0');
      var s = String(rem % 60).padStart(2, '0');
      timerEl.textContent = m + ':' + s;
      if (rem <= 0) {
        clearInterval(lockTimerId);
        authLocked = false;
        banner.classList.add('hidden');
        setAuthKeypadDisabled(false);
      }
      rem--;
    };
    tick();
    lockTimerId = setInterval(tick, 1000);
  }

  function pilihProfilAuth(profil) {
    selectedProfile = profil === 'Istri' ? 'Istri' : 'Suami';
    var nama = authNames[selectedProfile] || selectedProfile;
    var av = $('#auth-active-avatar');
    var nm = $('#auth-active-name');
    var rl = $('#auth-active-role');
    if (av) {
      var avImg = authAvatars[selectedProfile];
      if (avImg) {
        av.innerHTML = '<img src="' + esc(avImg) + '" alt="' + esc(nama) + '" style="width:100%;height:100%;object-fit:cover;border-radius:9999px" />';
      } else {
        av.textContent = String(nama).charAt(0).toUpperCase();
      }
      av.classList.toggle('istri', selectedProfile === 'Istri');
    }
    if (nm) nm.textContent = nama;
    if (rl) rl.textContent = selectedProfile;
  }

  function bukaModalGantiProfil() {
    var html =
      '<div class="auth3-sheet-list" role="radiogroup" aria-label="Pilih Profil Pasangan">' +
        ['Suami', 'Istri'].map(function (p) {
          var nama = authNames[p] || p;
          var active = selectedProfile === p;
          return '<button type="button" class="auth3-sheet-item ' + (active ? 'active' : '') + '" data-pick-profil="' + p + '" role="radio" aria-checked="' + (active ? 'true' : 'false') + '">' +
            '<div class="auth3-profile-left">' +
              '<div class="auth3-avatar ' + (p === 'Istri' ? 'istri' : '') + '">' + esc(String(nama).charAt(0).toUpperCase()) + '</div>' +
              '<div class="auth3-profile-meta">' +
                '<div class="auth3-profile-name">' + esc(nama) + '</div>' +
                '<div class="auth3-profile-role">' + esc(p) + '</div>' +
              '</div>' +
            '</div>' +
            (active ? '<span class="badge badge-emerald" style="gap:4px">' + global.Ikon('check', 14) + '<span>Aktif</span></span>' : '<span class="card-subtitle">Pilih</span>') +
          '</button>';
        }).join('') +
      '</div>';
    bukaModal('Pilih Profil Aktif', html, '<button type="button" class="btn btn-secondary" id="sheet-prof-batal">Tutup</button>');
    $('#sheet-prof-batal').onclick = tutupModal;
    $$('[data-pick-profil]').forEach(function (btn) {
      btn.onclick = function () {
        pilihProfilAuth(btn.getAttribute('data-pick-profil'));
        bersihkanPin(false);
        tutupModal();
      };
    });
  }

  function bukaModalLupaPin() {
    var demo = global.CFLogic.isDemoMode();
    var html =
      '<div class="page-stack">' +
        '<div class="form-group"><label class="form-label" for="rec-profil">1. Pilih Profil</label>' +
          '<select id="rec-profil" class="form-select">' +
            '<option value="Suami" ' + (selectedProfile === 'Suami' ? 'selected' : '') + '>' + esc(authNames.Suami) + ' (Suami)</option>' +
            '<option value="Istri" ' + (selectedProfile === 'Istri' ? 'selected' : '') + '>' + esc(authNames.Istri) + ' (Istri)</option>' +
          '</select>' +
        '</div>' +
        '<div class="alert-banner alert-warning">' +
          '<span class="alert-icon">' + global.Ikon('shield', 16) + '</span>' +
          '<p class="alert-text"><b>Kebijakan Keamanan:</b> Couple Finance menyimpan PIN menggunakan hash HMAC-SHA256 + salt di server (tidak pernah disimpan dalam teks polos). Layanan OTP email/SMS belum tersedia di backend.</p>' +
        '</div>' +
        (demo
          ? '<div class="alert-banner alert-emerald"><span class="alert-icon">' + global.Ikon('check', 16) + '</span><p class="alert-text">Anda sedang dalam <b>Mode Demo</b>. PIN default Mode Demo adalah <b>123456</b>.</p></div>'
          : '<div class="card" style="padding:14px;background:var(--bg-surface-low);box-shadow:none">' +
              '<div style="font-weight:700;font-size:13.5px;margin-bottom:6px">Opsi A — Reset Total (Lupa PIN Lama)</div>' +
              '<p class="card-subtitle" style="line-height:1.5;margin:0">Buka project <b>Google Apps Script</b> pemilik akun &rarr; jalankan fungsi <code>resetPinKeluarga()</code> &rarr; lihat <b>Execution Log</b> untuk mendapatkan PIN 6-digit baru yang aman dan membuka kunci.</p>' +
            '</div>' +
            '<div class="card" style="padding:14px;box-shadow:none">' +
              '<div style="font-weight:700;font-size:13.5px;margin-bottom:10px">Opsi B — Ganti PIN (Verifikasi PIN Saat Ini)</div>' +
              '<div class="page-stack" style="gap:10px">' +
                '<div class="form-group"><label class="form-label" for="rec-pin-lama">PIN Saat Ini (6 digit)</label><input id="rec-pin-lama" type="password" inputmode="numeric" maxlength="6" class="form-input tabular-nums" placeholder="••••••" /></div>' +
                '<div class="form-grid-2">' +
                  '<div class="form-group"><label class="form-label" for="rec-pin-baru">PIN Baru (6 digit)</label><input id="rec-pin-baru" type="password" inputmode="numeric" maxlength="6" class="form-input tabular-nums" placeholder="••••••" /></div>' +
                  '<div class="form-group"><label class="form-label" for="rec-pin-konf">Konfirmasi PIN Baru</label><input id="rec-pin-konf" type="password" inputmode="numeric" maxlength="6" class="form-input tabular-nums" placeholder="••••••" /></div>' +
                '</div>' +
                '<div id="rec-err" class="alert-banner alert-critical hidden"><span class="alert-text"></span></div>' +
              '</div>' +
            '</div>') +
      '</div>';

    var footer = '<button type="button" class="btn btn-secondary" id="rec-tutup">Tutup</button>' +
      (demo ? '' : '<button type="button" class="btn btn-primary" id="rec-simpan">Verifikasi &amp; Simpan PIN Baru</button>');

    bukaModal('Pemulihan PIN Keamanan', html, footer);
    $('#rec-tutup').onclick = tutupModal;

    var btnSimpan = $('#rec-simpan');
    if (btnSimpan) {
      btnSimpan.onclick = function () {
        var pL = ($('#rec-pin-lama').value || '').trim();
        var pB = ($('#rec-pin-baru').value || '').trim();
        var pK = ($('#rec-pin-konf').value || '').trim();
        var errBox = $('#rec-err');
        function showErr(m) {
          errBox.classList.remove('hidden');
          errBox.querySelector('.alert-text').textContent = m;
        }
        if (!/^\d{6}$/.test(pL)) return showErr('Masukkan 6 digit PIN saat ini untuk verifikasi.');
        if (!/^\d{6}$/.test(pB)) return showErr('PIN baru harus tepat 6 digit angka.');
        if (pB !== pK) return showErr('Konfirmasi PIN baru tidak cocok.');
        errBox.classList.add('hidden');
        btnSimpan.disabled = true; btnSimpan.textContent = 'Menyimpan...';
        var prof = $('#rec-profil').value;
        global.Sesi.masuk(prof, pL).then(function () {
          return global.T('auth.gantiPin', { targetProfil: prof, pinLama: pL, pinBaru: pB });
        }).then(function () {
          global.Sesi.keluar();
          tutupModal();
          pilihProfilAuth(prof);
          bersihkanPin(false);
          toast('PIN berhasil diperbarui! Silakan masuk dengan PIN baru.', 'success');
        }).catch(function (err) {
          btnSimpan.disabled = false; btnSimpan.textContent = 'Verifikasi & Simpan PIN Baru';
          showErr(err.message || 'Verifikasi PIN gagal.');
        });
      };
    }
  }

  function kirimLoginPin() {
    if (authVerifying || authLocked) return;
    if (pinBuffer.length !== 6) return;
    authVerifying = true;
    setAuthKeypadDisabled(true);
    var hint = $('#pin-verifying-hint');
    if (hint) hint.classList.remove('hidden');
    $('#pin-error-banner').classList.add('hidden');

    global.Sesi.masuk(selectedProfile, pinBuffer).then(function (boot) {
      authVerifying = false;
      setAuthKeypadDisabled(false);
      if (hint) hint.classList.add('hidden');
      bersihkanPin(false);
      masukKeShell(boot);
      toast('Selamat datang, ' + ((boot && boot.me && boot.me.nama) || selectedProfile) + '!', 'success');
    }).catch(function (err) {
      authVerifying = false;
      setAuthKeypadDisabled(false);
      if (hint) hint.classList.add('hidden');
      bersihkanPin(true);
      if (err.fields && err.fields.sisaDetik) tampilkanCooldown(err.fields.sisaDetik);
      var errEl = $('#pin-error-banner');
      errEl.innerHTML = '<span class="alert-icon">' + global.Ikon('alert', 16) + '</span><p class="alert-text">' + esc(err.message) + '</p>';
      errEl.classList.remove('hidden');
    });
  }

  function perbaruiBannerDemoAuth() {
    var banner = $('#auth-demo-banner');
    var sec = $('#auth-demo-secondary');
    var configured = global.API.isConfigured();
    var demo = global.CFLogic.isDemoMode();

    if (demo) {
      if (banner) {
        banner.classList.remove('hidden');
        banner.innerHTML =
          '<div class="demo-callout-top"><span class="demo-callout-title">Mode Demo Interaktif Aktif</span>' +
          '<button type="button" class="btn btn-sm btn-secondary" id="btn-exit-demo">Keluar Demo</button></div>' +
          '<div class="demo-callout-desc">Data tersimpan sementara di browser. PIN Demo: <span class="demo-pin-chip tabular-nums">123456</span></div>';
        $('#btn-exit-demo').onclick = function () {
          global.CFLogic.setDemoMode(false);
          perbaruiBannerDemoAuth();
        };
      }
      if (sec) sec.classList.add('hidden');
    } else if (!configured) {
      if (banner) {
        banner.classList.remove('hidden');
        banner.innerHTML =
          '<div class="demo-callout-top"><span class="demo-callout-title">Backend GAS Belum Terhubung</span>' +
          '<button type="button" class="btn btn-sm btn-primary" id="btn-enter-demo">Coba Mode Demo</button></div>' +
          '<div class="demo-callout-desc">URL <code>/exec</code> belum diisi di <code>js/config.js</code>. Anda tetap dapat menguji seluruh fitur via Mode Demo (PIN: <b>123456</b>).</div>';
        $('#btn-enter-demo').onclick = function () {
          global.CFLogic.setDemoMode(true);
          perbaruiBannerDemoAuth();
          toast('Mode Demo diaktifkan. Gunakan PIN 123456.', 'info');
        };
      }
      if (sec) sec.classList.add('hidden');
    } else {
      if (banner) banner.classList.add('hidden');
      if (sec) {
        sec.classList.remove('hidden');
        sec.innerHTML = '<button type="button" class="btn btn-sm btn-secondary" id="btn-enter-demo-sec">Coba Mode Demo Interaktif</button>';
        $('#btn-enter-demo-sec').onclick = function () {
          global.CFLogic.setDemoMode(true);
          perbaruiBannerDemoAuth();
          toast('Mode Demo diaktifkan. Gunakan PIN 123456.', 'info');
        };
      }
    }
  }

  function tampilkanAuthView(pesanError) {
    $('#auth-view').classList.remove('hidden');
    $('#app-shell').classList.add('hidden');
    perbaruiBannerDemoAuth();
    bersihkanPin();
    var errEl = $('#pin-error-banner');
    if (errEl) {
      if (pesanError) {
        errEl.innerHTML = '<span class="alert-icon">' + global.Ikon('alert', 16) + '</span><p class="alert-text">' + esc(pesanError) + '</p>';
        errEl.classList.remove('hidden');
      } else {
        errEl.classList.add('hidden');
      }
    }
    if (global.API.isConfigured() || global.CFLogic.isDemoMode()) {
      global.API.hangatkan('app');
      global.API.panggil('auth.status', {}, { diam: true }).then(function (st) {
        if (st) {
          terapkanBranding(st);
          if (st.pasangan) {
            authNames.Suami = st.pasangan.NamaSuami || 'Suami';
            authNames.Istri = st.pasangan.NamaIstri || 'Istri';
            pilihProfilAuth(selectedProfile);
          }
          if (st.terkunci && st.sisaDetik > 0) {
            tampilkanCooldown(st.sisaDetik);
          }
        }
      }).catch(function () {});
    }
  }

  function masukKeShell(boot) {
    $('#auth-view').classList.add('hidden');
    $('#app-shell').classList.remove('hidden');
    perbaruiHeaderShell(boot);
    global.Router.tampilkan();

    // Idle prefetch semua tab utama agar perpindahan menu 0ms
    global.Data.prefetch([['bundle.utama', {}]]);
  }

  function perbaruiHeaderShell(boot) {
    var sesi = global.Sesi.aktif();
    var me = (boot && boot.me) || (sesi && sesi.me) || { profil: 'Suami', nama: 'Suami' };
    var pas = (boot && boot.pasangan) || { NamaSuami: 'Andi', NamaIstri: 'Sari' };
    var pengBoot = (boot && boot.pengaturan) || {};
    terapkanBranding(Object.assign({}, (boot && boot.branding) || {}, pengBoot));

    var av = $('#topbar-profile-avatar');
    var lbl = $('#topbar-profile-label');
    if (av) {
      var avTop = authAvatars[me.profil];
      if (avTop) {
        av.innerHTML = '<img src="' + esc(avTop) + '" alt="' + esc(me.nama || me.profil) + '" style="width:100%;height:100%;object-fit:cover;border-radius:9999px" />';
      } else {
        av.textContent = (me.nama || me.profil || 'S').charAt(0).toUpperCase();
      }
      av.className = 'switcher-avatar ' + (me.profil === 'Istri' ? 'switcher-avatar-istri' : 'switcher-avatar-suami');
    }
    if (lbl) lbl.textContent = me.nama || me.profil;
    if ($('#sidebar-couple-names')) $('#sidebar-couple-names').textContent = (pas.NamaSuami || 'Suami') + ' & ' + (pas.NamaIstri || 'Istri');
    if ($('#menu-name-suami')) $('#menu-name-suami').textContent = pas.NamaSuami || 'Suami';
    if ($('#menu-name-istri')) $('#menu-name-istri').textContent = pas.NamaIstri || 'Istri';
    if ($('#check-profile-suami')) $('#check-profile-suami').classList.toggle('hidden', me.profil !== 'Suami');
    if ($('#check-profile-istri')) $('#check-profile-istri').classList.toggle('hidden', me.profil !== 'Istri');

    var demoStrip = $('#shell-demo-strip');
    if (demoStrip) {
      if (global.CFLogic.isDemoMode()) {
        demoStrip.classList.remove('hidden');
        demoStrip.innerHTML = '<span>Anda sedang menggunakan <b>Mode Demo Interaktif</b> (data simulasi di browser).</span>' +
          '<button type="button" class="btn btn-sm btn-secondary" id="btn-shell-exit-demo">Keluar Demo</button>';
        $('#btn-shell-exit-demo').onclick = function () {
          global.CFLogic.setDemoMode(false);
          global.Sesi.keluar();
          tampilkanAuthView();
        };
        if ($('#sync-status-pill-text')) $('#sync-status-pill-text').textContent = 'Demo';
        if ($('#sync-status-desc')) $('#sync-status-desc').textContent = 'Simulasi lokal di browser aktif.';
      } else {
        demoStrip.classList.add('hidden');
        if ($('#sync-status-pill-text')) $('#sync-status-pill-text').textContent = 'Aktif';
        if ($('#sync-status-desc')) $('#sync-status-desc').textContent = 'Terhubung ke Google Sheets & PropertiesService.';
      }
    }
  }

  // ============================================================================
  // MODAL FORMS: ARUS KAS, DANA DARURAT, DCA, UPDATE HARGA
  // ============================================================================
  function bukaModalArusKas(bundle, editItem, defaultTipe) {
    var peng = (bundle && bundle.pengaturan) || {};
    var sesi = global.Sesi.aktif();
    var pelakuDefault = (sesi && sesi.me && sesi.me.profil) || 'Suami';
    var item = editItem || {
      Tanggal: hariIni(),
      Tipe: defaultTipe || 'Pengeluaran',
      Kategori: '',
      SifatPengeluaran: 'Wajib/Tetap',
      Nominal: '',
      SumberDana: (peng.DaftarSumberDana || [])[0] || 'Rekening Bersama',
      DompetTujuan: (peng.DaftarSumberDana || [])[1] || '',
      Pelaku: pelakuDefault,
      Catatan: '',
      LinkBukti: ''
    };

    var katMasuk = Array.isArray(peng.DaftarKategoriPemasukan) ? peng.DaftarKategoriPemasukan : ['Gaji Suami', 'Gaji Istri', 'Bonus & THR', 'Lainnya'];
    var katKeluar = Array.isArray(peng.DaftarKategoriPengeluaran) ? peng.DaftarKategoriPengeluaran : ['Kebutuhan Pokok', 'Cicilan KPR', 'Belanja Bulanan', 'Kuliner & Hiburan', 'Lainnya'];
    var sumberList = Array.isArray(peng.DaftarSumberDana) ? peng.DaftarSumberDana : ['Rekening Bersama', 'Rekening Suami', 'Rekening Istri', 'Dompet Digital', 'Tunai'];

    var html =
      '<form id="form-aruskas" class="page-stack" novalidate>' +
        '<div class="segmented-control" id="ak-tipe-seg">' +
          [['Pemasukan', 'Pemasukan'], ['Pengeluaran', 'Pengeluaran'], ['Transfer', 'Transfer'], ['Reimburse', 'Penggantian'], ['Penyesuaian', 'Penyesuaian']].map(function (t) {
            return '<button type="button" class="seg-btn ' + (item.Tipe === t[0] ? 'active' : '') + '" data-tipe="' + t[0] + '">' + t[1] + '</button>';
          }).join('') +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="ak-tgl">Tanggal</label><input id="ak-tgl" type="date" class="form-input" value="' + esc(item.Tanggal) + '" required /></div>' +
          '<div class="form-group"><label class="form-label" for="ak-nominal">Nominal (Rp)</label><input id="ak-nominal" type="text" inputmode="numeric" class="form-input tabular-nums cf-money-input" placeholder="0" value="' + esc(formatRibuanInput(item.Nominal)) + '" required /></div>' +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group" id="ak-kat-wrap"><label class="form-label" for="ak-kat">Kategori</label><select id="ak-kat" class="form-select"></select></div>' +
          '<div class="form-group" id="ak-sifat-wrap"><label class="form-label" for="ak-sifat">Sifat Pengeluaran</label>' +
            '<select id="ak-sifat" class="form-select">' +
              '<option value="Wajib/Tetap" ' + (item.SifatPengeluaran === 'Wajib/Tetap' ? 'selected' : '') + '>Wajib / Tetap</option>' +
              '<option value="Gaya Hidup/Opsional" ' + (item.SifatPengeluaran === 'Gaya Hidup/Opsional' ? 'selected' : '') + '>Gaya Hidup / Opsional</option>' +
            '</select></div>' +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="ak-sumber">Sumber Dana / Dompet</label><select id="ak-sumber" class="form-select">' +
            sumberList.map(function (s) { return '<option value="' + esc(s) + '" ' + (item.SumberDana === s ? 'selected' : '') + '>' + esc(s) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="form-group hidden" id="ak-tujuan-wrap"><label class="form-label" for="ak-tujuan">Dompet Tujuan</label><select id="ak-tujuan" class="form-select">' +
            sumberList.map(function (s) { return '<option value="' + esc(s) + '" ' + (item.DompetTujuan === s ? 'selected' : '') + '>' + esc(s) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="form-group" id="ak-pelaku-wrap"><label class="form-label" for="ak-pelaku">Pelaku</label><select id="ak-pelaku" class="form-select">' +
            ['Suami', 'Istri', 'Bersama'].map(function (p) { return '<option value="' + p + '" ' + (item.Pelaku === p ? 'selected' : '') + '>' + p + '</option>'; }).join('') +
          '</select></div>' +
        '</div>' +
        '<div class="form-group"><label class="form-label" for="ak-catatan">Catatan</label><input id="ak-catatan" type="text" class="form-input" placeholder="Misal: Belanja Bulanan Superindo" value="' + esc(item.Catatan) + '" /></div>' +
      '</form>';

    var footer =
      '<button type="button" class="btn btn-secondary" id="ak-batal">Batal</button>' +
      '<button type="button" class="btn btn-primary" id="ak-simpan">' + (editItem ? 'Simpan Perubahan' : 'Simpan Transaksi') + '</button>';

    bukaModal(editItem ? 'Edit Transaksi Arus Kas' : 'Catat Transaksi Arus Kas', html, footer);

    var curTipe = item.Tipe || 'Pengeluaran';
    function sinkronFormTipe() {
      var katSel = $('#ak-kat');
      var opts = curTipe === 'Pemasukan' ? katMasuk : (curTipe === 'Transfer' ? ['Transfer Antar Dompet'] : (curTipe === 'Reimburse' ? ['Penggantian'] : (curTipe === 'Penyesuaian' ? ['Penyesuaian Saldo'] : katKeluar)));
      katSel.innerHTML = opts.map(function (k) {
        return '<option value="' + esc(k) + '" ' + (item.Kategori === k ? 'selected' : '') + '>' + esc(k) + '</option>';
      }).join('');
      var sifatWrap = $('#ak-sifat-wrap');
      var sifatSel = $('#ak-sifat');
      var sifatLbl = $('label[for="ak-sifat"]');
      if (curTipe === 'Penyesuaian') {
        sifatWrap.classList.remove('hidden');
        if (sifatLbl) sifatLbl.textContent = 'Arah Penyesuaian';
        sifatSel.innerHTML =
          '<option value="Tambah" ' + (item.SifatPengeluaran !== 'Kurang' ? 'selected' : '') + '>Tambah Saldo (+)</option>' +
          '<option value="Kurang" ' + (item.SifatPengeluaran === 'Kurang' ? 'selected' : '') + '>Kurang Saldo (-)</option>';
      } else {
        sifatWrap.classList.toggle('hidden', curTipe !== 'Pengeluaran');
        if (sifatLbl) sifatLbl.textContent = 'Sifat Pengeluaran';
        sifatSel.innerHTML =
          '<option value="Wajib/Tetap" ' + (item.SifatPengeluaran === 'Wajib/Tetap' ? 'selected' : '') + '>Wajib / Tetap</option>' +
          '<option value="Gaya Hidup/Opsional" ' + (item.SifatPengeluaran === 'Gaya Hidup/Opsional' ? 'selected' : '') + '>Gaya Hidup / Opsional</option>';
      }
      $('#ak-tujuan-wrap').classList.toggle('hidden', curTipe !== 'Transfer');
    }
    sinkronFormTipe();

    $$('#ak-tipe-seg .seg-btn').forEach(function (b) {
      b.onclick = function () {
        curTipe = b.getAttribute('data-tipe');
        $$('#ak-tipe-seg .seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        sinkronFormTipe();
      };
    });

    $('#ak-batal').onclick = tutupModal;
    $('#ak-simpan').onclick = function () {
      var nom = parseUang($('#ak-nominal').value);
      if (!nom || nom <= 0) return toast('Nominal harus lebih dari 0.', 'error');
      var btn = $('#ak-simpan');
      btn.disabled = true; btn.textContent = 'Menyimpan...';
      var pay = {
        id: editItem ? editItem.ID : undefined,
        tanggal: $('#ak-tgl').value || hariIni(),
        tipe: curTipe,
        kategori: $('#ak-kat').value,
        sifatPengeluaran: (curTipe === 'Pengeluaran' || curTipe === 'Penyesuaian') ? $('#ak-sifat').value : '',
        nominal: nom,
        sumberDana: $('#ak-sumber').value,
        dompetTujuan: curTipe === 'Transfer' ? $('#ak-tujuan').value : '',
        pelaku: $('#ak-pelaku').value,
        catatan: $('#ak-catatan').value.trim(),
        linkBukti: item.LinkBukti || ''
      };
      global.T('aruskas.simpan', pay, { sesudah: [['bundle.utama', {}]] }).then(function () {
        tutupModal();
        toast('Transaksi berhasil disimpan!', 'success');
        global.Router.muatUlang();
      }).catch(function (err) {
        btn.disabled = false; btn.textContent = 'Simpan Transaksi';
        toast(err.message, 'error');
      });
    };
  }

  function bukaModalDarurat(bundle, defaultTipe) {
    var peng = (bundle && bundle.pengaturan) || {};
    var sesi = global.Sesi.aktif();
    var instList = parseListPeng(peng.DaftarInstrumenDarurat, ['RDPU / Reksa Dana', 'Kantong Darurat Bank', 'Deposito', 'Tabungan Bersama', 'Tunai (Cash)', 'Lainnya']);
    var sumberList = parseListPeng(peng.DaftarSumberDana, ['Rekening Bersama', 'Rekening Suami', 'Rekening Istri', 'Dompet Digital', 'Tunai']);
    var curTipe = defaultTipe || 'Setor';

    var html =
      '<div class="page-stack">' +
        '<div class="segmented-control" id="dd-tipe-seg">' +
          '<button type="button" class="seg-btn ' + (curTipe === 'Setor' ? 'active' : '') + '" data-tipe="Setor">Setor Dana</button>' +
          '<button type="button" class="seg-btn ' + (curTipe === 'Tarik' ? 'active' : '') + '" data-tipe="Tarik">Tarik Darurat</button>' +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="dd-tgl">Tanggal</label><input id="dd-tgl" type="date" class="form-input" value="' + hariIni() + '" /></div>' +
          '<div class="form-group"><label class="form-label" for="dd-nominal">Nominal (Rp)</label><input id="dd-nominal" type="text" inputmode="numeric" class="form-input tabular-nums cf-money-input" placeholder="0" /></div>' +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="dd-inst">Instrumen Penyimpanan</label><select id="dd-inst" class="form-select">' +
            instList.map(function (i) { return '<option value="' + esc(i) + '">' + esc(i) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="form-group"><label class="form-label" for="dd-pelaku">Pelaku</label><select id="dd-pelaku" class="form-select">' +
            ['Suami', 'Istri', 'Bersama'].map(function (p) { return '<option value="' + p + '" ' + ((sesi && sesi.me && sesi.me.profil === p) ? 'selected' : '') + '>' + p + '</option>'; }).join('') +
          '</select></div>' +
        '</div>' +
        '<div class="form-group"><label class="form-label" for="dd-sumber-kas">Sumber Kas (Anti Double-Counting)</label><select id="dd-sumber-kas" class="form-select">' +
          '<option value="">Tidak link ke dompet kas (catat mutasi saja)</option>' +
          sumberList.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + '</option>'; }).join('') +
        '</select><span class="form-hint">Jika dipilih, otomatis membuat Transfer antar dompet agar kas &amp; dana darurat tidak terhitung ganda.</span></div>' +
        '<div class="form-group"><label class="form-label" for="dd-catatan">Catatan</label><input id="dd-catatan" type="text" class="form-input" placeholder="Misal: Alokasi rutin gaji bulanan" /></div>' +
      '</div>';

    bukaModal('Catat Mutasi Dana Darurat', html,
      '<button type="button" class="btn btn-secondary" id="dd-batal">Batal</button>' +
      '<button type="button" class="btn btn-primary" id="dd-simpan">Simpan Mutasi</button>');

    $$('#dd-tipe-seg .seg-btn').forEach(function (b) {
      b.onclick = function () {
        curTipe = b.getAttribute('data-tipe');
        $$('#dd-tipe-seg .seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
      };
    });

    $('#dd-batal').onclick = tutupModal;
    $('#dd-simpan').onclick = function () {
      var nom = parseUang($('#dd-nominal').value);
      if (!nom || nom <= 0) return toast('Nominal harus lebih dari 0.', 'error');
      var btn = $('#dd-simpan');
      btn.disabled = true; btn.textContent = 'Menyimpan...';
      global.T('darurat.simpan', {
        tanggal: $('#dd-tgl').value || hariIni(),
        tipe: curTipe,
        nominal: nom,
        instrumen: $('#dd-inst').value,
        pelaku: $('#dd-pelaku').value,
        sumberKas: $('#dd-sumber-kas').value,
        catatan: $('#dd-catatan').value.trim()
      }, { sesudah: [['bundle.utama', {}]] }).then(function () {
        tutupModal();
        toast('Mutasi Dana Darurat tersimpan!', 'success');
        global.Router.muatUlang();
      }).catch(function (err) {
        btn.disabled = false; btn.textContent = 'Simpan Mutasi';
        toast(err.message, 'error');
      });
    };
  }

  function bukaModalDCA(bundle, defaultAset, editItem) {
    var sesi = global.Sesi.aktif();
    var peng = (bundle && bundle.pengaturan) || {};
    var sumberList = Array.isArray(peng.DaftarSumberDana) ? peng.DaftarSumberDana : ['Rekening Bersama', 'Rekening Suami', 'Rekening Istri', 'Dompet Digital', 'Tunai'];
    var item = editItem || {};
    var curAset = item.Aset || defaultAset || 'Saham';
    var curAksi = item.Aksi || 'Beli';
    var defTicker = item.Ticker || (curAset === 'BTC' ? 'BTC' : (curAset === 'Emas' ? 'ANTAM' : 'BBCA'));

    var html =
      '<div class="page-stack">' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label">Kelas Aset</label>' +
            '<div class="segmented-control" id="dca-aset-seg">' +
              ['Emas', 'Saham', 'BTC'].map(function (a) {
                return '<button type="button" class="seg-btn ' + (curAset === a ? 'active' : '') + '" data-aset="' + a + '">' + a + '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
          '<div class="form-group"><label class="form-label">Aksi</label>' +
            '<div class="segmented-control" id="dca-aksi-seg">' +
              '<button type="button" class="seg-btn ' + (curAksi === 'Beli' ? 'active' : '') + '" data-aksi="Beli">Beli</button>' +
              '<button type="button" class="seg-btn ' + (curAksi === 'Jual' ? 'active' : '') + '" data-aksi="Jual">Jual</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="dca-tgl">Tanggal</label><input id="dca-tgl" type="date" class="form-input" value="' + esc(item.Tanggal || hariIni()) + '" /></div>' +
          '<div class="form-group"><label class="form-label" for="dca-ticker">Ticker / Kode Aset</label><input id="dca-ticker" type="text" class="form-input" value="' + esc(defTicker) + '" placeholder="ANTAM / BBCA / BTC" style="text-transform:uppercase" /></div>' +
        '</div>' +
        '<div class="form-group" id="dca-mode-wrap" style="margin-bottom:0;' + (curAset === 'BTC' ? 'display:none' : '') + '"><label class="form-label">Cara Input Harga</label>' +
          '<div class="segmented-control" id="dca-mode-seg">' +
            '<button type="button" class="seg-btn ' + ((editItem && curAset !== 'BTC') || curAset === 'Saham' ? 'active' : '') + '" data-mode="satuan">Harga Satuan (per Unit)</button>' +
            '<button type="button" class="seg-btn ' + (curAset === 'BTC' || (!editItem && curAset !== 'Saham') ? 'active' : '') + '" data-mode="total">Total Rupiah Dibayar</button>' +
          '</div>' +
        '</div>' +
        '<div class="form-grid-3">' +
          '<div class="form-group"><label class="form-label" id="dca-unit-lbl" for="dca-unit">Jumlah (Lot)</label><input id="dca-unit" type="number" step="any" min="0" class="form-input tabular-nums" placeholder="1" value="' + esc(item.JumlahUnit || '') + '" /></div>' +
          '<div class="form-group"><label class="form-label" id="dca-harga-lbl" for="dca-harga">Harga / Lembar (Rp)</label><input id="dca-harga" type="text" inputmode="numeric" class="form-input tabular-nums cf-money-input" placeholder="10.000" value="' + esc(formatRibuanInput(curAset === 'BTC' ? (item.TotalNominal || '') : (item.HargaSatuan || ''))) + '" /></div>' +
          '<div class="form-group"><label class="form-label" for="dca-fee">Biaya Admin (Rp)</label><input id="dca-fee" type="text" inputmode="numeric" class="form-input tabular-nums cf-money-input" value="' + esc(formatRibuanInput(item.BiayaAdmin != null ? item.BiayaAdmin : 0)) + '" /></div>' +
        '</div>' +
        '<div class="formula-preview-box" id="dca-formula-preview">Total Nominal: <b>Rp 0</b></div>' +
        (!editItem ? (
          '<div class="form-group"><label class="form-label" for="dca-sumber-kas">Sumber Kas (Anti Double-Counting)</label><select id="dca-sumber-kas" class="form-select">' +
            '<option value="">Tidak link ke dompet kas (catat investasi saja)</option>' +
            sumberList.map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + '</option>'; }).join('') +
          '</select><span class="form-hint">Jika dipilih, otomatis membuat Transfer antar dompet agar kas &amp; portofolio tidak terhitung ganda.</span></div>'
        ) : '') +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="dca-pelaku">Pelaku / Pemilik</label><select id="dca-pelaku" class="form-select">' +
            ['Suami', 'Istri', 'Bersama', 'Anak'].map(function (p) { return '<option value="' + p + '" ' + ((item.Pelaku || (sesi && sesi.me && sesi.me.profil)) === p ? 'selected' : '') + '>' + p + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="form-group"><label class="form-label" for="dca-catatan">Platform / Catatan</label><input id="dca-catatan" type="text" class="form-input" placeholder="Stockbit / Pegadaian / Pintu" value="' + esc(item.Catatan || '') + '" /></div>' +
        '</div>' +
      '</div>';

    bukaModal(editItem ? 'Edit Transaksi Investasi' : 'Catat Transaksi Investasi', html,
      '<button type="button" class="btn btn-secondary" id="dca-batal">Batal</button>' +
      '<button type="button" class="btn btn-primary" id="dca-simpan">' + (editItem ? 'Simpan Perubahan' : 'Simpan Investasi') + '</button>', true);

    var curModeHarga = curAset === 'BTC' ? 'total' : ((editItem || curAset === 'Saham') ? 'satuan' : 'total');
    function resolveHargaSatuan(u, rawVal) {
      var ef = global.CFLogic.unitEfektif(curAset, u);
      if (curModeHarga === 'total' || curAset === 'BTC') {
        return ef > 0 ? Math.round(rawVal / ef) : 0;
      }
      return rawVal;
    }

    function updateLabelsAndPreview() {
      var uLbl = $('#dca-unit-lbl'), hLbl = $('#dca-harga-lbl');
      var modeWrap = $('#dca-mode-wrap');
      if (modeWrap) modeWrap.style.display = (curAset === 'BTC') ? 'none' : '';
      if (curAset === 'Saham') {
        uLbl.textContent = 'Jumlah (Lot, 1 Lot = 100 lbr)';
        hLbl.textContent = curModeHarga === 'total' ? 'Total Uang Saham (Rp)' : 'Harga / Lembar (Rp)';
      } else if (curAset === 'BTC') {
        curModeHarga = 'total';
        uLbl.textContent = 'Jumlah BTC (hingga 8 desimal)';
        hLbl.textContent = 'Total Rupiah (Rp)';
      } else {
        uLbl.textContent = 'Berat Emas (gram)';
        hLbl.textContent = curModeHarga === 'total' ? 'Total Rupiah Emas (Rp)' : 'Harga / Gram (Rp)';
      }
      var u = Number($('#dca-unit').value) || 0;
      var rawVal = parseUang($('#dca-harga').value) || 0;
      var h = resolveHargaSatuan(u, rawVal);
      var fee = parseUang($('#dca-fee').value) || 0;
      var ef = global.CFLogic.unitEfektif(curAset, u);
      var tot = (curAset === 'BTC' || curModeHarga === 'total') ? (rawVal + (curAksi === 'Beli' ? fee : -fee)) : global.CFLogic.hitungNominalDCA(curAset, curAksi, u, h, fee);
      var ket = curAset === 'Saham' ? (u + ' Lot × 100 = ' + ef + ' lembar') : (global.CFLogic.formatUnit(curAset, u));
      $('#dca-formula-preview').innerHTML =
        'Unit: <b>' + esc(ket) + '</b> &bull; Harga Satuan: <b>' + esc(global.CFLogic.formatIDR(h)) + '</b> &bull; Total ' + curAksi + ': <b>' + esc(global.CFLogic.formatIDR(Math.max(0, tot))) + '</b>';
    }

    var hargaEditedManual = Boolean(editItem);
    function autoFillHargaPasar() {
      if (editItem || curModeHarga !== 'satuan' || hargaEditedManual) return;
      var tick = String($('#dca-ticker').value || '').trim().toUpperCase();
      if (!tick) return;
      var match = ((bundle && bundle.hargaPasar) || []).find(function (hp) {
        return hp.Aset === curAset && String(hp.Ticker || '').toUpperCase() === tick && Number(hp.HargaTerkini) > 0;
      });
      if (match) {
        $('#dca-harga').value = formatRibuanInput(match.HargaTerkini);
      }
    }

    $$('#dca-mode-seg .seg-btn').forEach(function (b) {
      b.onclick = function () {
        curModeHarga = b.getAttribute('data-mode');
        $$('#dca-mode-seg .seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        if (curModeHarga === 'satuan' && !$('#dca-harga').value) autoFillHargaPasar();
        updateLabelsAndPreview();
      };
    });

    $$('#dca-aset-seg .seg-btn').forEach(function (b) {
      b.onclick = function () {
        curAset = b.getAttribute('data-aset');
        $$('#dca-aset-seg .seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        var tickEl = $('#dca-ticker');
        var curT = String(tickEl.value || '').trim().toUpperCase();
        if (curAset === 'Saham' && (!curT || curT === 'ANTAM' || curT === 'BTC')) tickEl.value = 'BBCA';
        else if (curAset === 'Emas' && (!curT || curT === 'BBCA' || curT === 'BTC')) tickEl.value = 'ANTAM';
        else if (curAset === 'BTC' && (!curT || curT === 'BBCA' || curT === 'ANTAM')) tickEl.value = 'BTC';
        if (!editItem) {
          curModeHarga = curAset === 'Saham' ? 'satuan' : 'total';
          $$('#dca-mode-seg .seg-btn').forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-mode') === curModeHarga); });
          hargaEditedManual = false;
          if (curModeHarga === 'satuan') autoFillHargaPasar();
          else $('#dca-harga').value = '';
        }
        updateLabelsAndPreview();
      };
    });
    $$('#dca-aksi-seg .seg-btn').forEach(function (b) {
      b.onclick = function () {
        curAksi = b.getAttribute('data-aksi');
        $$('#dca-aksi-seg .seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        updateLabelsAndPreview();
      };
    });
    $('#dca-harga').addEventListener('input', function () { hargaEditedManual = true; });
    $('#dca-ticker').addEventListener('input', function () {
      if (!editItem && curModeHarga === 'satuan') {
        hargaEditedManual = false;
        autoFillHargaPasar();
      }
      updateLabelsAndPreview();
    });
    ['#dca-unit', '#dca-harga', '#dca-fee'].forEach(function (id) { $(id).addEventListener('input', updateLabelsAndPreview); });
    autoFillHargaPasar();
    updateLabelsAndPreview();

    $('#dca-batal').onclick = tutupModal;
    $('#dca-simpan').onclick = function () {
      var u = Number($('#dca-unit').value);
      var rawVal = parseUang($('#dca-harga').value);
      var h = resolveHargaSatuan(u, rawVal);
      var ticker = String($('#dca-ticker').value || '').trim().toUpperCase();
      if (!ticker) return toast('Ticker aset wajib diisi.', 'error');
      if (!u || u <= 0) return toast('Jumlah unit harus lebih dari 0.', 'error');
      if (!h || h <= 0) return toast('Harga / nominal harus lebih dari 0.', 'error');
      var btn = $('#dca-simpan');
      btn.disabled = true; btn.textContent = 'Menyimpan...';
      global.T('dca.simpan', {
        id: editItem ? editItem.ID : undefined,
        tanggal: $('#dca-tgl').value || hariIni(),
        aset: curAset,
        ticker: ticker,
        aksi: curAksi,
        jumlahUnit: u,
        hargaSatuan: h,
        biayaAdmin: parseUang($('#dca-fee').value) || 0,
        pelaku: $('#dca-pelaku').value,
        sumberKas: (!editItem && $('#dca-sumber-kas')) ? $('#dca-sumber-kas').value : '',
        catatan: $('#dca-catatan').value.trim()
      }, { sesudah: [['bundle.utama', {}]] }).then(function () {
        tutupModal();
        toast('Transaksi DCA ' + ticker + ' tersimpan!', 'success');
        global.Router.muatUlang();
      }).catch(function (err) {
        btn.disabled = false; btn.textContent = editItem ? 'Simpan Perubahan' : 'Simpan Transaksi DCA';
        toast(err.message, 'error');
      });
    };
  }

  function bukaModalDividen(bundle, editItem) {
    var sesi = global.Sesi.aktif();
    var peng = (bundle && bundle.pengaturan) || {};
    var sumberList = Array.isArray(peng.DaftarSumberDana) ? peng.DaftarSumberDana : ['Rekening Bersama', 'Rekening Suami', 'Rekening Istri', 'Dompet Digital', 'Tunai'];
    var dcaAll = global.CFLogic.hitungPortofolioDCA(bundle.portofolioDCA, bundle.hargaPasar, peng, 'Saham');
    var stockHoldings = dcaAll.holdings || [];
    var item = editItem || {};

    var html =
      '<div class="page-stack">' +
        (!editItem && stockHoldings.length ? (
          '<div class="form-group"><label class="form-label" for="div-pick-holding">Pilih Kepemilikan Saham (Opsional — Isi Otomatis)</label>' +
            '<select id="div-pick-holding" class="form-select">' +
              '<option value="">-- Pilih saham aktif atau isi manual --</option>' +
              stockHoldings.map(function (h) {
                return '<option value="' + esc(h.ticker) + '" data-nama="' + esc(h.namaAset) + '" data-lembar="' + esc(h.unitEfektifAktif) + '">' + esc(h.ticker) + ' — ' + esc(h.namaAset) + ' (' + esc(h.unitEfektifAktif) + ' lembar)</option>';
              }).join('') +
            '</select>' +
          '</div>'
        ) : '') +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="div-ticker">Ticker Saham</label><input id="div-ticker" type="text" class="form-input" value="' + esc(item.Ticker || '') + '" placeholder="BBCA" style="text-transform:uppercase" /></div>' +
          '<div class="form-group"><label class="form-label" for="div-nama">Nama Saham</label><input id="div-nama" type="text" class="form-input" value="' + esc(item.NamaSaham || '') + '" placeholder="Bank Central Asia" /></div>' +
        '</div>' +
        '<div class="form-grid-3">' +
          '<div class="form-group"><label class="form-label" for="div-tgl">Tanggal Pembayaran</label><input id="div-tgl" type="date" class="form-input" value="' + esc(item.Tanggal || hariIni()) + '" /></div>' +
          '<div class="form-group"><label class="form-label" for="div-dps">Dividen / Lembar (Rp)</label><input id="div-dps" type="text" inputmode="numeric" class="form-input tabular-nums cf-money-input" value="' + esc(formatRibuanInput(item.DividenPerSaham || '')) + '" placeholder="250" /></div>' +
          '<div class="form-group"><label class="form-label" for="div-lembar">Jumlah Lembar Saham</label><input id="div-lembar" type="number" step="1" min="1" class="form-input tabular-nums" value="' + esc(item.JumlahLembar || '') + '" placeholder="1000" /></div>' +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="div-pajak">Pajak Dividen (Rp)</label><input id="div-pajak" type="text" inputmode="numeric" class="form-input tabular-nums cf-money-input" value="' + esc(formatRibuanInput(item.Pajak != null ? item.Pajak : 0)) + '" /></div>' +
          '<div class="form-group"><label class="form-label" for="div-dompet">Dompet Tujuan</label><select id="div-dompet" class="form-select">' +
            sumberList.map(function (s) { return '<option value="' + esc(s) + '" ' + (item.DompetTujuan === s ? 'selected' : '') + '>' + esc(s) + '</option>'; }).join('') +
          '</select></div>' +
        '</div>' +
        '<div class="formula-preview-box" id="div-preview">Dividen Bruto: <b>Rp 0</b> &bull; Dividen Bersih: <b>Rp 0</b></div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="div-pelaku">Penanggung Jawab / Pemilik</label><select id="div-pelaku" class="form-select">' +
            ['Suami', 'Istri', 'Bersama', 'Anak'].map(function (p) { return '<option value="' + p + '" ' + ((item.Pelaku || (sesi && sesi.me && sesi.me.profil)) === p ? 'selected' : '') + '>' + p + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="form-group"><label class="form-label" for="div-catatan">Catatan</label><input id="div-catatan" type="text" class="form-input" value="' + esc(item.Catatan || '') + '" placeholder="Dividen Final / Interim" /></div>' +
        '</div>' +
      '</div>';

    bukaModal(editItem ? 'Edit Catatan Dividen Saham' : 'Catat Dividen Saham', html,
      '<button type="button" class="btn btn-secondary" id="div-batal">Batal</button>' +
      '<button type="button" class="btn btn-primary" id="div-simpan">' + (editItem ? 'Simpan Perubahan' : 'Simpan Dividen') + '</button>', true);

    function updateDivPreview() {
      var dps = parseUang($('#div-dps').value) || 0;
      var lbr = Math.round(Number($('#div-lembar').value) || 0);
      var pajak = Math.round(parseUang($('#div-pajak').value) || 0);
      var bruto = Math.round(dps * lbr);
      var bersih = Math.max(0, bruto - pajak);
      $('#div-preview').innerHTML =
        'Dividen Bruto: <b>' + esc(global.CFLogic.formatIDR(bruto)) + '</b> &bull; Pajak: <b>' + esc(global.CFLogic.formatIDR(pajak)) + '</b> &bull; Dividen Bersih: <b class="text-income">' + esc(global.CFLogic.formatIDR(bersih)) + '</b>';
    }
    var pickEl = $('#div-pick-holding');
    if (pickEl) {
      pickEl.onchange = function () {
        var opt = pickEl.options[pickEl.selectedIndex];
        if (!opt || !opt.value) return;
        $('#div-ticker').value = opt.value;
        $('#div-nama').value = opt.getAttribute('data-nama') || opt.value;
        $('#div-lembar').value = opt.getAttribute('data-lembar') || '';
        updateDivPreview();
      };
    }
    ['#div-dps', '#div-lembar', '#div-pajak'].forEach(function (id) { $(id).oninput = updateDivPreview; });
    updateDivPreview();

    $('#div-batal').onclick = tutupModal;
    $('#div-simpan').onclick = function () {
      var ticker = String($('#div-ticker').value || '').trim().toUpperCase();
      var dps = parseUang($('#div-dps').value);
      var lbr = Math.round(Number($('#div-lembar').value) || 0);
      var pajak = Math.round(parseUang($('#div-pajak').value) || 0);
      var bruto = Math.round(dps * lbr);
      if (!ticker) return toast('Ticker saham wajib diisi.', 'error');
      if (!dps || dps <= 0) return toast('Dividen per saham harus > 0.', 'error');
      if (!lbr || lbr <= 0) return toast('Jumlah lembar saham harus > 0.', 'error');
      if (pajak < 0 || pajak > bruto) return toast('Pajak tidak valid (0 s/d Dividen Bruto).', 'error');

      var btn = $('#div-simpan');
      btn.disabled = true; btn.textContent = 'Menyimpan...';
      global.T('dividen.simpan', {
        id: editItem ? editItem.ID : undefined,
        tanggal: $('#div-tgl').value || hariIni(),
        ticker: ticker,
        namaSaham: $('#div-nama').value.trim() || ticker,
        dividenPerSaham: dps,
        jumlahLembar: lbr,
        pajak: pajak,
        dompetTujuan: $('#div-dompet').value,
        pelaku: $('#div-pelaku').value,
        catatan: $('#div-catatan').value.trim()
      }, { sesudah: [['bundle.utama', {}]] }).then(function () {
        tutupModal();
        toast('Dividen saham ' + ticker + ' tersimpan!', 'success');
        global.Router.muatUlang();
      }).catch(function (err) {
        btn.disabled = false; btn.textContent = editItem ? 'Simpan Perubahan' : 'Simpan Dividen';
        toast(err.message, 'error');
      });
    };
  }

  function bukaModalReinvestDividen(bundle, defaultDivId) {
    var sesi = global.Sesi.aktif();
    var divList = (bundle.dividenSaham || []).filter(function (d) { return Number(d.SisaDana) > 0; });
    if (!divList.length) {
      return toast('Belum ada saldo dividen yang tersedia untuk direinvestasikan.', 'warning');
    }
    var picked = divList.find(function (d) { return d.ID === defaultDivId; }) || divList[0];

    var html =
      '<div class="page-stack">' +
        '<div class="form-group"><label class="form-label" for="reinv-src">Sumber Transaksi Dividen</label><select id="reinv-src" class="form-select">' +
          divList.map(function (d) {
            return '<option value="' + esc(d.ID) + '" ' + (d.ID === picked.ID ? 'selected' : '') + '>' + esc(d.Tanggal) + ' &bull; ' + esc(d.Ticker) + ' (Sisa: ' + esc(global.CFLogic.formatIDR(d.SisaDana)) + ' &bull; ' + esc(d.DompetTujuan) + ')</option>';
          }).join('') +
        '</select></div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="reinv-ticker">Ticker Saham Tujuan</label><input id="reinv-ticker" type="text" class="form-input" value="' + esc(picked.Ticker) + '" placeholder="BBCA / BBRI" style="text-transform:uppercase" /></div>' +
          '<div class="form-group"><label class="form-label" for="reinv-tgl">Tanggal Pembelian</label><input id="reinv-tgl" type="date" class="form-input" value="' + hariIni() + '" /></div>' +
        '</div>' +
        '<div class="form-grid-3">' +
          '<div class="form-group"><label class="form-label" for="reinv-lot">Jumlah Lot (1 Lot = 100 lbr)</label><input id="reinv-lot" type="number" step="any" min="0" class="form-input tabular-nums" placeholder="1" /></div>' +
          '<div class="form-group"><label class="form-label" for="reinv-harga">Harga / Lembar (Rp)</label><input id="reinv-harga" type="text" inputmode="numeric" class="form-input tabular-nums cf-money-input" placeholder="9.500" /></div>' +
          '<div class="form-group"><label class="form-label" for="reinv-fee">Biaya Transaksi (Rp)</label><input id="reinv-fee" type="text" inputmode="numeric" class="form-input tabular-nums cf-money-input" value="0" /></div>' +
        '</div>' +
        '<div class="formula-preview-box" id="reinv-preview">Menghitung...</div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="reinv-pelaku">Pelaku / Pemilik</label><select id="reinv-pelaku" class="form-select">' +
            ['Suami', 'Istri', 'Bersama', 'Anak'].map(function (p) { return '<option value="' + p + '" ' + ((sesi && sesi.me && sesi.me.profil) === p ? 'selected' : '') + '>' + p + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="form-group"><label class="form-label" for="reinv-catatan">Catatan</label><input id="reinv-catatan" type="text" class="form-input" placeholder="Reinvestasi dividen" /></div>' +
        '</div>' +
      '</div>';

    bukaModal('Reinvestasi Dividen ke Saham', html,
      '<button type="button" class="btn btn-secondary" id="reinv-batal">Batal</button>' +
      '<button type="button" class="btn btn-primary" id="reinv-simpan">Proses Reinvestasi</button>', true);

    function curDivObj() {
      var id = $('#reinv-src').value;
      return divList.find(function (d) { return d.ID === id; }) || divList[0];
    }

    function updateReinvPreview() {
      var d = curDivObj();
      var lot = Number($('#reinv-lot').value) || 0;
      var hrg = parseUang($('#reinv-harga').value) || 0;
      var fee = parseUang($('#reinv-fee').value) || 0;
      var lembar = Math.round(lot * 100);
      var total = global.CFLogic.hitungNominalDCA('Saham', 'Beli', lot, hrg, fee);
      var sisa = d.SisaDana - total;
      var over = sisa < 0;
      $('#reinv-preview').innerHTML =
        'Lembar Dibeli: <b>' + lembar + ' lbr</b> &bull; Total Biaya: <b>' + esc(global.CFLogic.formatIDR(total)) + '</b> &bull; ' +
        'Sisa Dividen: <b class="' + (over ? 'text-expense' : 'text-income') + '">' + esc(global.CFLogic.formatIDR(sisa)) + (over ? ' (Melebihi Saldo!)' : '') + '</b>';
    }

    $('#reinv-src').onchange = function () {
      var d = curDivObj();
      $('#reinv-ticker').value = d.Ticker;
      updateReinvPreview();
    };
    ['#reinv-lot', '#reinv-harga', '#reinv-fee'].forEach(function (id) { $(id).oninput = updateReinvPreview; });
    updateReinvPreview();

    $('#reinv-batal').onclick = tutupModal;
    $('#reinv-simpan').onclick = function () {
      var d = curDivObj();
      var lot = Number($('#reinv-lot').value);
      var hrg = parseUang($('#reinv-harga').value);
      var fee = parseUang($('#reinv-fee').value) || 0;
      var ticker = String($('#reinv-ticker').value || '').trim().toUpperCase();
      if (!ticker) return toast('Ticker saham tujuan wajib diisi.', 'error');
      if (!lot || lot <= 0 || !hrg || hrg <= 0) return toast('Lot dan harga beli harus > 0.', 'error');
      var total = global.CFLogic.hitungNominalDCA('Saham', 'Beli', lot, hrg, fee);
      if (total > d.SisaDana) return toast('Total biaya reinvestasi melebihi sisa dana dividen (' + global.CFLogic.formatIDR(d.SisaDana) + ').', 'error');

      var btn = $('#reinv-simpan');
      btn.disabled = true; btn.textContent = 'Memproses...';
      global.T('dividen.reinvest', {
        dividenId: d.ID,
        ticker: ticker,
        tanggal: $('#reinv-tgl').value || hariIni(),
        jumlahLot: lot,
        hargaSatuan: hrg,
        biayaAdmin: fee,
        pelaku: $('#reinv-pelaku').value,
        catatan: $('#reinv-catatan').value.trim()
      }, { sesudah: [['bundle.utama', {}]] }).then(function () {
        tutupModal();
        toast('Reinvestasi dividen ke ' + ticker + ' berhasil!', 'success');
        global.Router.muatUlang();
      }).catch(function (err) {
        btn.disabled = false; btn.textContent = 'Proses Reinvestasi';
        toast(err.message, 'error');
      });
    };
  }

  function bukaModalDetailDividen(d) {
    var html =
      '<div class="page-stack" style="gap:10px">' +
        '<div class="set3-status-grid">' +
          '<div class="set3-status-box"><div class="card-subtitle">Ticker &amp; Nama</div><div style="font-weight:700;margin-top:2px">' + esc(d.Ticker) + ' — ' + esc(d.NamaSaham) + '</div></div>' +
          '<div class="set3-status-box"><div class="card-subtitle">Tanggal &amp; Dompet</div><div style="font-weight:700;margin-top:2px">' + esc(d.Tanggal) + ' &bull; ' + esc(d.DompetTujuan) + '</div></div>' +
          '<div class="set3-status-box"><div class="card-subtitle">Dividen Bruto / Pajak</div><div class="tabular-nums" style="font-weight:700;margin-top:2px">' + esc(global.CFLogic.formatIDR(d.DividenBruto)) + ' / ' + esc(global.CFLogic.formatIDR(d.Pajak)) + '</div></div>' +
          '<div class="set3-status-box"><div class="card-subtitle">Bersih / Reinvest / Sisa</div><div class="tabular-nums" style="font-weight:700;margin-top:2px">' + esc(global.CFLogic.formatIDR(d.DividenBersih)) + ' / ' + esc(global.CFLogic.formatIDR(d.DanaDireinvestasikan)) + ' / <span class="text-income">' + esc(global.CFLogic.formatIDR(d.SisaDana)) + '</span></div></div>' +
        '</div>' +
        '<div class="card-subtitle">ID Transaksi Arus Kas Terhubung: <b>' + esc(d.LinkedArusKasID || '-') + '</b></div>' +
        '<div class="card-subtitle">ID Pembelian DCA Reinvestasi Terhubung: <b>' + esc((d.LinkedDCAIDs && d.LinkedDCAIDs.length) ? d.LinkedDCAIDs.join(', ') : 'Belum ada') + '</b></div>' +
      '</div>';
    bukaModal('Detail Dividen ' + d.Ticker, html, '<button type="button" class="btn btn-primary" id="div-det-tutup">Tutup</button>');
    $('#div-det-tutup').onclick = tutupModal;
  }

  function bukaModalUpdateHarga(bundle) {
    var list = (bundle && bundle.hargaPasar) || [];
    var rowsHtml = list.map(function (h, idx) {
      return '<div class="form-grid-3" style="align-items:end;padding-bottom:10px;border-bottom:1px solid var(--border);">' +
        '<div class="form-group"><label class="form-label">' + esc(h.Ticker) + ' (' + esc(h.Aset) + ')</label><input type="text" class="form-input" value="' + esc(h.NamaAset || h.Ticker) + '" data-h-nama="' + idx + '" /></div>' +
        '<div class="form-group"><label class="form-label">Harga / ' + esc(h.Satuan || 'unit') + '</label><input type="text" inputmode="numeric" class="form-input tabular-nums cf-money-input" value="' + esc(formatRibuanInput(h.HargaTerkini)) + '" data-h-val="' + idx + '" /></div>' +
        '<div class="form-group"><label class="form-label">Sumber</label><select class="form-select" data-h-src="' + idx + '">' +
          ['Manual', 'Formula', 'API'].map(function (s) { return '<option value="' + s + '" ' + (h.SumberHarga === s ? 'selected' : '') + '>' + s + '</option>'; }).join('') +
        '</select></div>' +
      '</div>';
    }).join('');

    bukaModal('Update Harga Pasar Terkini', '<div class="page-stack">' + (rowsHtml || '<p>Belum ada aset terdaftar.</p>') + '</div>',
      '<button type="button" class="btn btn-secondary" id="hp-batal">Batal</button>' +
      '<button type="button" class="btn btn-primary" id="hp-simpan">Simpan &amp; Sinkronkan</button>', true);

    $('#hp-batal').onclick = tutupModal;
    $('#hp-simpan').onclick = function () {
      var items = list.map(function (h, idx) {
        return {
          aset: h.Aset,
          ticker: h.Ticker,
          namaAset: $('[data-h-nama="' + idx + '"]').value.trim() || h.Ticker,
          hargaTerkini: parseUang($('[data-h-val="' + idx + '"]').value) || 0,
          satuan: h.Satuan,
          sumberHarga: $('[data-h-src="' + idx + '"]').value
        };
      });
      var btn = $('#hp-simpan');
      btn.disabled = true; btn.textContent = 'Menyimpan...';
      global.T('harga.simpan', { items: items }, { sesudah: [['bundle.utama', {}]] }).then(function () {
        tutupModal();
        toast('Harga pasar berhasil disinkronkan!', 'success');
        global.Router.muatUlang();
      }).catch(function (err) {
        btn.disabled = false; btn.textContent = 'Simpan & Sinkronkan';
        toast(err.message, 'error');
      });
    };
  }

  // ============================================================================
  // HALAMAN 2: DASHBOARD OVERVIEW (Mengacu Visual Reference JPG Resmi)
  // ============================================================================
  global.Router.daftar('dashboard', {
    judul: 'Dashboard',
    muat: function () { return [['bundle.utama', {}]]; },
    render: function (ctx) {
      return global.Q('bundle.utama', {}).then(function (bundle) {
        if (ctx.basi() || !bundle) return;
        var rangeKey = global.Router.HST.dashRange || '6_months';
        var d2 = global.CFLogic.hitungDashboardV2(bundle, rangeKey === '1_year' ? '1_year' : (rangeKey === 'all' ? '1_year' : 'this_month'));
        var sum = d2;
        var toggleDonut = global.Router.HST.dashDonut || 'kategori';

        var donutSegs = toggleDonut === 'sifat'
          ? [
              { label: 'Wajib / Tetap', value: sum.cf.pengeluaranWajib, pct: sum.cf.pengeluaran > 0 ? (sum.cf.pengeluaranWajib / sum.cf.pengeluaran * 100) : 0, color: '#059669' },
              { label: 'Gaya Hidup', value: sum.cf.pengeluaranGayaHidup, pct: sum.cf.pengeluaran > 0 ? (sum.cf.pengeluaranGayaHidup / sum.cf.pengeluaran * 100) : 0, color: '#F59E0B' }
            ]
          : sum.cf.perKategori.slice(0, 4).map(function (k) {
              return { label: k.kategori, value: k.nominal, pct: k.pct, color: k.warna };
            });

        var trenNet = sum.cf.tren6Bulan.map(function (t, i) { return Math.max(0, (t.masuk || 0) - (t.keluar || 0)) + (i * 100000); });
        var healthGood = sum.health ? (sum.health.status === 'Sangat Baik' || sum.health.status === 'Sehat') : (sum.statusSehat === 'Sehat');

        var sesiAktif = global.Sesi.aktif();
        var profilAktif = (sesiAktif && sesiAktif.me && sesiAktif.me.profil) || 'Suami';
        var pengApp = (bundle && bundle.pengaturan) || {};
        var namaSapaan = profilAktif === 'Istri' ? (pengApp.NamaIstri || 'Istri') : (pengApp.NamaSuami || 'Suami');
        var jamSkrg = new Date().getHours();
        var teksSalam = jamSkrg >= 5 && jamSkrg < 11 ? 'Selamat pagi' : (jamSkrg >= 11 && jamSkrg < 15 ? 'Selamat siang' : (jamSkrg >= 15 && jamSkrg < 19 ? 'Selamat sore' : 'Selamat malam'));
        var tglSapaan = '';
        try {
          tglSapaan = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
        } catch (e) {
          tglSapaan = hariIni();
        }

        ctx.el.innerHTML =
          '<div class="dash3-stack">' +
            '<!-- 0. INLINE GREETING BAR -->' +
            '<div class="dash3-greeting" aria-label="Sapaan Pengguna">' +
              '<div class="dash3-greeting-main">' +
                '<h1 class="dash3-greeting-title">' + esc(teksSalam) + ', <span class="dash3-greeting-name">' + esc(namaSapaan) + '</span></h1>' +
                '<p class="dash3-greeting-sub">' + esc(tglSapaan) + ' &bull; Pantau keuangan keluarga bersama</p>' +
              '</div>' +
              '<span class="badge badge-emerald dash3-greeting-badge">Akun ' + esc(profilAktif) + '</span>' +
            '</div>' +

            '<!-- 1. WEALTH SUMMARY HERO BANNER -->' +
            '<section class="dash3-hero" aria-label="Ringkasan Kekayaan Pasangan">' +
              '<div class="dash3-hero-bg-spark">' + global.CFCharts.sparklineArea(trenNet, '#6EE7B7', 120) + '</div>' +
              '<div class="dash3-hero-left">' +
                '<div class="dash3-hero-label-row">' +
                  '<span>Total Kekayaan Bersih</span>' +
                  '<button type="button" class="hero-eye-btn" id="btn-toggle-eye" aria-label="Sembunyikan/Tampilkan Saldo">' + global.Ikon(saldoTersembunyi ? 'eye-off' : 'eye', 16) + '</button>' +
                '</div>' +
                '<div class="dash3-hero-amount tabular-nums">' + esc(maskMoney(global.CFLogic.formatIDR(sum.totalKekayaan))) + '</div>' +
                '<div class="dash3-hero-meta">' +
                  '<span class="dash3-hero-delta tabular-nums">' + (sum.cf.netCashflow >= 0 ? '&uarr; ' : '&darr; ') + esc(maskMoney(global.CFLogic.formatIDR(sum.cf.netCashflow, { signed: true }))) + '</span>' +
                  '<span>Net Cashflow bulan ini</span>' +
                '</div>' +
                '<div class="dash3-hero-pills">' +
                  '<button type="button" class="dash3-hero-chip dash3-hero-chip-btn tabular-nums" id="btn-saldo-dompet" title="Lihat rincian saldo per dompet">Kas: ' + esc(maskMoney(global.CFLogic.formatIDR(sum.kasKumulatif, { compact: true }))) + ' &rsaquo;</button>' +
                  '<span class="dash3-hero-chip tabular-nums">Darurat: ' + esc(maskMoney(global.CFLogic.formatIDR(sum.dd.saldoTerkumpul, { compact: true }))) + '</span>' +
                  '<span class="dash3-hero-chip tabular-nums">Investasi: ' + esc(maskMoney(global.CFLogic.formatIDR(sum.dca.grandNilaiPasar, { compact: true }))) + '</span>' +
                '</div>' +
              '</div>' +

              '<div class="dash3-hero-center">' +
                global.CFCharts.ringProgress(Math.max(0, sum.cf.savingsRate), 96, 10, 'Savings') +
              '</div>' +

              '<div class="dash3-hero-right">' +
                '<div class="dash3-hero-health-title">Kesehatan Finansial' + (sum.health && sum.health.skor !== null ? ' (' + sum.health.skor + '/100)' : '') + '</div>' +
                '<span class="dash3-hero-status-pill ' + (healthGood ? '' : 'warn') + '">' + global.Ikon(healthGood ? 'check' : 'alert', 14) + '<span>' + esc((sum.health && sum.health.status) || sum.statusSehat) + '</span></span>' +
                '<p class="dash3-hero-health-desc">' + esc((sum.health && sum.health.alasan && sum.health.alasan[0]) || ('Savings Rate ' + global.CFLogic.formatPct(sum.cf.savingsRate) + ' • Dana Darurat ' + Math.round(sum.dd.pctTercapai) + '% tercapai.')) + '</p>' +
              '</div>' +
            '</section>' +

            '<!-- 2. 5 HORIZONTAL QUICK ACTION CARDS -->' +
            '<section class="dash3-qa-grid" aria-label="Aksi Cepat">' +
              '<button type="button" class="dash3-qa-card" data-qa="masuk"><div class="dash3-qa-left"><span class="dash3-qa-ico masuk">' + global.Ikon('arrow-down', 18) + '</span><div style="min-width:0"><div class="dash3-qa-title">Catat Masuk</div><div class="dash3-qa-sub">Tambah pemasukan</div></div></div><span class="dash3-qa-chev">' + global.Ikon('chevron-right', 16) + '</span></button>' +
              '<button type="button" class="dash3-qa-card" data-qa="keluar"><div class="dash3-qa-left"><span class="dash3-qa-ico keluar">' + global.Ikon('arrow-up', 18) + '</span><div style="min-width:0"><div class="dash3-qa-title">Catat Keluar</div><div class="dash3-qa-sub">Tambah pengeluaran</div></div></div><span class="dash3-qa-chev">' + global.Ikon('chevron-right', 16) + '</span></button>' +
              '<button type="button" class="dash3-qa-card" data-qa="transfer"><div class="dash3-qa-left"><span class="dash3-qa-ico transfer">' + global.Ikon('transfer', 18) + '</span><div style="min-width:0"><div class="dash3-qa-title">Transfer</div><div class="dash3-qa-sub">Pindah dana</div></div></div><span class="dash3-qa-chev">' + global.Ikon('chevron-right', 16) + '</span></button>' +
              '<button type="button" class="dash3-qa-card" data-qa="darurat"><div class="dash3-qa-left"><span class="dash3-qa-ico darurat">' + global.Ikon('shield', 18) + '</span><div style="min-width:0"><div class="dash3-qa-title">Setor Darurat</div><div class="dash3-qa-sub">Dana darurat keluarga</div></div></div><span class="dash3-qa-chev">' + global.Ikon('chevron-right', 16) + '</span></button>' +
              '<button type="button" class="dash3-qa-card" data-qa="dca"><div class="dash3-qa-left"><span class="dash3-qa-ico dca">' + global.Ikon('trending-up', 18) + '</span><div style="min-width:0"><div class="dash3-qa-title">Investasi</div><div class="dash3-qa-sub">Catat aset rutin</div></div></div><span class="dash3-qa-chev">' + global.Ikon('chevron-right', 16) + '</span></button>' +
            '</section>' +

            '<!-- 3. CASHFLOW TREND CHART + SPENDING BREAKDOWN -->' +
            '<section class="dash3-mid-grid">' +
              '<div class="card">' +
                '<div class="card-head">' +
                  '<div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('dashboard', 18) + '</span><h2 class="card-title">Tren Arus Kas Bulanan</h2></div>' +
                  '<div class="pill-tabs">' +
                    [['6_months', '6 Bulan'], ['1_year', '1 Tahun'], ['all', 'Semua']].map(function (p) {
                      return '<button type="button" class="pill-tab ' + (rangeKey === p[0] ? 'active-solid' : '') + '" data-d3-range="' + p[0] + '">' + p[1] + '</button>';
                    }).join('') +
                  '</div>' +
                '</div>' +
                '<div class="chart-legend-inline" style="margin-bottom:4px">' +
                  '<span class="legend-dot-item"><i class="color-dot" style="background:#10B981"></i>Pemasukan</span>' +
                  '<span class="legend-dot-item"><i class="color-dot" style="background:#EF4444"></i>Pengeluaran</span>' +
                  '<span class="legend-dot-item"><i class="color-dot" style="background:#064E3B"></i>Selisih</span>' +
                '</div>' +
                '<div class="dash3-cf-body">' +
                  '<div class="bar-chart-container">' + global.CFCharts.barFinancialOverview(sum.cf.tren6Bulan) + '</div>' +
                  '<div class="dash3-cf-highlight">' +
                    '<div>' +
                      '<div class="dash3-cf-hi-lbl">Selisih Periode Ini</div>' +
                      '<div class="dash3-cf-hi-val tabular-nums ' + (sum.cf.netCashflow >= 0 ? 'text-income' : 'text-expense') + '">' + esc(maskMoney(global.CFLogic.formatIDR(sum.cf.netCashflow, { signed: true }))) + '</div>' +
                      '<div style="margin-top:6px"><span class="badge badge-emerald tabular-nums">Savings Rate ' + esc(global.CFLogic.formatPct(sum.cf.savingsRate)) + '</span></div>' +
                    '</div>' +
                    global.CFCharts.sparklineArea(trenNet, '#059669', 40) +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<div class="card">' +
                '<div class="card-head">' +
                  '<h2 class="card-title">Rincian Pengeluaran</h2>' +
                  '<div style="display:flex;align-items:center;gap:8px">' +
                    '<div class="pill-tabs">' +
                      '<button type="button" class="pill-tab ' + (toggleDonut === 'kategori' ? 'active' : '') + '" data-dtab="kategori">Kategori</button>' +
                      '<button type="button" class="pill-tab ' + (toggleDonut === 'sifat' ? 'active' : '') + '" data-dtab="sifat">Wajib</button>' +
                    '</div>' +
                    '<a href="#/aruskas" class="btn btn-sm btn-secondary">Detail &rarr;</a>' +
                  '</div>' +
                '</div>' +
                '<div class="donut-split" style="margin-top:10px">' +
                  '<div class="donut-svg-box">' + global.CFCharts.donut(donutSegs, 'Total Keluar', global.CFLogic.formatIDR(sum.cf.pengeluaran, { compact: true }), '', 148) + '</div>' +
                  '<div class="donut-legend-list">' +
                    (donutSegs.length ? donutSegs.map(function (s) {
                      return '<div class="donut-legend-row"><span class="donut-legend-left"><i class="color-dot" style="background:' + esc(s.color) + '"></i><span class="truncate">' + esc(s.label) + '</span></span><b class="tabular-nums">' + esc(global.CFLogic.formatPct(s.pct)) + '</b></div>';
                    }).join('') : '<p class="card-subtitle">Belum ada pengeluaran pada periode ini.</p>') +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</section>' +

            '<!-- 4. EMERGENCY FUND + DCA PORTFOLIO + RECENT ACTIVITY -->' +
            '<section class="dash3-bot-grid">' +
              '<div class="card">' +
                '<div class="card-head">' +
                  '<div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('shield', 18) + '</span><h2 class="card-title">Progress Dana Darurat</h2></div>' +
                  '<a href="#/darurat" class="btn btn-sm btn-secondary">Kelola &rarr;</a>' +
                '</div>' +
                '<div class="dash3-ef-top">' +
                  '<div>' +
                    '<div class="dash3-ef-pct tabular-nums">' + Math.round(sum.dd.pctTercapai) + '%</div>' +
                    '<div class="card-subtitle tabular-nums" style="margin-top:4px"><b>' + esc(maskMoney(global.CFLogic.formatIDR(sum.dd.saldoTerkumpul))) + '</b> / ' + esc(maskMoney(global.CFLogic.formatIDR(sum.dd.targetDarurat))) + '</div>' +
                  '</div>' +
                  '<div class="dash3-ef-vault">' + global.Ikon('shield', 26) + '</div>' +
                '</div>' +
                '<div class="progress-track" style="height:10px;margin-bottom:14px"><div class="progress-fill" style="width:' + Math.min(100, sum.dd.pctTercapai).toFixed(1) + '%;background:#059669"></div></div>' +
                '<div class="alert-banner alert-emerald"><span class="alert-icon">' + global.Ikon('check', 15) + '</span><p class="alert-text">' + esc(sum.dd.statusLabel) + '</p></div>' +
              '</div>' +

              '<div class="card">' +
                '<div class="card-head">' +
                  '<div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('trending-up', 18) + '</span><h2 class="card-title">Portofolio Investasi</h2></div>' +
                  '<a href="#/dca" class="btn btn-sm btn-secondary">Lihat Detail &rarr;</a>' +
                '</div>' +
                '<div class="dash3-dca-split">' +
                  '<div>' +
                    '<div class="dash2-kpi-val tabular-nums">' + esc(maskMoney(global.CFLogic.formatIDR(sum.dca.grandNilaiPasar))) + '</div>' +
                    '<div style="margin-top:4px"><span class="dash2-delta ' + (sum.dca.totalUnrealizedPL >= 0 ? 'up' : 'down') + ' tabular-nums">' +
                      esc(maskMoney(global.CFLogic.formatIDR(sum.dca.totalUnrealizedPL, { signed: true }))) + ' (' + esc(global.CFLogic.formatPct(sum.dca.totalUnrealizedPct)) + ')' +
                    '</span></div>' +
                    '<div class="dash3-stacked-bar">' +
                      sum.dca.alokasi.map(function (a) {
                        return '<div title="' + esc(a.aset) + ': ' + a.aktualPct.toFixed(1) + '%" style="width:' + Math.max(0, a.aktualPct).toFixed(1) + '%;background:' + esc(a.warna) + '"></div>';
                      }).join('') +
                    '</div>' +
                    '<div class="dash3-dca-assets-row">' +
                      sum.dca.alokasi.map(function (a) {
                        return '<div class="dash3-dca-asset-col">' +
                          '<div class="dash3-dca-asset-name"><i class="color-dot" style="background:' + esc(a.warna) + '"></i><span>' + esc(a.aset) + '</span></div>' +
                          '<div class="dash3-dca-asset-pct tabular-nums">' + esc(global.CFLogic.formatPct(a.aktualPct)) + '</div>' +
                          '<div class="dash3-dca-asset-rp tabular-nums">' + esc(maskMoney(global.CFLogic.formatIDR(a.nilai, { compact: true }))) + '</div>' +
                        '</div>';
                      }).join('') +
                    '</div>' +
                  '</div>' +
                  '<div class="dash3-guardrail-box ' + (sum.dca.guardrail.aman ? 'ok' : 'warn') + '">' +
                    global.Ikon(sum.dca.guardrail.aman ? 'check' : 'alert', 20) +
                    '<div style="font-weight:700;font-size:12px">Guardrail Investasi</div>' +
                    '<div style="font-size:11px;line-height:1.35">' + esc(sum.dca.guardrail.aman ? 'Alokasi Emas, Saham & BTC aman.' : (sum.dca.guardrail.pelanggaran[0].aset + ' ' + sum.dca.guardrail.pelanggaran[0].aktualPct.toFixed(1) + '% > batas ' + sum.dca.guardrail.pelanggaran[0].batasPct + '%')) + '</div>' +
                    (sum.dca.priceAlerts && sum.dca.priceAlerts.hasWarnings ? '<div class="badge badge-warning" style="margin-top:4px;font-size:10px">' + esc((sum.dca.priceAlerts.staleCount + sum.dca.priceAlerts.unavailableCount) + ' harga perlu cek') + '</div>' : '') +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<div class="card dash3-bot-activity">' +
                '<div class="card-head">' +
                  '<div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('clock', 18) + '</span><h2 class="card-title">Aktivitas Terbaru</h2></div>' +
                  '<div style="display:flex;gap:6px;align-items:center">' +
                    '<button type="button" class="btn btn-sm btn-secondary" id="btn-audit-log">Jejak Audit</button>' +
                    '<a href="#/aruskas" class="btn btn-sm btn-secondary">Semua &rarr;</a>' +
                  '</div>' +
                '</div>' +
                '<div class="activity-list">' +
                  (sum.aktivitasTerbaru.length ? sum.aktivitasTerbaru.slice(0, 4).map(function (act) {
                    var ico = act.modul === 'dca' ? 'trending-up' : (act.modul === 'darurat' ? 'shield' : (act.nominal >= 0 ? 'arrow-down' : 'arrow-up'));
                    var clsNom = act.tipe === 'Transfer' || act.tipe === 'Reimburse' ? '' : (act.nominal >= 0 ? 'text-income' : 'text-expense');
                    return '<div class="activity-row">' +
                      '<div class="activity-left"><div class="circle-icon-40">' + global.Ikon(ico, 17) + '</div>' +
                      '<div style="min-width:0"><div class="truncate" style="font-weight:600;font-size:13.5px">' + esc(act.judul) + '</div>' +
                      '<div style="display:flex;gap:6px;align-items:center;margin-top:2px"><span class="card-subtitle">' + esc(act.tanggal) + '</span>' + badgePelaku(act.pelaku) + '</div></div></div>' +
                      '<div class="tabular-nums ' + clsNom + '" style="font-weight:700;font-size:13.5px;white-space:nowrap">' + esc(maskMoney(global.CFLogic.formatIDR(act.nominal, { signed: act.tipe !== 'DCA' }))) + '</div>' +
                    '</div>';
                  }).join('') : '<div class="empty-state"><p>Belum ada aktivitas tercatat.</p></div>') +
                '</div>' +
              '</div>' +
            '</section>' +
          '</div>';

        ctx.nanti(function (root) {
          var eyeBtn = $('#btn-toggle-eye', root);
          if (eyeBtn) eyeBtn.onclick = function () {
            saldoTersembunyi = !saldoTersembunyi;
            try { sessionStorage.setItem('cf_hide_balance', saldoTersembunyi ? '1' : '0'); } catch (e) {}
            global.Router.segarkanDiam();
          };
          var dompetBtn = $('#btn-saldo-dompet', root);
          if (dompetBtn) dompetBtn.onclick = function () {
            var rowsHtml = (sum.dompet && sum.dompet.perDompet && sum.dompet.perDompet.length)
              ? '<div class="desktop-table-wrap"><table class="data-table"><thead><tr><th>Dompet</th><th class="num-right">Saldo Awal</th><th class="num-right">Masuk</th><th class="num-right">Keluar</th><th class="num-right">Transfer Net</th><th class="num-right">Penyesuaian</th><th class="num-right">Saldo Akhir</th></tr></thead><tbody>' +
                sum.dompet.perDompet.map(function (d) {
                  return '<tr><td><b>' + esc(d.dompet) + '</b></td>' +
                    '<td class="num-right tabular-nums">' + esc(global.CFLogic.formatIDR(d.saldoAwal)) + '</td>' +
                    '<td class="num-right tabular-nums text-income">' + esc(global.CFLogic.formatIDR(d.pemasukan + d.reimburse)) + '</td>' +
                    '<td class="num-right tabular-nums text-expense">' + esc(global.CFLogic.formatIDR(d.pengeluaran)) + '</td>' +
                    '<td class="num-right tabular-nums">' + esc(global.CFLogic.formatIDR(d.transferMasuk - d.transferKeluar, { signed: true })) + '</td>' +
                    '<td class="num-right tabular-nums">' + esc(global.CFLogic.formatIDR(d.penyesuaian, { signed: true })) + '</td>' +
                    '<td class="num-right tabular-nums" style="font-weight:700">' + esc(global.CFLogic.formatIDR(d.saldoAkhir)) + '</td></tr>';
                }).join('') +
                '</tbody></table></div>' +
                '<div class="mobile-card-list">' +
                sum.dompet.perDompet.map(function (d) {
                  return '<div class="mobile-item-card"><div class="mobile-item-top"><div class="mobile-item-title">' + esc(d.dompet) + '</div><div class="mobile-item-amount tabular-nums">' + esc(global.CFLogic.formatIDR(d.saldoAkhir)) + '</div></div><div class="mobile-item-sub">Awal ' + esc(global.CFLogic.formatIDR(d.saldoAwal, { compact: true })) + ' &bull; Penyesuaian ' + esc(global.CFLogic.formatIDR(d.penyesuaian, { signed: true, compact: true })) + '</div></div>';
                }).join('') +
                '</div>'
              : '<div class="empty-state"><p>Belum ada dompet kas terdaftar.</p></div>';
            bukaModal('Rincian Saldo Dompet Kas (Tanpa Double-Counting)',
              '<div class="page-stack">' +
                '<div class="alert-banner alert-emerald"><span class="alert-icon">' + global.Ikon('check', 15) + '</span><p class="alert-text">Bucket virtual <b>Dana Darurat</b> &amp; <b>Investasi DCA</b> otomatis dikecualikan dari Total Kas (<b>' + esc(global.CFLogic.formatIDR(sum.kasKumulatif)) + '</b>).</p></div>' +
                rowsHtml +
              '</div>',
              '<button type="button" class="btn btn-primary" id="dompet-tutup">Tutup</button>', true);
            $('#dompet-tutup').onclick = tutupModal;
          };
          var auditBtn = $('#btn-audit-log', root);
          if (auditBtn) auditBtn.onclick = function () {
            bukaModal('Jejak Audit Pasangan (AuditLog)', '<div id="audit-modal-body" class="page-stack"><p class="card-subtitle">Memuat riwayat audit...</p></div>', '<button type="button" class="btn btn-primary" id="audit-tutup">Tutup</button>', true);
            $('#audit-tutup').onclick = tutupModal;
            global.Q('audit.list', { limit: 100 }).then(function (logs) {
              var body = $('#audit-modal-body');
              if (!body) return;
              var list = Array.isArray(logs) ? logs : (bundle.auditLog || []);
              if (!list.length) {
                body.innerHTML = '<div class="empty-state"><p>Belum ada catatan AuditLog.</p></div>';
                return;
              }
              body.innerHTML = list.slice(0, 40).map(function (lg) {
                var aksiCls = lg.Aksi === 'DELETE' ? 'badge-critical' : (lg.Aksi === 'UPDATE' ? 'badge-warning' : 'badge-emerald');
                return '<div class="mobile-item-card">' +
                  '<div class="mobile-item-top"><div><div class="mobile-item-title"><span class="badge ' + aksiCls + '">' + esc(lg.Aksi) + '</span> ' + esc(lg.Tabel) + ' <span class="card-subtitle">#' + esc(lg.RecordID) + '</span></div><div class="mobile-item-sub">' + esc(lg.Timestamp) + ' &bull; ' + esc(lg.Ringkasan) + '</div></div>' +
                  badgePelaku(lg.Oleh) + '</div>' +
                  ((lg.SebelumJSON || lg.SesudahJSON) ? '<details style="margin-top:6px"><summary class="card-subtitle" style="cursor:pointer">Lihat Snapshot Sebelum / Sesudah</summary>' +
                    (lg.SebelumJSON ? '<pre class="audit-diff-pre">Sebelum: ' + esc(lg.SebelumJSON) + '</pre>' : '') +
                    (lg.SesudahJSON ? '<pre class="audit-diff-pre">Sesudah: ' + esc(lg.SesudahJSON) + '</pre>' : '') +
                  '</details>' : '') +
                '</div>';
              }).join('');
            }).catch(function (err) {
              var body = $('#audit-modal-body');
              if (body) body.innerHTML = '<div class="alert-banner alert-critical"><p class="alert-text">' + esc(err.message || 'Gagal memuat AuditLog.') + '</p></div>';
            });
          };
          $$('[data-d3-range]', root).forEach(function (b) {
            b.onclick = function () {
              global.Router.HST.dashRange = b.getAttribute('data-d3-range');
              global.Router.segarkanDiam();
            };
          });
          $$('[data-qa]', root).forEach(function (b) {
            b.onclick = function () {
              var qa = b.getAttribute('data-qa');
              if (qa === 'masuk') bukaModalArusKas(bundle, null, 'Pemasukan');
              else if (qa === 'keluar') bukaModalArusKas(bundle, null, 'Pengeluaran');
              else if (qa === 'transfer') bukaModalArusKas(bundle, null, 'Transfer');
              else if (qa === 'darurat') bukaModalDarurat(bundle, 'Setor');
              else if (qa === 'dca') bukaModalDCA(bundle, 'Saham');
            };
          });
          $$('[data-dtab]', root).forEach(function (b) {
            b.onclick = function () {
              global.Router.HST.dashDonut = b.getAttribute('data-dtab');
              global.Router.segarkanDiam();
            };
          });
        });
      });
    }
  });

  // ============================================================================
  // HALAMAN 3: ARUS KAS (CASHFLOW — Mengacu Visual Reference JPG Resmi)
  // ============================================================================
  global.Router.daftar('aruskas', {
    judul: 'Arus Kas',
    muat: function () { return [['bundle.utama', {}]]; },
    render: function (ctx) {
      return global.Q('bundle.utama', {}).then(function (bundle) {
        if (ctx.basi() || !bundle) return;
        var periodes = global.CFLogic.daftarPeriode(bundle.arusKas);
        var st = global.Router.HST.aruskas = global.Router.HST.aruskas || {
          ym: (periodes[0] && periodes[0].ym) || '',
          tipe: 'Semua',
          sifat: 'Semua',
          pelaku: 'Semua',
          q: '',
          page: 1,
          perPage: 10
        };
        if (!st.perPage) st.perPage = 10;
        if (!st.page) st.page = 1;

        var cf = global.CFLogic.hitungArusKas(bundle.arusKas, st);
        var totalRows = cf.rows.length;
        var perPage = st.perPage === 'ALL' ? Math.max(1, totalRows) : Number(st.perPage);
        var totalPages = Math.max(1, Math.ceil(totalRows / perPage));
        if (st.page > totalPages) st.page = totalPages;
        var startIdx = (st.page - 1) * perPage;
        var pagedRows = cf.rows.slice(startIdx, startIdx + perPage);

        var trenMasuk = cf.tren6Bulan.map(function (t) { return t.masuk || 0; });
        var trenKeluar = cf.tren6Bulan.map(function (t) { return t.keluar || 0; });
        var trenNet = cf.tren6Bulan.map(function (t) { return (t.masuk || 0) - (t.keluar || 0); });

        var tipePills = [
          { val: 'Semua', label: 'Semua', dot: '' },
          { val: 'Pemasukan', label: 'Pemasukan', dot: '#10B981' },
          { val: 'Pengeluaran', label: 'Pengeluaran', dot: '#EF4444' },
          { val: 'Transfer', label: 'Transfer', dot: '#64748B' },
          { val: 'Reimburse', label: 'Penggantian', dot: '#F59E0B' },
          { val: 'Penyesuaian', label: 'Penyesuaian', dot: '#8B5CF6' }
        ];

        ctx.el.innerHTML =
          '<div class="page-stack">' +
            '<div class="page-header">' +
              '<div><h1 class="page-title">Arus Kas Rumah Tangga</h1><p class="page-subtitle">Pantau pemasukan, pengeluaran, dan mutasi keluarga secara transparan.</p></div>' +
              '<div class="page-actions">' +
                '<button type="button" class="btn btn-primary" id="ak-add-btn">' + global.Ikon('plus', 16) + '<span>Catat Transaksi</span></button>' +
                '<button type="button" class="btn btn-secondary" id="ak-pdf-btn">' + global.Ikon('printer', 16) + '<span>Laporan PDF</span></button>' +
              '</div>' +
            '</div>' +

            '<!-- Filter Strip -->' +
            '<div class="cf2-filter-strip">' +
              '<div class="cf2-filter-group">' +
                '<select id="ak-filter-ym" class="form-select" style="width:auto;min-width:155px">' +
                  periodes.map(function (p) { return '<option value="' + p.ym + '" ' + (st.ym === p.ym ? 'selected' : '') + '>' + esc(p.label) + '</option>'; }).join('') +
                  '<option value="ALL" ' + (st.ym === 'ALL' ? 'selected' : '') + '>Semua Periode</option>' +
                '</select>' +
                tipePills.map(function (tp) {
                  return '<button type="button" class="cf2-type-pill ' + (st.tipe === tp.val ? 'active' : '') + '" data-ak-tipe="' + tp.val + '">' +
                    (tp.dot ? '<i class="color-dot" style="background:' + tp.dot + '"></i>' : '') +
                    '<span>' + tp.label + '</span></button>';
                }).join('') +
              '</div>' +
              '<div class="cf2-filter-group">' +
                '<select id="ak-filter-sifat" class="form-select" style="width:auto"><option value="Semua">Semua Sifat</option><option value="Wajib/Tetap" ' + (st.sifat === 'Wajib/Tetap' ? 'selected' : '') + '>Wajib / Tetap</option><option value="Gaya Hidup/Opsional" ' + (st.sifat === 'Gaya Hidup/Opsional' ? 'selected' : '') + '>Gaya Hidup</option></select>' +
                '<select id="ak-filter-pelaku" class="form-select" style="width:auto"><option value="Semua">Semua Anggota</option><option value="Suami" ' + (st.pelaku === 'Suami' ? 'selected' : '') + '>Suami</option><option value="Istri" ' + (st.pelaku === 'Istri' ? 'selected' : '') + '>Istri</option><option value="Bersama" ' + (st.pelaku === 'Bersama' ? 'selected' : '') + '>Bersama</option></select>' +
              '</div>' +
            '</div>' +

            '<!-- 4 KPI Hierarchy Cards -->' +
            '<div class="kpi-grid-4">' +
              '<div class="cf2-kpi-card">' +
                '<div class="cf2-kpi-top"><span class="kpi-icon-box income">' + global.Ikon('arrow-down', 17) + '</span><span class="kpi-label">Total Pemasukan</span></div>' +
                '<div class="kpi-value text-income tabular-nums">' + esc(global.CFLogic.formatIDR(cf.pemasukan)) + '</div>' +
                '<div class="cf2-kpi-spark"><span class="kpi-caption">Pemasukan riil</span>' + global.CFCharts.sparklineArea(trenMasuk, '#10B981', 28) + '</div>' +
              '</div>' +

              '<div class="cf2-kpi-card">' +
                '<div class="cf2-kpi-top"><span class="kpi-icon-box expense">' + global.Ikon('arrow-up', 17) + '</span><span class="kpi-label">Total Pengeluaran</span></div>' +
                '<div class="kpi-value text-expense tabular-nums">' + esc(global.CFLogic.formatIDR(cf.pengeluaran)) + '</div>' +
                '<div class="cf2-kpi-spark"><span class="kpi-caption">Wajib ' + esc(global.CFLogic.formatIDR(cf.pengeluaranWajib, { compact: true })) + ' &bull; Gaya ' + esc(global.CFLogic.formatIDR(cf.pengeluaranGayaHidup, { compact: true })) + '</span>' + global.CFCharts.sparklineArea(trenKeluar, '#EF4444', 28) + '</div>' +
              '</div>' +

              '<div class="cf2-kpi-card">' +
                '<div class="cf2-kpi-top"><span class="kpi-icon-box wallet">' + global.Ikon('wallet', 17) + '</span><span class="kpi-label">Net Cashflow</span></div>' +
                '<div class="kpi-value tabular-nums">' + esc(global.CFLogic.formatIDR(cf.netCashflow, { signed: true })) + '</div>' +
                '<div class="cf2-kpi-spark"><span class="kpi-caption">Transfer &amp; Penggantian dikecualikan</span>' + global.CFCharts.sparklineArea(trenNet, '#3B82F6', 28) + '</div>' +
              '</div>' +

              '<div class="cf2-kpi-card card-emerald-tint" style="flex-direction:row;align-items:center;gap:14px">' +
                '<div class="donut-svg-box">' + global.CFCharts.ringProgress(Math.max(0, cf.savingsRate), 82, 8, '') + '</div>' +
                '<div style="min-width:0">' +
                  '<div class="kpi-label">Savings Rate</div>' +
                  '<div class="kpi-value text-primary-brand tabular-nums" style="font-size:24px;margin:2px 0">' + esc(global.CFLogic.formatPct(cf.savingsRate)) + '</div>' +
                  '<div class="kpi-caption">Transfer &amp; Penggantian dikecualikan</div>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<!-- Ledger Card -->' +
            '<div class="card card-flush">' +
              '<div class="cf2-ledger-toolbar">' +
                '<div class="cf2-ledger-search">' +
                  '<span class="cf2-ledger-search-ico">' + global.Ikon('search', 16) + '</span>' +
                  '<input id="ak-filter-q" type="search" class="form-input" placeholder="Cari transaksi, deskripsi, atau kategori..." value="' + esc(st.q) + '" />' +
                '</div>' +
                '<div style="display:flex;align-items:center;gap:8px">' +
                  '<span class="card-subtitle">Tampilkan</span>' +
                  '<select id="ak-per-page" class="form-select" style="width:auto">' +
                    [10, 25, 50, 'ALL'].map(function (n) {
                      return '<option value="' + n + '" ' + (String(st.perPage) === String(n) ? 'selected' : '') + '>' + (n === 'ALL' ? 'Semua' : n) + '</option>';
                    }).join('') +
                  '</select>' +
                '</div>' +
              '</div>' +

              (pagedRows.length ? (
                '<div class="desktop-table-wrap"><table class="data-table"><thead><tr>' +
                  '<th>Tanggal</th><th>Deskripsi</th><th>Kategori</th><th>Jenis</th><th>Sumber</th><th>Tujuan</th><th>Anggota</th><th class="num-right">Jumlah</th><th class="num-right">Aksi</th>' +
                '</tr></thead><tbody>' +
                  pagedRows.map(function (r) {
                    var jenisBadge = r.Tipe === 'Transfer' ? '<span class="badge badge-transfer">Transfer</span>'
                      : (r.Tipe === 'Reimburse' ? '<span class="badge badge-warning">Penggantian</span>'
                      : (r.Tipe === 'Penyesuaian' ? '<span class="badge badge-wajib">Penyesuaian</span>'
                      : (r.Tipe === 'Pemasukan' ? '<span class="badge badge-emerald">Pemasukan</span>'
                      : '<span class="badge badge-critical">Pengeluaran</span>')));
                    var nomCls = (r.Tipe === 'Pemasukan') ? 'text-income' : (r.Tipe === 'Pengeluaran' ? 'text-expense' : '');
                    var nomVal = (r.Tipe === 'Pengeluaran' || (r.Tipe === 'Penyesuaian' && r.SifatPengeluaran === 'Kurang')) ? -Number(r.Nominal) : Number(r.Nominal);
                    var nomStr = global.CFLogic.formatIDR(nomVal, { signed: r.Tipe === 'Pemasukan' || r.Tipe === 'Pengeluaran' || r.Tipe === 'Penyesuaian' });
                    return '<tr>' +
                      '<td class="tabular-nums" style="white-space:nowrap">' + esc(r.Tanggal) + '</td>' +
                      '<td><div style="font-weight:600">' + esc(r.Catatan || r.Kategori) + '</div>' + (r.SifatPengeluaran ? '<div class="card-subtitle">' + esc(r.SifatPengeluaran) + '</div>' : '') + '</td>' +
                      '<td>' + esc(r.Kategori) + '</td>' +
                      '<td>' + jenisBadge + '</td>' +
                      '<td>' + esc(r.SumberDana) + '</td>' +
                      '<td>' + esc(r.DompetTujuan || '-') + '</td>' +
                      '<td>' + badgePelaku(r.Pelaku) + '</td>' +
                      '<td class="num-right tabular-nums ' + nomCls + '" style="font-weight:700;white-space:nowrap">' + esc(nomStr) + '</td>' +
                      '<td class="num-right" style="white-space:nowrap">' +
                        '<button type="button" class="icon-btn-sm" data-ak-edit="' + esc(r.ID) + '" title="Edit">' + global.Ikon('edit', 15) + '</button> ' +
                        '<button type="button" class="icon-btn-sm text-critical" data-ak-del="' + esc(r.ID) + '" title="Hapus">' + global.Ikon('trash', 15) + '</button>' +
                      '</td>' +
                    '</tr>';
                  }).join('') +
                '</tbody></table></div>' +
                '<div class="mobile-card-list">' +
                  pagedRows.map(function (r) {
                    var nomCls = (r.Tipe === 'Pemasukan') ? 'text-income' : (r.Tipe === 'Pengeluaran' ? 'text-expense' : '');
                    var nomVal = (r.Tipe === 'Pengeluaran' || (r.Tipe === 'Penyesuaian' && r.SifatPengeluaran === 'Kurang')) ? -Number(r.Nominal) : Number(r.Nominal);
                    return '<div class="mobile-item-card">' +
                      '<div class="mobile-item-top"><div><div class="mobile-item-title">' + esc(r.Catatan || r.Kategori) + '</div><div class="mobile-item-sub">' + esc(r.Tanggal) + ' &bull; ' + esc(r.Kategori) + (r.DompetTujuan ? (' &bull; ' + esc(r.SumberDana) + ' &rarr; ' + esc(r.DompetTujuan)) : '') + '</div></div>' +
                      '<div class="mobile-item-amount tabular-nums ' + nomCls + '">' + esc(global.CFLogic.formatIDR(nomVal, { signed: r.Tipe === 'Pemasukan' || r.Tipe === 'Pengeluaran' || r.Tipe === 'Penyesuaian' })) + '</div></div>' +
                      '<div class="mobile-item-bottom"><div class="mobile-item-badges">' + badgePelaku(r.Pelaku) + '<span class="badge badge-transfer">' + esc(r.Tipe) + '</span></div>' +
                      '<div class="mobile-item-actions"><button type="button" class="icon-btn-sm" data-ak-edit="' + esc(r.ID) + '">' + global.Ikon('edit', 15) + '</button><button type="button" class="icon-btn-sm text-critical" data-ak-del="' + esc(r.ID) + '">' + global.Ikon('trash', 15) + '</button></div></div>' +
                    '</div>';
                  }).join('') +
                '</div>' +
                '<div class="cf2-pagination-foot">' +
                  '<span>Menampilkan ' + (startIdx + 1) + '&ndash;' + Math.min(startIdx + pagedRows.length, totalRows) + ' dari ' + totalRows + ' transaksi</span>' +
                  '<div class="cf2-page-btns">' +
                    '<button type="button" class="cf2-page-btn" id="ak-prev-page" ' + (st.page <= 1 ? 'disabled' : '') + '>&lsaquo;</button>' +
                    '<span class="cf2-page-btn active tabular-nums">' + st.page + ' / ' + totalPages + '</span>' +
                    '<button type="button" class="cf2-page-btn" id="ak-next-page" ' + (st.page >= totalPages ? 'disabled' : '') + '>&rsaquo;</button>' +
                  '</div>' +
                '</div>'
              ) : '<div class="empty-state"><h3>Belum ada transaksi pada filter ini</h3><p>Catat pemasukan, pengeluaran, atau ubah filter periode.</p><button type="button" class="btn btn-primary" id="ak-empty-add">+ Catat Transaksi</button></div>') +
            '</div>' +
          '</div>';

        ctx.nanti(function (root) {
          var addBtn = $('#ak-add-btn', root);
          if (addBtn) addBtn.onclick = function () { bukaModalArusKas(bundle, null, 'Pengeluaran'); };
          if ($('#ak-empty-add', root)) $('#ak-empty-add', root).onclick = function () { bukaModalArusKas(bundle, null, 'Pengeluaran'); };

          $('#ak-pdf-btn', root).onclick = function () {
            cetakLaporanBulananA4(bundle, st.ym === 'ALL' ? (periodes[0] && periodes[0].ym) : st.ym);
          };

          $$('[data-ak-tipe]', root).forEach(function (b) {
            b.onclick = function () { st.tipe = b.getAttribute('data-ak-tipe'); st.page = 1; global.Router.segarkanDiam(); };
          });
          $('#ak-filter-ym', root).onchange = function (e) { st.ym = e.target.value; st.page = 1; global.Router.segarkanDiam(); };
          $('#ak-filter-sifat', root).onchange = function (e) { st.sifat = e.target.value; st.page = 1; global.Router.segarkanDiam(); };
          $('#ak-filter-pelaku', root).onchange = function (e) { st.pelaku = e.target.value; st.page = 1; global.Router.segarkanDiam(); };
          $('#ak-filter-q', root).oninput = function (e) { st.q = e.target.value; st.page = 1; global.Router.segarkanDiam(); };
          $('#ak-per-page', root).onchange = function (e) { st.perPage = e.target.value; st.page = 1; global.Router.segarkanDiam(); };
          if ($('#ak-prev-page', root)) $('#ak-prev-page', root).onclick = function () { if (st.page > 1) { st.page--; global.Router.segarkanDiam(); } };
          if ($('#ak-next-page', root)) $('#ak-next-page', root).onclick = function () { if (st.page < totalPages) { st.page++; global.Router.segarkanDiam(); } };

          $$('[data-ak-edit]', root).forEach(function (b) {
            b.onclick = function () {
              var id = b.getAttribute('data-ak-edit');
              var found = bundle.arusKas.find(function (x) { return x.ID === id; });
              if (found) bukaModalArusKas(bundle, found);
            };
          });
          $$('[data-ak-del]', root).forEach(function (b) {
            b.onclick = function () {
              var id = b.getAttribute('data-ak-del');
              if (!confirm('Hapus transaksi ' + id + '?')) return;
              global.T('aruskas.hapus', { id: id }, { sesudah: [['bundle.utama', {}]] }).then(function () {
                toast('Transaksi berhasil dihapus.', 'success');
                global.Router.muatUlang();
              }).catch(function (err) { toast(err.message, 'error'); });
            };
          });
        });
      });
    }
  });

  // ============================================================================
  // HALAMAN 4: DANA DARURAT (EMERGENCY FUND — Mengacu Visual Reference JPG Resmi)
  // ============================================================================
  global.Router.daftar('darurat', {
    judul: 'Dana Darurat',
    muat: function () { return [['bundle.utama', {}]]; },
    render: function (ctx) {
      return global.Q('bundle.utama', {}).then(function (bundle) {
        if (ctx.basi() || !bundle) return;
        var dd = global.CFLogic.hitungDanaDarurat(bundle.danaDarurat, bundle.arusKas, bundle.pengaturan);
        var filterMutasi = global.Router.HST.ddFilter || 'Semua';

        // Hitung saldo berjalan (running balance) secara kronologis tanpa mengubah formula saldo
        var krono = dd.rows.slice().reverse();
        var runBal = 0;
        var balMap = {};
        krono.forEach(function (r) {
          var nom = Number(r.Nominal) || 0;
          runBal += (r.Tipe === 'Setor' ? nom : -nom);
          if (runBal < 0) runBal = 0;
          balMap[r.ID] = runBal;
        });

        var filteredRows = dd.rows.filter(function (r) {
          return filterMutasi === 'Semua' || r.Tipe === filterMutasi;
        });

        ctx.el.innerHTML =
          '<div class="page-stack">' +
            '<div class="page-header">' +
              '<div><h1 class="page-title">Dana Darurat</h1><p class="page-subtitle">Persiapkan dana darurat bersama untuk menghadapi ketidakpastian hidup.</p></div>' +
              '<div class="page-actions">' +
                '<a href="#/pengaturan" class="btn btn-secondary">' + global.Ikon('pengaturan', 16) + '<span>Pengaturan Target</span></a>' +
              '</div>' +
            '</div>' +

            '<div class="dd2-split-grid">' +
              '<!-- Kolom Kiri: Hero Progress + Tombol Setor/Tarik -->' +
              '<div class="dd2-left-col">' +
                '<div class="card">' +
                  '<div class="dd2-hero-split">' +
                    '<div class="donut-svg-box">' + global.CFCharts.ringProgress(dd.pctTercapai, 148, 13, 'Tercapai') + '</div>' +
                    '<div class="dd2-metric-list">' +
                      '<div><div class="card-subtitle">Saldo Terkumpul</div><div class="kpi-value tabular-nums" style="font-size:28px;margin-top:2px">' + esc(global.CFLogic.formatIDR(dd.saldoTerkumpul)) + '</div></div>' +
                      '<div class="dd2-metric-row"><span class="dd2-metric-ico">' + global.Ikon('shield', 15) + '</span><div><div class="card-subtitle">Target Dana Darurat (' + dd.kelipatan + 'x &bull; ~' + (dd.rataBulananDipakai > 0 ? (dd.saldoTerkumpul / dd.rataBulananDipakai).toFixed(1) : '0.0') + ' bln tercakup)</div><b class="tabular-nums" style="font-size:15px">' + esc(global.CFLogic.formatIDR(dd.targetDarurat)) + '</b></div></div>' +
                      '<div class="dd2-metric-row"><span class="dd2-metric-ico">' + global.Ikon('alert', 15) + '</span><div><div class="card-subtitle">Sisa Kekurangan</div><b class="tabular-nums ' + (dd.kekurangan > 0 ? 'text-expense' : 'text-income') + '" style="font-size:15px">' + (dd.kekurangan > 0 ? esc(global.CFLogic.formatIDR(dd.kekurangan)) : 'Rp 0 (Tercapai!)') + '</b></div></div>' +
                    '</div>' +
                  '</div>' +
                  '<div class="alert-banner alert-emerald" style="margin-top:16px"><span class="alert-icon">' + global.Ikon('check', 16) + '</span><p class="alert-text">' + esc(dd.statusLabel) + '</p></div>' +
                '</div>' +

                '<div class="dd2-action-row">' +
                  '<button type="button" class="dd2-action-btn setor" id="dd-setor-btn">' +
                    '<span style="display:flex;align-items:center;gap:8px">' + global.Ikon('shield', 18) + '<span>Setor Dana Darurat</span></span>' +
                    global.Ikon('chevron-right', 17) +
                  '</button>' +
                  '<button type="button" class="dd2-action-btn tarik" id="dd-tarik-btn">' +
                    '<span style="display:flex;align-items:center;gap:8px">' + global.Ikon('alert', 18) + '<span>Tarik Darurat</span></span>' +
                    global.Ikon('chevron-right', 17) +
                  '</button>' +
                '</div>' +
              '</div>' +

              '<!-- Kolom Kanan: Kalkulator Target & Distribusi Penyimpanan -->' +
              '<div class="dd2-right-col">' +
                '<div class="card">' +
                  '<div style="margin-bottom:14px">' +
                    '<div class="card-subtitle" style="margin-bottom:8px;font-weight:600">Target Basis</div>' +
                    '<div class="dd2-seg-3">' +
                      [['Wajib', 'Pengeluaran Wajib'], ['Semua', 'Total Pengeluaran'], ['Manual', 'Manual']].map(function (b) {
                        return '<button type="button" class="dd2-choice-pill ' + (dd.basis === b[0] ? 'active' : '') + '" data-dd-basis="' + b[0] + '">' + b[1] + '</button>';
                      }).join('') +
                    '</div>' +
                    (dd.basis === 'Manual' ? (
                      '<div style="display:flex;gap:8px;margin-top:10px">' +
                        '<input id="dd-manual-input" type="number" min="0" class="form-input tabular-nums" value="' + esc((bundle.pengaturan && bundle.pengaturan.NominalPatokanDarurat) || 10000000) + '" placeholder="Patokan bulanan (Rp)" />' +
                        '<button type="button" class="btn btn-primary btn-sm" id="dd-manual-save">Simpan</button>' +
                      '</div>'
                    ) : '') +
                  '</div>' +
                  '<div>' +
                    '<div class="card-subtitle" style="margin-bottom:8px;font-weight:600">Multiplier Target</div>' +
                    '<div class="dd2-seg-4">' +
                      [3, 6, 9, 12].map(function (m) {
                        return '<button type="button" class="dd2-choice-pill ' + (Number(dd.kelipatan) === m ? 'active' : '') + '" data-dd-mult="' + m + '">' + m + 'x</button>';
                      }).join('') +
                    '</div>' +
                  '</div>' +
                '</div>' +

                '<div class="card">' +
                  '<div class="card-head" style="margin-bottom:12px"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('wallet', 17) + '</span><h2 class="card-title">Distribusi Penyimpanan</h2></div><span class="card-subtitle">' + dd.sebaranInstrumen.length + ' akun</span></div>' +
                  '<div class="page-stack" style="gap:12px">' +
                    (dd.sebaranInstrumen.length ? dd.sebaranInstrumen.map(function (inst) {
                      return '<div class="dd2-dist-row">' +
                        '<span class="truncate" style="font-weight:600">' + esc(inst.instrumen) + '</span>' +
                        '<div class="progress-track"><div class="progress-fill" style="width:' + inst.pct.toFixed(1) + '%;background:' + esc(inst.warna) + '"></div></div>' +
                        '<span class="card-subtitle tabular-nums">' + Math.round(inst.pct) + '%</span>' +
                        '<b class="tabular-nums" style="text-align:right">' + esc(global.CFLogic.formatIDR(inst.nominal)) + '</b>' +
                      '</div>';
                    }).join('') : '<p class="card-subtitle">Belum ada saldo dana darurat.</p>') +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div class="card card-flush">' +
              '<div class="table-section-head">' +
                '<div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('clock', 17) + '</span><h2 class="card-title">Riwayat Mutasi</h2></div>' +
                '<select id="dd-filter-tipe" class="form-select" style="width:auto">' +
                  '<option value="Semua" ' + (filterMutasi === 'Semua' ? 'selected' : '') + '>Semua Aktivitas</option>' +
                  '<option value="Setor" ' + (filterMutasi === 'Setor' ? 'selected' : '') + '>Setoran</option>' +
                  '<option value="Tarik" ' + (filterMutasi === 'Tarik' ? 'selected' : '') + '>Penarikan</option>' +
                '</select>' +
              '</div>' +
              (filteredRows.length ? '<div class="desktop-table-wrap"><table class="data-table"><thead><tr><th>Tanggal</th><th>Keterangan</th><th>Jenis</th><th>Instrumen</th><th>Pelaku</th><th class="num-right">Jumlah</th><th class="num-right">Saldo Akhir</th><th>Catatan</th><th class="num-right">Aksi</th></tr></thead><tbody>' +
                filteredRows.map(function (r) {
                  var isSetor = r.Tipe === 'Setor';
                  return '<tr>' +
                    '<td class="tabular-nums" style="white-space:nowrap">' + esc(r.Tanggal) + '</td>' +
                    '<td style="font-weight:600">' + (isSetor ? 'Setor Dana Darurat' : 'Tarik Dana Darurat') + '</td>' +
                    '<td><span class="badge ' + (isSetor ? 'badge-setor' : 'badge-tarik') + '">' + (isSetor ? 'Setoran' : 'Penarikan') + '</span></td>' +
                    '<td>' + esc(r.Instrumen) + '</td>' +
                    '<td>' + badgePelaku(r.Pelaku) + '</td>' +
                    '<td class="num-right tabular-nums ' + (isSetor ? 'text-income' : 'text-expense') + '" style="font-weight:700;white-space:nowrap">' + esc(global.CFLogic.formatIDR(isSetor ? Number(r.Nominal) : -Number(r.Nominal), { signed: true })) + '</td>' +
                    '<td class="num-right tabular-nums" style="font-weight:600;white-space:nowrap">' + esc(global.CFLogic.formatIDR(balMap[r.ID] || 0)) + '</td>' +
                    '<td>' + esc(r.Catatan || '-') + '</td>' +
                    '<td class="num-right"><button type="button" class="icon-btn-sm text-critical" data-dd-del="' + esc(r.ID) + '" title="Hapus">' + global.Ikon('trash', 15) + '</button></td>' +
                  '</tr>';
                }).join('') +
              '</tbody></table></div>' +
              '<div class="mobile-card-list">' +
                filteredRows.map(function (r) {
                  var isSetor = r.Tipe === 'Setor';
                  return '<div class="mobile-item-card"><div class="mobile-item-top"><div><div class="mobile-item-title">' + esc(r.Instrumen) + '</div><div class="mobile-item-sub">' + esc(r.Tanggal) + ' &bull; Saldo: ' + esc(global.CFLogic.formatIDR(balMap[r.ID] || 0)) + '</div></div>' +
                    '<div class="mobile-item-amount tabular-nums ' + (isSetor ? 'text-income' : 'text-expense') + '">' + esc(global.CFLogic.formatIDR(isSetor ? Number(r.Nominal) : -Number(r.Nominal), { signed: true })) + '</div></div>' +
                    '<div class="mobile-item-bottom"><div class="mobile-item-badges"><span class="badge ' + (isSetor ? 'badge-setor' : 'badge-tarik') + '">' + esc(r.Tipe) + '</span>' + badgePelaku(r.Pelaku) + '</div>' +
                    '<button type="button" class="icon-btn-sm text-critical" data-dd-del="' + esc(r.ID) + '">' + global.Ikon('trash', 15) + '</button></div></div>';
                }).join('') +
              '</div>' : '<div class="empty-state"><h3>Belum ada mutasi dana darurat</h3><p>Mulai sisihkan setoran dana darurat pertama Anda.</p></div>') +
            '</div>' +
          '</div>';

        ctx.nanti(function (root) {
          $('#dd-setor-btn', root).onclick = function () { bukaModalDarurat(bundle, 'Setor'); };
          $('#dd-tarik-btn', root).onclick = function () { bukaModalDarurat(bundle, 'Tarik'); };
          $('#dd-filter-tipe', root).onchange = function (e) { global.Router.HST.ddFilter = e.target.value; global.Router.segarkanDiam(); };

          if ($('#dd-manual-save', root)) {
            $('#dd-manual-save', root).onclick = function () {
              var pat = Number($('#dd-manual-input', root).value);
              if (!pat || pat <= 0) return toast('Patokan nominal harus > 0.', 'error');
              global.T('darurat.target', { basis: 'Manual', kelipatan: dd.kelipatan, patokanManual: pat }, { sesudah: [['bundle.utama', {}]] }).then(function () {
                toast('Patokan manual Dana Darurat disimpan.', 'success');
                global.Router.muatUlang();
              }).catch(function (err) { toast(err.message, 'error'); });
            };
          }

          $$('[data-dd-basis]', root).forEach(function (b) {
            b.onclick = function () {
              global.T('darurat.target', { basis: b.getAttribute('data-dd-basis'), kelipatan: dd.kelipatan }, { sesudah: [['bundle.utama', {}]] }).then(function () {
                toast('Basis target Dana Darurat diperbarui.', 'success');
                global.Router.muatUlang();
              }).catch(function (err) { toast(err.message, 'error'); });
            };
          });
          $$('[data-dd-mult]', root).forEach(function (b) {
            b.onclick = function () {
              global.T('darurat.target', { basis: dd.basis, kelipatan: Number(b.getAttribute('data-dd-mult')) }, { sesudah: [['bundle.utama', {}]] }).then(function () {
                toast('Kelipatan target diperbarui.', 'success');
                global.Router.muatUlang();
              }).catch(function (err) { toast(err.message, 'error'); });
            };
          });
          $$('[data-dd-del]', root).forEach(function (b) {
            b.onclick = function () {
              var id = b.getAttribute('data-dd-del');
              if (!confirm('Hapus mutasi ' + id + '?')) return;
              global.T('darurat.hapus', { id: id }, { sesudah: [['bundle.utama', {}]] }).then(function () {
                toast('Mutasi dihapus.', 'success');
                global.Router.muatUlang();
              }).catch(function (err) { toast(err.message, 'error'); });
            };
          });
        });
      });
    }
  });

  // ============================================================================
  // HALAMAN 5: INVESTASI DCA & GUARDRAIL (Mengacu Visual Reference JPG Resmi)
  // ============================================================================
  global.Router.daftar('dca', {
    judul: 'Investasi',
    muat: function () { return [['bundle.utama', {}]]; },
    render: function (ctx) {
      return global.Q('bundle.utama', {}).then(function (bundle) {
        if (ctx.basi() || !bundle) return;
        var tabAset = global.Router.HST.dcaTab || 'Semua';
        var sahamSubTab = global.Router.HST.sahamSubTab || 'Ringkasan';
        var dca = global.CFLogic.hitungPortofolioDCA(bundle.portofolioDCA, bundle.hargaPasar, bundle.pengaturan, tabAset);
        var divFilter = global.Router.HST.divFilter = global.Router.HST.divFilter || { tahun: 'Semua', ticker: 'Semua', status: 'Semua', q: '', page: 1 };
        var divAll = global.CFLogic.hitungDividenSaham(bundle.dividenSaham, dca.holdingsAll, { tahun: 'Semua', ticker: 'Semua', status: 'Semua', q: '' });
        var divSum = global.CFLogic.hitungDividenSaham(bundle.dividenSaham, dca.holdingsAll, divFilter);
        var dcaSegs = dca.alokasi.map(function (a) { return { label: a.label, value: a.nilai, pct: a.aktualPct, color: a.warna }; });

        var lastSync = '';
        (bundle.hargaPasar || []).forEach(function (h) {
          if (h.LastPriceSync && (!lastSync || String(h.LastPriceSync) > lastSync)) lastSync = String(h.LastPriceSync);
        });

        var sparkDummy = [60, 68, 65, 76, 82, 95];
        var divYears = Array.from(new Set((bundle.dividenSaham || []).map(function (d) { return String(d.Tanggal || '').slice(0, 4); }).filter(Boolean))).sort().reverse();
        var divTickers = Array.from(new Set((bundle.dividenSaham || []).map(function (d) { return String(d.Ticker || '').toUpperCase(); }).filter(Boolean))).sort();
        var divPageSize = 10;
        var divTotalPages = Math.max(1, Math.ceil(divSum.rows.length / divPageSize));
        if ((divFilter.page || 1) > divTotalPages) divFilter.page = divTotalPages;
        var divPaged = divSum.rows.slice(((divFilter.page || 1) - 1) * divPageSize, (divFilter.page || 1) * divPageSize);
        var totalReturnCombined = dca.totalRealizedPL + dca.totalUnrealizedPL + divAll.totalBersih;

        var sahamSubNavHtml = tabAset === 'Saham' ? (
          '<div class="pill-tabs" style="width:fit-content">' +
            [['Ringkasan', 'Ringkasan'], ['BeliJual', 'Beli / Jual'], ['Dividen', 'Dividen'], ['Riwayat', 'Riwayat']].map(function (st) {
              return '<button type="button" class="pill-tab ' + (sahamSubTab === st[0] ? 'active' : '') + '" data-saham-sub="' + st[0] + '">' + st[1] + '</button>';
            }).join('') +
          '</div>'
        ) : '';

        var dividenSectionHtml = (tabAset === 'Saham' && sahamSubTab === 'Dividen') ? (
          '<div class="page-stack">' +
            '<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center">' +
              '<div><h2 class="card-title">Manajemen Dividen &amp; Reinvestasi Saham</h2><p class="card-subtitle">Dividen Bersih dicatat terpisah dari Capital Gain/Loss (Realized &amp; Unrealized P/L).</p></div>' +
              '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
                '<button type="button" class="btn btn-primary btn-sm" id="div-add-btn">' + global.Ikon('plus', 15) + '<span>Catat Dividen</span></button>' +
                '<button type="button" class="btn btn-secondary btn-sm" id="div-reinvest-btn">' + global.Ikon('trending-up', 15) + '<span>Reinvest Dividen</span></button>' +
              '</div>' +
            '</div>' +

            '<div class="kpi-grid-4">' +
              '<div class="cf2-kpi-card"><div class="cf2-kpi-top"><span class="kpi-icon-box income">' + global.Ikon('arrow-down', 17) + '</span><span class="kpi-label">Total Dividen Bruto</span></div><div class="kpi-value tabular-nums">' + esc(global.CFLogic.formatIDR(divSum.totalBruto)) + '</div><div class="kpi-caption tabular-nums">Pajak: ' + esc(global.CFLogic.formatIDR(divSum.totalPajak)) + '</div></div>' +
              '<div class="cf2-kpi-card"><div class="cf2-kpi-top"><span class="kpi-icon-box income">' + global.Ikon('check', 17) + '</span><span class="kpi-label">Total Dividen Bersih</span></div><div class="kpi-value text-income tabular-nums">' + esc(global.CFLogic.formatIDR(divSum.totalBersih)) + '</div><div class="kpi-caption tabular-nums">Yield on Cost: ' + (divSum.portfolioYieldOnCost !== null ? esc(global.CFLogic.formatPct(divSum.portfolioYieldOnCost)) : '-') + '</div></div>' +
              '<div class="cf2-kpi-card"><div class="cf2-kpi-top"><span class="kpi-icon-box wallet">' + global.Ikon('trending-up', 17) + '</span><span class="kpi-label">Total Direinvestasikan</span></div><div class="kpi-value text-primary-brand tabular-nums">' + esc(global.CFLogic.formatIDR(divSum.totalDireinvestasikan)) + '</div><div class="kpi-caption tabular-nums">Rasio Reinvest: ' + esc(global.CFLogic.formatPct(divSum.reinvestPct)) + '</div></div>' +
              '<div class="cf2-kpi-card"><div class="cf2-kpi-top"><span class="kpi-icon-box wallet">' + global.Ikon('wallet', 17) + '</span><span class="kpi-label">Dividen Belum Direinvest</span></div><div class="kpi-value tabular-nums">' + esc(global.CFLogic.formatIDR(divSum.totalSisa)) + '</div><div class="kpi-caption">Tersedia di dompet kas</div></div>' +
            '</div>' +

            '<div class="dca2-mid-grid">' +
              '<div class="card">' +
                '<div class="card-head"><h3 class="card-title">Tren Dividen Bulanan</h3><span class="badge badge-emerald tabular-nums">' + esc(global.CFLogic.formatPct(divSum.reinvestPct)) + ' Reinvest</span></div>' +
                (divSum.perBulan.length ? global.CFCharts.sparklineArea(divSum.perBulan.map(function (b) { return b.bersih; }), '#059669', 90) : '<p class="card-subtitle">Belum ada data dividen bulanan.</p>') +
                '<div class="set2-paper-grid2" style="margin-top:10px">' +
                  '<div class="set2-paper-panel"><div class="card-subtitle">Dividen Tunai (Sisa)</div><b class="tabular-nums">' + esc(global.CFLogic.formatIDR(divSum.totalSisa)) + '</b></div>' +
                  '<div class="set2-paper-panel"><div class="card-subtitle">Direinvestasikan</div><b class="tabular-nums text-primary-brand">' + esc(global.CFLogic.formatIDR(divSum.totalDireinvestasikan)) + '</b></div>' +
                '</div>' +
              '</div>' +

              '<div class="card">' +
                '<div class="card-head"><h3 class="card-title">Dividen Tahunan &amp; Pertumbuhan</h3></div>' +
                (divSum.perTahun.length ? divSum.perTahun.map(function (y) {
                  return '<div class="set2-paper-kv"><span><b>' + esc(y.tahun) + '</b></span><div style="text-align:right"><b class="tabular-nums text-income">' + esc(global.CFLogic.formatIDR(y.bersih)) + '</b>' + (y.growthPct !== null ? ' <span class="card-subtitle tabular-nums">(' + (y.growthPct >= 0 ? '+' : '') + y.growthPct.toFixed(1) + '%)</span>' : '') + '</div></div>';
                }).join('') : '<p class="card-subtitle">Belum ada riwayat tahunan.</p>') +
              '</div>' +

              '<div class="card dca2-mid-target">' +
                '<div class="card-head"><h3 class="card-title">Dividen per Saham</h3></div>' +
                (divSum.perTicker.length ? divSum.perTicker.map(function (t) {
                  return '<div class="set2-paper-kv"><span><b>' + esc(t.ticker) + '</b>' + (t.yieldOnCost !== null ? ' <span class="card-subtitle">(' + t.yieldOnCost.toFixed(2) + '% YoC)</span>' : '') + '</span><b class="tabular-nums">' + esc(global.CFLogic.formatIDR(t.bersih)) + '</b></div>';
                }).join('') : '<p class="card-subtitle">Belum ada data ticker dividen.</p>') +
              '</div>' +
            '</div>' +

            '<div class="card card-flush">' +
              '<div class="cf2-ledger-toolbar">' +
                '<div class="cf2-ledger-search"><span class="cf2-ledger-search-ico">' + global.Ikon('search', 16) + '</span><input id="div-q" type="search" class="form-input" placeholder="Cari ticker, nama saham, atau catatan..." value="' + esc(divFilter.q || '') + '" /></div>' +
                '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
                  '<select id="div-f-tahun" class="form-select" style="width:auto"><option value="Semua">Semua Tahun</option>' + divYears.map(function (y) { return '<option value="' + y + '" ' + (divFilter.tahun === y ? 'selected' : '') + '>' + y + '</option>'; }).join('') + '</select>' +
                  '<select id="div-f-ticker" class="form-select" style="width:auto"><option value="Semua">Semua Ticker</option>' + divTickers.map(function (t) { return '<option value="' + t + '" ' + (divFilter.ticker === t ? 'selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select>' +
                  '<select id="div-f-status" class="form-select" style="width:auto"><option value="Semua">Semua Status</option><option value="Diterima" ' + (divFilter.status === 'Diterima' ? 'selected' : '') + '>Diterima</option><option value="Sebagian Direinvestasikan" ' + (divFilter.status === 'Sebagian Direinvestasikan' ? 'selected' : '') + '>Sebagian Direinvestasikan</option><option value="Sudah Direinvestasikan" ' + (divFilter.status === 'Sudah Direinvestasikan' ? 'selected' : '') + '>Sudah Direinvestasikan</option></select>' +
                '</div>' +
              '</div>' +
              (divPaged.length ? (
                '<div class="desktop-table-wrap"><table class="data-table"><thead><tr>' +
                  '<th>Tanggal</th><th>Ticker</th><th>Nama Saham</th><th class="num-right">Div/Lembar</th><th class="num-right">Lembar</th><th class="num-right">Bruto</th><th class="num-right">Pajak</th><th class="num-right">Bersih</th><th class="num-right">Reinvest</th><th class="num-right">Sisa Dana</th><th>Status</th><th class="num-right">Aksi</th>' +
                '</tr></thead><tbody>' +
                  divPaged.map(function (d) {
                    var stCls = d.Status === 'Sudah Direinvestasikan' ? 'badge-emerald' : (d.Status === 'Sebagian Direinvestasikan' ? 'badge-warning' : 'badge-transfer');
                    return '<tr>' +
                      '<td class="tabular-nums" style="white-space:nowrap">' + esc(d.Tanggal) + '</td>' +
                      '<td><b>' + esc(d.Ticker) + '</b></td>' +
                      '<td>' + esc(d.NamaSaham) + '</td>' +
                      '<td class="num-right tabular-nums">' + esc(global.CFLogic.formatIDR(d.DividenPerSaham)) + '</td>' +
                      '<td class="num-right tabular-nums">' + esc(d.JumlahLembar) + '</td>' +
                      '<td class="num-right tabular-nums">' + esc(global.CFLogic.formatIDR(d.DividenBruto)) + '</td>' +
                      '<td class="num-right tabular-nums">' + esc(global.CFLogic.formatIDR(d.Pajak)) + '</td>' +
                      '<td class="num-right tabular-nums text-income" style="font-weight:700">' + esc(global.CFLogic.formatIDR(d.DividenBersih)) + '</td>' +
                      '<td class="num-right tabular-nums">' + esc(global.CFLogic.formatIDR(d.DanaDireinvestasikan)) + '</td>' +
                      '<td class="num-right tabular-nums" style="font-weight:700">' + esc(global.CFLogic.formatIDR(d.SisaDana)) + '</td>' +
                      '<td><span class="badge ' + stCls + '">' + esc(d.Status) + '</span></td>' +
                      '<td class="num-right" style="white-space:nowrap">' +
                        (d.SisaDana > 0 ? '<button type="button" class="icon-btn-sm" data-div-reinv="' + esc(d.ID) + '" title="Reinvest">' + global.Ikon('trending-up', 15) + '</button>' : '') +
                        '<button type="button" class="icon-btn-sm" data-div-det="' + esc(d.ID) + '" title="Detail">' + global.Ikon('eye', 15) + '</button>' +
                        '<button type="button" class="icon-btn-sm" data-div-edit="' + esc(d.ID) + '" title="Edit">' + global.Ikon('edit', 15) + '</button>' +
                        '<button type="button" class="icon-btn-sm text-critical" data-div-del="' + esc(d.ID) + '" title="Hapus">' + global.Ikon('trash', 15) + '</button>' +
                      '</td>' +
                    '</tr>';
                  }).join('') +
                '</tbody></table></div>' +
                '<div class="mobile-card-list">' +
                  divPaged.map(function (d) {
                    return '<div class="mobile-item-card">' +
                      '<div class="mobile-item-top"><div><div class="mobile-item-title">' + esc(d.Ticker) + ' &bull; ' + esc(d.NamaSaham) + '</div><div class="mobile-item-sub">' + esc(d.Tanggal) + ' &bull; Sisa: ' + esc(global.CFLogic.formatIDR(d.SisaDana)) + '</div></div>' +
                      '<div class="mobile-item-amount tabular-nums text-income">' + esc(global.CFLogic.formatIDR(d.DividenBersih)) + '</div></div>' +
                      '<div class="mobile-item-bottom"><span class="badge badge-transfer">' + esc(d.Status) + '</span>' +
                      '<div style="display:flex;gap:4px">' +
                        (d.SisaDana > 0 ? '<button type="button" class="icon-btn-sm" data-div-reinv="' + esc(d.ID) + '" title="Reinvest">' + global.Ikon('trending-up', 15) + '</button>' : '') +
                        '<button type="button" class="icon-btn-sm" data-div-det="' + esc(d.ID) + '" title="Detail">' + global.Ikon('eye', 15) + '</button>' +
                        '<button type="button" class="icon-btn-sm" data-div-edit="' + esc(d.ID) + '" title="Edit">' + global.Ikon('edit', 15) + '</button>' +
                        '<button type="button" class="icon-btn-sm text-critical" data-div-del="' + esc(d.ID) + '" title="Hapus">' + global.Ikon('trash', 15) + '</button>' +
                      '</div></div>' +
                    '</div>';
                  }).join('') +
                '</div>' +
                '<div class="cf2-pagination-foot">' +
                  '<span>Halaman ' + (divFilter.page || 1) + ' / ' + divTotalPages + ' (' + divSum.rows.length + ' dividen)</span>' +
                  '<div class="cf2-page-btns"><button type="button" class="cf2-page-btn" id="div-prev" ' + ((divFilter.page || 1) <= 1 ? 'disabled' : '') + '>&lsaquo;</button><button type="button" class="cf2-page-btn" id="div-next" ' + ((divFilter.page || 1) >= divTotalPages ? 'disabled' : '') + '>&rsaquo;</button></div>' +
                '</div>'
              ) : '<div class="empty-state"><h3>Belum ada catatan dividen</h3><p>Klik Catat Dividen untuk menambahkan penerimaan dividen saham pertama.</p></div>') +
            '</div>' +
          '</div>'
        ) : '';

        ctx.el.innerHTML =
          '<div class="page-stack">' +
            '<div class="page-header">' +
              '<div><h1 class="page-title">Portofolio Investasi</h1><p class="page-subtitle">Pantau akumulasi jangka panjang, Moving Average Cost (MAC), dividen saham, dan guardrail risiko.</p></div>' +
              '<div style="display:flex;flex-direction:column;align-items:flex-end">' +
                '<div class="page-actions">' +
                  '<button type="button" class="btn btn-primary" id="dca-add-btn">' + global.Ikon('plus', 16) + '<span>Catat Beli/Jual</span></button>' +
                  '<button type="button" class="btn btn-secondary" id="dca-harga-btn">' + global.Ikon('refresh', 16) + '<span>Update Harga Pasar</span></button>' +
                '</div>' +
                (lastSync ? '<div class="dca2-sync-caption"><span class="dca2-sync-dot"></span><span>Terakhir sinkron: ' + esc(lastSync) + '</span></div>' : '') +
              '</div>' +
            '</div>' +

            '<!-- Tabs Kelas Aset -->' +
            '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between">' +
              '<div class="pill-tabs" style="width:fit-content">' +
                [['Semua', 'Ringkasan Gabungan'], ['Emas', 'Emas'], ['Saham', 'Saham'], ['BTC', 'Bitcoin (BTC)']].map(function (t) {
                  return '<button type="button" class="pill-tab ' + (tabAset === t[0] ? 'active-solid' : '') + '" data-dca-tab="' + t[0] + '">' + t[1] + '</button>';
                }).join('') +
              '</div>' +
              sahamSubNavHtml +
            '</div>' +
            dividenSectionHtml +
            ((tabAset === 'Saham' && sahamSubTab === 'Dividen') ? '' : (
            (tabAset === 'Saham' ? (
              '<div class="card" style="padding:14px 16px"><div class="set3-status-grid">' +
                '<div class="set3-status-box"><div class="card-subtitle">Dividen Saham Bersih (Terpisah dari P/L)</div><div class="tabular-nums text-income" style="font-weight:700;font-size:15px;margin-top:2px">' + esc(global.CFLogic.formatIDR(divAll.totalBersih)) + (divAll.portfolioYieldOnCost !== null ? ' <span class="card-subtitle">(' + divAll.portfolioYieldOnCost.toFixed(2) + '% YoC)</span>' : '') + '</div></div>' +
                '<div class="set3-status-box"><div class="card-subtitle">Total Return Saham (Realized + Unrealized + Dividen)</div><div class="tabular-nums" style="font-weight:700;font-size:15px;margin-top:2px">' + esc(global.CFLogic.formatIDR(totalReturnCombined, { signed: true })) + ' <span class="card-subtitle">(Reinvest: ' + esc(global.CFLogic.formatIDR(divAll.totalDireinvestasikan)) + ')</span></div></div>' +
              '</div></div>'
            ) : '') +

            '<!-- 4 KPI Summary Cards -->' +
            '<div class="kpi-grid-4">' +
              '<div class="cf2-kpi-card">' +
                '<div class="cf2-kpi-top"><span class="kpi-icon-box wallet">' + global.Ikon('wallet', 17) + '</span><span class="kpi-label">Total Modal Aktif</span></div>' +
                '<div class="kpi-value tabular-nums">' + esc(global.CFLogic.formatIDR(dca.totalModalAktif)) + '</div>' +
                '<div class="cf2-kpi-spark"><span class="kpi-caption">Cost basis posisi aktif (MAC)</span>' + global.CFCharts.sparklineArea(sparkDummy, '#10B981', 26) + '</div>' +
              '</div>' +

              '<div class="cf2-kpi-card">' +
                '<div class="cf2-kpi-top"><span class="kpi-icon-box income">' + global.Ikon('trending-up', 17) + '</span><span class="kpi-label">Nilai Pasar Saat Ini</span></div>' +
                '<div class="kpi-value tabular-nums">' + esc(global.CFLogic.formatIDR(dca.totalNilaiPasar)) + '</div>' +
                '<div class="cf2-kpi-spark"><span class="kpi-caption">Valuasi mark-to-market</span>' + global.CFCharts.sparklineArea(sparkDummy, '#059669', 26) + '</div>' +
              '</div>' +

              '<div class="cf2-kpi-card">' +
                '<div class="cf2-kpi-top"><span class="kpi-icon-box ' + (dca.totalUnrealizedPL >= 0 ? 'income' : 'expense') + '">' + global.Ikon('trending-up', 17) + '</span><span class="kpi-label">Unrealized P/L</span></div>' +
                '<div class="kpi-value tabular-nums ' + (dca.totalUnrealizedPL >= 0 ? 'text-income' : 'text-expense') + '">' + esc(global.CFLogic.formatIDR(dca.totalUnrealizedPL, { signed: true })) + '</div>' +
                '<div class="cf2-kpi-spark"><span class="badge ' + (dca.totalUnrealizedPL >= 0 ? 'badge-emerald' : 'badge-critical') + ' tabular-nums">' + esc(global.CFLogic.formatPct(dca.totalUnrealizedPct)) + '</span>' + global.CFCharts.sparklineArea(sparkDummy, dca.totalUnrealizedPL >= 0 ? '#10B981' : '#EF4444', 26) + '</div>' +
              '</div>' +

              '<div class="cf2-kpi-card">' +
                '<div class="cf2-kpi-top"><span class="kpi-icon-box ' + (dca.totalRealizedPL >= 0 ? 'income' : 'expense') + '">' + global.Ikon('check', 17) + '</span><span class="kpi-label">Realized P/L</span></div>' +
                '<div class="kpi-value tabular-nums ' + (dca.totalRealizedPL >= 0 ? 'text-income' : 'text-expense') + '">' + esc(global.CFLogic.formatIDR(dca.totalRealizedPL, { signed: true })) + '</div>' +
                '<div class="cf2-kpi-spark"><span class="kpi-caption">Terealisasi dari aksi Jual</span>' + global.CFCharts.sparklineArea(sparkDummy, '#3B82F6', 26) + '</div>' +
              '</div>' +
            '</div>' +

            '<!-- 3-Column Allocation & Risk Warning Hierarchy -->' +
            '<div class="dca2-mid-grid">' +
              '<div class="card">' +
                '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('dca', 17) + '</span><h2 class="card-title">Alokasi Aset</h2></div></div>' +
                '<div class="donut-split">' +
                  '<div class="donut-svg-box">' + global.CFCharts.donut(dcaSegs, 'Total Aset', global.CFLogic.formatIDR(dca.grandNilaiPasar, { compact: true }), '', 144) + '</div>' +
                  '<div class="donut-legend-list">' +
                    dca.alokasi.map(function (a) {
                      return '<div class="donut-legend-row"><span class="donut-legend-left"><i class="color-dot" style="background:' + esc(a.warna) + '"></i><span>' + esc(a.aset) + '</span></span><div style="text-align:right"><b class="tabular-nums">' + esc(global.CFLogic.formatPct(a.aktualPct)) + '</b><div class="card-subtitle tabular-nums">' + esc(global.CFLogic.formatIDR(a.nilai, { compact: true })) + '</div></div></div>';
                    }).join('') +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<div class="card">' +
                '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('shield', 17) + '</span><h2 class="card-title">Guardrail Alokasi Bulanan</h2></div><a href="#/pengaturan" class="btn btn-sm btn-secondary">Atur &rarr;</a></div>' +
                '<div class="dca2-vbars">' +
                  dca.alokasi.map(function (a) {
                    var h = Math.max(12, Math.min(72, a.aktualPct));
                    return '<div class="dca2-vbar-col">' +
                      '<div class="dca2-vbar-pct tabular-nums">' + Math.round(a.aktualPct) + '%</div>' +
                      '<div class="dca2-vbar-sub tabular-nums">Target ' + a.targetPct + '%</div>' +
                      '<div class="dca2-vbar-fill" style="height:' + h.toFixed(0) + 'px;background:' + esc(a.warna) + ';opacity:0.85"></div>' +
                      '<div class="dca2-vbar-lbl">' + esc(a.aset) + '</div>' +
                    '</div>';
                  }).join('') +
                '</div>' +
                '<div class="alert-banner ' + (dca.guardrail.aman ? 'alert-emerald' : 'alert-warning') + '" style="margin-top:8px"><span class="alert-icon">' + global.Ikon(dca.guardrail.aman ? 'check' : 'alert', 15) + '</span><p class="alert-text">' + (dca.guardrail.aman ? 'Dalam batas target alokasi' : dca.guardrail.pelanggaran.length + ' aset melewati batas kesepakatan') + '</p></div>' +
              '</div>' +

              '<div class="card dca2-mid-target">' +
                '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('trending-up', 17) + '</span><h2 class="card-title">Target vs Aktual</h2></div></div>' +
                '<div class="page-stack" style="gap:12px">' +
                  dca.alokasi.map(function (a) {
                    return '<div class="dca2-tva-row">' +
                      '<span style="display:flex;align-items:center;gap:6px;font-weight:600"><i class="color-dot" style="background:' + esc(a.warna) + '"></i>' + esc(a.aset) + '</span>' +
                      global.CFCharts.barGuardrail(a) +
                      '<b class="tabular-nums">' + Math.round(a.aktualPct) + '%</b>' +
                      '<span class="card-subtitle tabular-nums">Target ' + a.targetPct + '%</span>' +
                    '</div>';
                  }).join('') +
                '</div>' +
                '<div class="alert-banner ' + (dca.guardrail.aman ? 'alert-emerald' : 'alert-critical') + '" style="margin-top:14px">' +
                  '<span class="alert-icon">' + global.Ikon(dca.guardrail.aman ? 'check' : 'alert', 16) + '</span>' +
                  '<p class="alert-text">' + esc(dca.guardrail.rekomendasiTeks) + '</p>' +
                  (!dca.guardrail.aman ? '<a href="#/pengaturan" class="btn btn-sm btn-secondary" style="margin-left:auto">Sesuaikan</a>' : '') +
                '</div>' +
              '</div>' +
            '</div>' +

            '<!-- Riwayat Transaksi Investasi -->' +
            (function () {
              var btcFixList = dca.riwayat.filter(function (tx) {
                return tx.Aset === 'BTC' && Number(tx.JumlahUnit) > 0 && Number(tx.HargaSatuan) > 0 && Number(tx.HargaSatuan) < 20000000 && Number(tx.TotalNominal) < 50000;
              });
              return '<div class="card card-flush">' +
                '<div class="table-section-head"><div><h2 class="card-title">Riwayat Transaksi Investasi</h2><span class="card-subtitle">' + dca.riwayat.length + ' transaksi</span></div>' +
                (btcFixList.length ? '<button type="button" class="btn btn-secondary btn-sm" id="dca-fix-btc-btn">Perbaiki ' + btcFixList.length + ' Data BTC Lama</button>' : '') +
                '</div>';
            })() +
              (dca.riwayat.length ? (
                '<div class="desktop-table-wrap"><table class="data-table"><thead><tr><th>No</th><th>Tanggal</th><th>Aksi</th><th>Aset / Ticker</th><th class="num-right">Unit</th><th class="num-right">Harga Satuan</th><th class="num-right">Total Nominal</th><th>Pelaku</th><th class="num-right">Aksi</th></tr></thead><tbody>' +
                  dca.riwayat.map(function (tx, idx) {
                    return '<tr>' +
                      '<td class="tabular-nums">' + (idx + 1) + '</td>' +
                      '<td class="tabular-nums" style="white-space:nowrap">' + esc(formatTglDMY(tx.Tanggal)) + '</td>' +
                      '<td><span class="badge ' + (tx.Aksi === 'Beli' ? 'badge-beli' : 'badge-jual') + '">' + esc(tx.Aksi) + '</span></td>' +
                      '<td><b>' + esc(tx.Ticker) + '</b> <span class="card-subtitle">(' + esc(tx.Aset) + ')</span></td>' +
                      '<td class="num-right tabular-nums">' + esc(global.CFLogic.formatUnit(tx.Aset, tx.JumlahUnit)) + '</td>' +
                      '<td class="num-right tabular-nums">' + esc(global.CFLogic.formatIDR(tx.HargaSatuan)) + '</td>' +
                      '<td class="num-right tabular-nums" style="font-weight:700">' + esc(global.CFLogic.formatIDR(tx.TotalNominal)) + '</td>' +
                      '<td>' + badgePelaku(tx.Pelaku) + '</td>' +
                      '<td class="num-right" style="white-space:nowrap"><button type="button" class="icon-btn-sm" data-dca-edit="' + esc(tx.ID) + '" title="Edit">' + global.Ikon('edit', 15) + '</button><button type="button" class="icon-btn-sm text-critical" data-dca-del="' + esc(tx.ID) + '" title="Hapus">' + global.Ikon('trash', 15) + '</button></td>' +
                    '</tr>';
                  }).join('') +
                '</tbody></table></div>' +
                '<div class="mobile-card-list">' +
                  dca.riwayat.map(function (tx, idx) {
                    return '<div class="mobile-item-card">' +
                      '<div class="mobile-item-top"><div><div class="mobile-item-title">#' + (idx + 1) + ' &bull; ' + esc(tx.Aksi) + ' ' + esc(tx.Ticker) + '</div><div class="mobile-item-sub">' + esc(formatTglDMY(tx.Tanggal)) + ' &bull; ' + esc(global.CFLogic.formatUnit(tx.Aset, tx.JumlahUnit)) + '</div></div>' +
                      '<div class="mobile-item-amount tabular-nums">' + esc(global.CFLogic.formatIDR(tx.TotalNominal)) + '</div></div>' +
                      '<div class="mobile-item-bottom"><div class="mobile-item-badges"><span class="badge ' + (tx.Aksi === 'Beli' ? 'badge-beli' : 'badge-jual') + '">' + esc(tx.Aksi) + '</span>' + badgePelaku(tx.Pelaku) + '</div>' +
                      '<div style="display:flex;gap:4px"><button type="button" class="icon-btn-sm" data-dca-edit="' + esc(tx.ID) + '">' + global.Ikon('edit', 15) + '</button><button type="button" class="icon-btn-sm text-critical" data-dca-del="' + esc(tx.ID) + '">' + global.Ikon('trash', 15) + '</button></div></div>' +
                    '</div>';
                  }).join('') +
                '</div>'
              ) : '<div class="empty-state"><p>Belum ada riwayat transaksi investasi.</p></div>') +
            '</div>' +
          '</div>')) +
          '</div>';

        ctx.nanti(function (root) {
          $('#dca-add-btn', root).onclick = function () { bukaModalDCA(bundle, tabAset === 'Semua' ? 'Saham' : tabAset); };
          $('#dca-harga-btn', root).onclick = function () { bukaModalUpdateHarga(bundle); };
          $$('[data-dca-tab]', root).forEach(function (b) {
            b.onclick = function () { global.Router.HST.dcaTab = b.getAttribute('data-dca-tab'); global.Router.segarkanDiam(); };
          });
          if ($('#dca-fix-btc-btn', root)) {
            $('#dca-fix-btc-btn', root).onclick = function () {
              var fixList = dca.riwayat.filter(function (tx) {
                return tx.Aset === 'BTC' && Number(tx.JumlahUnit) > 0 && Number(tx.HargaSatuan) > 0 && Number(tx.HargaSatuan) < 20000000 && Number(tx.TotalNominal) < 50000;
              });
              if (!fixList.length) return;
              if (!confirm('Ditemukan ' + fixList.length + ' transaksi BTC lama di mana Total Rupiah sempat tercatat sebagai Harga Satuan. Konversi otomatis sekarang agar Harga per 1 BTC & Total Nominal akurat?')) return;
              var btn = $('#dca-fix-btc-btn', root);
              btn.disabled = true; btn.textContent = 'Memperbaiki (0/' + fixList.length + ')...';
              var chain = Promise.resolve();
              fixList.forEach(function (tx, i) {
                chain = chain.then(function () {
                  btn.textContent = 'Memperbaiki (' + (i + 1) + '/' + fixList.length + ')...';
                  var newHarga = Math.round(Number(tx.HargaSatuan) / Number(tx.JumlahUnit));
                  return global.T('dca.simpan', {
                    id: tx.ID,
                    tanggal: tx.Tanggal,
                    aset: tx.Aset,
                    ticker: tx.Ticker,
                    aksi: tx.Aksi,
                    jumlahUnit: tx.JumlahUnit,
                    hargaSatuan: newHarga,
                    biayaAdmin: tx.BiayaAdmin || 0,
                    pelaku: tx.Pelaku,
                    catatan: tx.Catatan || ''
                  });
                });
              });
              chain.then(function () {
                return global.Q('bundle.utama', { _fresh: true }, { paksa: true });
              }).then(function () {
                toast(fixList.length + ' transaksi BTC lama berhasil dikonversi!', 'success');
                global.Router.muatUlang();
              }).catch(function (err) {
                btn.disabled = false; btn.textContent = 'Perbaiki ' + fixList.length + ' Data BTC Lama';
                toast(err.message, 'error');
              });
            };
          }
          $$('[data-saham-sub]', root).forEach(function (b) {
            b.onclick = function () { global.Router.HST.sahamSubTab = b.getAttribute('data-saham-sub'); global.Router.segarkanDiam(); };
          });
          if ($('#div-add-btn', root)) $('#div-add-btn', root).onclick = function () { bukaModalDividen(bundle); };
          if ($('#div-reinvest-btn', root)) $('#div-reinvest-btn', root).onclick = function () { bukaModalReinvestDividen(bundle); };
          if ($('#div-q', root)) $('#div-q', root).oninput = function (e) { divFilter.q = e.target.value; divFilter.page = 1; global.Router.segarkanDiam(); };
          if ($('#div-f-tahun', root)) $('#div-f-tahun', root).onchange = function (e) { divFilter.tahun = e.target.value; divFilter.page = 1; global.Router.segarkanDiam(); };
          if ($('#div-f-ticker', root)) $('#div-f-ticker', root).onchange = function (e) { divFilter.ticker = e.target.value; divFilter.page = 1; global.Router.segarkanDiam(); };
          if ($('#div-f-status', root)) $('#div-f-status', root).onchange = function (e) { divFilter.status = e.target.value; divFilter.page = 1; global.Router.segarkanDiam(); };
          if ($('#div-prev', root)) $('#div-prev', root).onclick = function () { if ((divFilter.page || 1) > 1) { divFilter.page--; global.Router.segarkanDiam(); } };
          if ($('#div-next', root)) $('#div-next', root).onclick = function () { if ((divFilter.page || 1) < divTotalPages) { divFilter.page++; global.Router.segarkanDiam(); } };
          $$('[data-div-reinv]', root).forEach(function (b) {
            b.onclick = function () { bukaModalReinvestDividen(bundle, b.getAttribute('data-div-reinv')); };
          });
          $$('[data-div-det]', root).forEach(function (b) {
            b.onclick = function () {
              var d = (bundle.dividenSaham || []).find(function (x) { return x.ID === b.getAttribute('data-div-det'); });
              if (d) bukaModalDetailDividen(d);
            };
          });
          $$('[data-div-edit]', root).forEach(function (b) {
            b.onclick = function () {
              var d = (bundle.dividenSaham || []).find(function (x) { return x.ID === b.getAttribute('data-div-edit'); });
              if (d) bukaModalDividen(bundle, d);
            };
          });
          $$('[data-div-del]', root).forEach(function (b) {
            b.onclick = function () {
              var id = b.getAttribute('data-div-del');
              var d = (bundle.dividenSaham || []).find(function (x) { return x.ID === id; });
              var hasLinks = d && d.LinkedDCAIDs && d.LinkedDCAIDs.length > 0;
              var msg = hasLinks
                ? 'Dividen ' + id + ' memiliki ' + d.LinkedDCAIDs.length + ' transaksi reinvestasi DCA terkait. Hapus dividen beserta seluruh reinvestasi dan mutasi kas terkait?'
                : 'Hapus catatan dividen ' + id + '? Mutasi pemasukan Arus Kas terkait juga akan dihapus.';
              if (!confirm(msg)) return;
              global.T('dividen.hapus', { id: id, hapusTerkait: hasLinks }, { sesudah: [['bundle.utama', {}]] }).then(function () {
                toast('Dividen berhasil dihapus.', 'success');
                global.Router.muatUlang();
              }).catch(function (err) { toast(err.message, 'error'); });
            };
          });
          $$('[data-dca-edit]', root).forEach(function (b) {
            b.onclick = function () {
              var id = b.getAttribute('data-dca-edit');
              var tx = dca.riwayat.find(function (x) { return x.ID === id; });
              if (tx) bukaModalDCA(bundle, tx.Aset, tx);
            };
          });
          $$('[data-dca-del]', root).forEach(function (b) {
            b.onclick = function () {
              var id = b.getAttribute('data-dca-del');
              if (!confirm('Hapus transaksi DCA ' + id + '?')) return;
              global.T('dca.hapus', { id: id }, { sesudah: [['bundle.utama', {}]] }).then(function () {
                toast('Transaksi DCA dihapus.', 'success');
                global.Router.muatUlang();
              }).catch(function (err) { toast(err.message, 'error'); });
            };
          });
        });
      });
    }
  });

  // ============================================================================
  // HALAMAN 6: PENGATURAN, MIGRASI & LAPORAN BULANAN PDF A4
  // ============================================================================
  function susunLaporanA4Html(bundle, ym) {
    var sum = global.CFLogic.hitungRingkasanGlobal(bundle, ym);
    var peng = bundle.pengaturan || {};
    return '<div class="a4-doc">' +
      '<div class="a4-header"><div><div class="a4-kicker">LAPORAN KEUANGAN BULANAN</div><div class="a4-title">Couple Finance — ' + esc(global.CFLogic.labelBulan(sum.ymAktif, false)) + '</div><div class="a4-meta">Pemilik Bersama: ' + esc(peng.NamaSuami || 'Andi') + ' &amp; ' + esc(peng.NamaIstri || 'Sari') + '</div></div>' +
      '<div class="a4-meta">Status: <b>' + esc(sum.statusSehat) + '</b></div></div>' +
      '<div class="a4-section"><div class="a4-section-title">1. Ringkasan Arus Kas (Transfer &amp; Reimburse Dikecualikan)</div>' +
        '<div class="a4-kpi-grid">' +
          '<div class="a4-kpi-box"><div class="a4-kpi-label">Pemasukan</div><div class="a4-kpi-val text-income tabular-nums">' + esc(global.CFLogic.formatIDR(sum.cf.pemasukan)) + '</div></div>' +
          '<div class="a4-kpi-box"><div class="a4-kpi-label">Pengeluaran</div><div class="a4-kpi-val text-expense tabular-nums">' + esc(global.CFLogic.formatIDR(sum.cf.pengeluaran)) + '</div><div class="a4-kpi-sub">Wajib ' + esc(global.CFLogic.formatIDR(sum.cf.pengeluaranWajib, { compact: true })) + '</div></div>' +
          '<div class="a4-kpi-box"><div class="a4-kpi-label">Net Cashflow</div><div class="a4-kpi-val tabular-nums">' + esc(global.CFLogic.formatIDR(sum.cf.netCashflow, { signed: true })) + '</div></div>' +
          '<div class="a4-kpi-box"><div class="a4-kpi-label">Savings Rate %</div><div class="a4-kpi-val text-primary-brand tabular-nums">' + esc(global.CFLogic.formatPct(sum.cf.savingsRate)) + '</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="a4-section"><div class="a4-section-title">2. Status Dana Darurat &amp; 3. Portofolio DCA (MAC)</div>' +
        '<div class="a4-two-col">' +
          '<div class="a4-kpi-box"><div class="a4-kpi-label">Dana Darurat Terkumpul</div><div class="a4-kpi-val tabular-nums">' + esc(global.CFLogic.formatIDR(sum.dd.saldoTerkumpul)) + ' (' + Math.round(sum.dd.pctTercapai) + '%)</div><div class="a4-kpi-sub">Target ' + sum.dd.kelipatan + 'x (' + esc(sum.dd.basis) + '): ' + esc(global.CFLogic.formatIDR(sum.dd.targetDarurat)) + '</div></div>' +
          '<div class="a4-kpi-box"><div class="a4-kpi-label">Total Portofolio DCA</div><div class="a4-kpi-val tabular-nums">' + esc(global.CFLogic.formatIDR(sum.dca.grandNilaiPasar)) + '</div><div class="a4-kpi-sub">Unrealized P/L: ' + esc(global.CFLogic.formatIDR(sum.dca.totalUnrealizedPL, { signed: true })) + ' | Realized: ' + esc(global.CFLogic.formatIDR(sum.dca.totalRealizedPL, { signed: true })) + '</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="a4-section"><div class="a4-section-title">4. Rincian Holdings DCA &amp; Guardrail</div>' +
        '<table class="a4-table"><thead><tr><th>Ticker</th><th>Aset</th><th class="num-right">Unit Aktif</th><th class="num-right">MAC</th><th class="num-right">Nilai Pasar</th><th class="num-right">Unrealized P/L</th></tr></thead><tbody>' +
          sum.dca.holdingsAll.map(function (h) {
            return '<tr><td><b>' + esc(h.ticker) + '</b></td><td>' + esc(h.aset) + '</td><td class="num-right tabular-nums">' + esc(global.CFLogic.formatUnit(h.aset, h.unitAktif)) + '</td><td class="num-right tabular-nums">' + esc(global.CFLogic.formatIDR(h.mac)) + '</td><td class="num-right tabular-nums">' + esc(global.CFLogic.formatIDR(h.nilaiPasar)) + '</td><td class="num-right tabular-nums">' + esc(global.CFLogic.formatIDR(h.unrealizedPL, { signed: true })) + '</td></tr>';
          }).join('') +
        '</tbody></table>' +
      '</div>' +
      '<div class="a4-footer"><span>Dicetak otomatis oleh Couple Finance v1.1.0</span><span>Guardrail: ' + esc(sum.dca.guardrail.rekomendasiTeks) + '</span></div>' +
    '</div>';
  }

  function cetakLaporanBulananA4(bundle, ym) {
    var root = $('#print-report-root');
    if (!root) return;
    root.innerHTML = susunLaporanA4Html(bundle, ym);
    setTimeout(function () { global.print(); }, 100);
  }

  function bukaModalLaporanA4(bundle, initialYm) {
    var periodes = global.CFLogic.daftarPeriode(bundle.arusKas);
    var curYm = initialYm || (periodes[0] && periodes[0].ym) || '';
    var curZoom = 100;

    var html =
      '<div class="page-stack" style="gap:12px">' +
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px">' +
          '<div style="display:flex;align-items:center;gap:8px">' +
            '<label class="form-label" for="rep-modal-ym" style="margin:0">Periode:</label>' +
            '<select id="rep-modal-ym" class="form-select" style="width:auto">' +
              periodes.map(function (p) { return '<option value="' + esc(p.ym) + '" ' + (curYm === p.ym ? 'selected' : '') + '>' + esc(p.label) + '</option>'; }).join('') +
            '</select>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:6px">' +
            '<span class="card-subtitle">Zoom:</span>' +
            [75, 100, 125].map(function (z) {
              return '<button type="button" class="pill-tab ' + (z === 100 ? 'active' : '') + '" data-rep-zoom="' + z + '">' + z + '%</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="set3-a4-stage"><div id="rep-modal-canvas" class="set3-a4-zoom"></div></div>' +
      '</div>';

    var footer =
      '<button type="button" class="btn btn-secondary" id="rep-modal-tutup">Tutup</button>' +
      '<button type="button" class="btn btn-secondary" id="rep-modal-print">' + global.Ikon('printer', 15) + '<span>Cetak</span></button>' +
      '<button type="button" class="btn btn-primary" id="rep-modal-pdf">' + global.Ikon('download', 15) + '<span>Download PDF</span></button>';

    bukaModal('Preview Laporan Bulanan (A4)', html, footer, true);

    function renderPreview() {
      var canvas = $('#rep-modal-canvas');
      if (!canvas) return;
      var sum = global.CFLogic.hitungRingkasanGlobal(bundle, curYm);
      var hasData = sum.cf.pemasukan > 0 || sum.cf.pengeluaran > 0 || sum.dd.saldoTerkumpul > 0 || sum.dca.grandNilaiPasar > 0;
      if (!hasData) {
        canvas.innerHTML = '<div class="empty-state" style="background:var(--bg-surface);border-radius:12px"><h3>Belum Ada Data Keuangan</h3><p>Tidak ada transaksi arus kas, dana darurat, atau investasi pada periode ini untuk dicetak.</p></div>';
      } else {
        canvas.innerHTML = susunLaporanA4Html(bundle, curYm);
      }
      canvas.style.transform = 'scale(' + (curZoom / 100) + ')';
    }
    renderPreview();

    $('#rep-modal-ym').onchange = function (e) {
      curYm = e.target.value;
      global.Router.HST.repYm = curYm;
      renderPreview();
    };
    $$('[data-rep-zoom]').forEach(function (b) {
      b.onclick = function () {
        curZoom = Number(b.getAttribute('data-rep-zoom')) || 100;
        $$('[data-rep-zoom]').forEach(function (x) { x.classList.toggle('active', x === b); });
        renderPreview();
      };
    });
    $('#rep-modal-tutup').onclick = tutupModal;
    $('#rep-modal-print').onclick = function () { cetakLaporanBulananA4(bundle, curYm); };
    $('#rep-modal-pdf').onclick = function () { cetakLaporanBulananA4(bundle, curYm); };
  }

  global.Router.daftar('pengaturan', {
    judul: 'Pengaturan',
    muat: function () { return [['bundle.utama', {}]]; },
    render: function (ctx) {
      return global.Q('bundle.utama', {}).then(function (bundle) {
        if (ctx.basi() || !bundle) return;
        var peng = bundle.pengaturan || {};
        var periodes = global.CFLogic.daftarPeriode(bundle.arusKas);
        var ymRep = global.Router.HST.repYm || (periodes[0] && periodes[0].ym) || '';
        var sum = global.CFLogic.hitungRingkasanGlobal(bundle, ymRep);
        var activeTab = global.Router.HST.setTab || 'profil';

        var katMasuk = Array.isArray(peng.DaftarKategoriPemasukan) ? peng.DaftarKategoriPemasukan.slice() : [];
        var katKeluar = Array.isArray(peng.DaftarKategoriPengeluaran) ? peng.DaftarKategoriPengeluaran.slice() : [];
        var sumberList = Array.isArray(peng.DaftarSumberDana) ? peng.DaftarSumberDana.slice() : [];
        var instDarurat = Array.isArray(peng.DaftarInstrumenDarurat) ? peng.DaftarInstrumenDarurat.slice() : ['RDPU / Reksa Dana', 'Kantong Darurat Bank', 'Deposito', 'Tabungan Bersama', 'Tunai (Cash)', 'Lainnya'];
        var rekapAktif = String(peng.AktifkanRekapBulanan).toUpperCase() === 'TRUE';
        var namaSuami = peng.NamaSuami || 'Andi';
        var namaIstri = peng.NamaIstri || 'Sari';
        var draftLogo = peng.LogoAplikasiData !== undefined ? String(peng.LogoAplikasiData || '') : appBranding.logo;
        var draftAvSuami = peng.AvatarSuamiData !== undefined ? String(peng.AvatarSuamiData || '') : authAvatars.Suami;
        var draftAvIstri = peng.AvatarIstriData !== undefined ? String(peng.AvatarIstriData || '') : authAvatars.Istri;

        var saldoAwalMap = (peng.SaldoAwalDompet && typeof peng.SaldoAwalDompet === 'object') ? Object.assign({}, peng.SaldoAwalDompet) : {};
        if (typeof peng.SaldoAwalDompet === 'string') {
          try { saldoAwalMap = JSON.parse(peng.SaldoAwalDompet || '{}') || {}; } catch (_) { saldoAwalMap = {}; }
        }

        // Hitung jumlah transaksi per kategori & per dompet dari bundle.arusKas
        var katCounts = {};
        var walletCounts = {};
        (bundle.arusKas || []).forEach(function (tx) {
          if (tx.Kategori) katCounts[tx.Kategori] = (katCounts[tx.Kategori] || 0) + 1;
          if (tx.SumberDana) walletCounts[tx.SumberDana] = (walletCounts[tx.SumberDana] || 0) + 1;
          if (tx.DompetTujuan) walletCounts[tx.DompetTujuan] = (walletCounts[tx.DompetTujuan] || 0) + 1;
        });
        var walletBalMap = {};
        ((sum.dompet && sum.dompet.perDompet) || []).forEach(function (w) { walletBalMap[w.dompet] = w.saldoAkhir; });

        var lastSync = '';
        (bundle.hargaPasar || []).forEach(function (h) {
          if (h.LastPriceSync && (!lastSync || String(h.LastPriceSync) > lastSync)) lastSync = String(h.LastPriceSync);
        });

        var navItems = [
          { id: 'profil', label: 'Profil & Branding', ico: 'users' },
          { id: 'notif', label: 'Notifikasi & Laporan', ico: 'info' },
          { id: 'dca', label: 'Target Investasi', ico: 'trending-up' },
          { id: 'kategori', label: 'Kategori & Dompet', ico: 'wallet' },
          { id: 'keamanan', label: 'Keamanan PIN', ico: 'lock' },
          { id: 'data', label: 'Data & Integrasi', ico: 'database' }
        ];

        var sectionHtml = '';
        if (activeTab === 'profil') {
          var sesiAktifPg = global.Sesi.aktif();
          var profAktifPg = (sesiAktifPg && sesiAktifPg.me && sesiAktifPg.me.profil) || 'Suami';
          sectionHtml =
            '<div class="page-stack">' +
              '<div class="card">' +
                '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('logo', 18) + '</span><div><h2 class="card-title">Branding Website &amp; Logo Aplikasi</h2><p class="card-subtitle">Unggah file gambar logo langsung (tanpa URL eksternal).</p></div></div></div>' +
                '<div class="form-grid-2" style="margin-bottom:14px">' +
                  '<div class="form-group"><label class="form-label" for="pg-app-name">Nama Aplikasi / Website</label><input id="pg-app-name" class="form-input" value="' + esc(peng.NamaAplikasi || appBranding.nama || 'Couple Finance') + '" /></div>' +
                  '<div class="form-group"><label class="form-label" for="pg-app-tag">Tagline Aplikasi</label><input id="pg-app-tag" class="form-input" value="' + esc(peng.TaglineAplikasi || appBranding.tagline || 'Keuangan Transparan, Tumbuh Bersama') + '" /></div>' +
                '</div>' +
                '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:14px;padding:12px;border-radius:12px;background:var(--bg-surface-low);border:1px solid var(--border-subtle)">' +
                  '<div id="pg-logo-preview" style="width:52px;height:52px;border-radius:14px;background:var(--primary-emerald);color:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0">' +
                    (draftLogo ? '<img src="' + esc(draftLogo) + '" alt="Logo" style="width:100%;height:100%;object-fit:cover" />' : global.Ikon('logo', 26)) +
                  '</div>' +
                  '<div style="flex:1;min-width:180px">' +
                    '<div style="font-weight:600;font-size:13.5px">Logo Aplikasi</div>' +
                    '<div class="card-subtitle">Unggah PNG/JPG/WebP dari perangkat (otomatis dikompres 128px).</div>' +
                  '</div>' +
                  '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
                    '<label class="btn btn-secondary btn-sm" for="pg-logo-file" style="cursor:pointer">Unggah Logo<input id="pg-logo-file" type="file" accept="image/*" class="sr-only" /></label>' +
                    '<button type="button" class="btn btn-secondary btn-sm" id="pg-logo-reset">Reset Default</button>' +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<div class="card">' +
                '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('users', 18) + '</span><div><h2 class="card-title">Profil Suami &amp; Istri</h2><p class="card-subtitle">Ganti nama, unggah foto profil, atau ubah sesi aktif.</p></div></div>' +
                  '<div style="display:flex;gap:6px"><button type="button" class="btn btn-sm ' + (profAktifPg === 'Suami' ? 'btn-primary' : 'btn-secondary') + '" data-pg-switch="Suami">Aktif: ' + esc(namaSuami) + '</button><button type="button" class="btn btn-sm ' + (profAktifPg === 'Istri' ? 'btn-primary' : 'btn-secondary') + '" data-pg-switch="Istri">Aktif: ' + esc(namaIstri) + '</button></div>' +
                '</div>' +
                '<div class="set2-partner-cards" style="margin-bottom:16px">' +
                  '<div class="set2-partner-box">' +
                    '<div class="dash2-partner-avatar suami" id="pg-av-suami-prev" style="overflow:hidden">' + (draftAvSuami ? '<img src="' + esc(draftAvSuami) + '" alt="Suami" style="width:100%;height:100%;object-fit:cover" />' : esc(namaSuami.charAt(0).toUpperCase())) + '</div>' +
                    '<div style="min-width:0;flex:1"><div class="form-group"><label class="form-label" for="pg-suami">Nama Suami</label><input id="pg-suami" class="form-input" value="' + esc(namaSuami) + '" /></div>' +
                      '<div style="display:flex;gap:6px;margin-top:6px"><label class="btn btn-secondary btn-sm" for="pg-av-suami-file" style="cursor:pointer">Unggah Foto<input id="pg-av-suami-file" type="file" accept="image/*" class="sr-only" /></label><button type="button" class="btn btn-secondary btn-sm" id="pg-av-suami-reset">Hapus</button></div>' +
                    '</div>' +
                  '</div>' +
                  '<div class="set2-partner-box">' +
                    '<div class="dash2-partner-avatar istri" id="pg-av-istri-prev" style="overflow:hidden">' + (draftAvIstri ? '<img src="' + esc(draftAvIstri) + '" alt="Istri" style="width:100%;height:100%;object-fit:cover" />' : esc(namaIstri.charAt(0).toUpperCase())) + '</div>' +
                    '<div style="min-width:0;flex:1"><div class="form-group"><label class="form-label" for="pg-istri">Nama Istri</label><input id="pg-istri" class="form-input" value="' + esc(namaIstri) + '" /></div>' +
                      '<div style="display:flex;gap:6px;margin-top:6px"><label class="btn btn-secondary btn-sm" for="pg-av-istri-file" style="cursor:pointer">Unggah Foto<input id="pg-av-istri-file" type="file" accept="image/*" class="sr-only" /></label><button type="button" class="btn btn-secondary btn-sm" id="pg-av-istri-reset">Hapus</button></div>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                '<div style="display:flex;justify-content:flex-end"><button type="button" class="btn btn-primary" id="pg-save-profil">Simpan Profil &amp; Branding</button></div>' +
              '</div>' +
            '</div>';
        } else if (activeTab === 'notif') {
          sectionHtml =
            '<div class="page-stack">' +
              '<div class="card">' +
                '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('info', 18) + '</span><div><h2 class="card-title">Notifikasi &amp; Pengiriman Laporan</h2><p class="card-subtitle">Konfigurasi email keluarga dan jadwal rekap bulanan otomatis.</p></div></div></div>' +
                '<div class="set2-notif-grid">' +
                  '<div class="form-group"><label class="form-label" for="pg-email">Email Penerima Keluarga</label><input id="pg-email" type="email" class="form-input" value="' + esc(peng.EmailNotifikasi || '') + '" placeholder="pasangan@email.com" /></div>' +
                  '<div class="set2-notif-item">' +
                    '<div><div style="font-weight:600;font-size:13.5px">Laporan Bulanan Otomatis</div><div class="card-subtitle">Jadwal: Setiap tanggal 1 pukul 08:00 WIB</div></div>' +
                    '<button type="button" id="pg-rekap-toggle" class="toggle-switch ' + (rekapAktif ? 'active' : '') + '" aria-pressed="' + (rekapAktif ? 'true' : 'false') + '"><span class="toggle-knob"></span></button>' +
                  '</div>' +
                '</div>' +
                '<div class="set3-status-grid" style="margin-top:12px">' +
                  '<div class="set3-status-box"><div class="card-subtitle">Status Antrean Email</div><div style="font-weight:600;font-size:13px;margin-top:2px">' + (peng.EmailNotifikasi ? 'Siap mengirim ke ' + esc(peng.EmailNotifikasi) : 'Email penerima belum diatur') + '</div></div>' +
                  '<div class="set3-status-box"><div class="card-subtitle">Riwayat Pengiriman Terakhir</div><div style="font-weight:600;font-size:13px;margin-top:2px">Dikelola di tab AntrianNotif GAS</div></div>' +
                '</div>' +
                '<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;margin-top:16px">' +
                  '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
                    '<button type="button" class="btn btn-secondary btn-sm" id="pg-kirim-rekap-now">Kirim Rekap Manual</button>' +
                    '<button type="button" class="btn btn-secondary btn-sm" id="pg-open-a4-preview">' + global.Ikon('printer', 15) + '<span>Preview Laporan PDF A4</span></button>' +
                  '</div>' +
                  '<button type="button" class="btn btn-primary btn-sm" id="pg-save-notif">Simpan Notifikasi</button>' +
                '</div>' +
              '</div>' +
            '</div>';
        } else if (activeTab === 'dca') {
          var eVal = Number(peng.TargetAlokasiEmasPct || 30);
          var sVal = Number(peng.TargetAlokasiSahamPct || 50);
          var bVal = Number(peng.TargetAlokasiBtcPct || 20);
          var maxBtc = Number(peng.BatasMaksBtcPct || 25);
          sectionHtml =
            '<div class="card">' +
              '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('trending-up', 18) + '</span><div><h2 class="card-title">Target Alokasi Investasi DCA</h2><p class="card-subtitle">Total Emas + Saham + Bitcoin harus tepat 100%.</p></div></div><span id="pg-dca-sum-badge" class="badge ' + ((eVal + sVal + bVal === 100) ? 'badge-emerald' : 'badge-critical') + ' tabular-nums">Total: ' + (eVal + sVal + bVal) + '%</span></div>' +
              '<div class="set2-dca-split">' +
                '<div class="page-stack" style="gap:12px">' +
                  '<div class="set2-slider-row"><span style="font-weight:600;font-size:13px"><i class="color-dot" style="background:#F59E0B;margin-right:6px"></i>Emas</span><input id="sl-emas" type="range" min="0" max="100" class="range-slider" value="' + eVal + '" /><input id="num-emas" type="number" min="0" max="100" class="form-input tabular-nums" style="padding:6px 8px;text-align:center;font-weight:700" value="' + eVal + '" /></div>' +
                  '<div class="set2-slider-row"><span style="font-weight:600;font-size:13px"><i class="color-dot" style="background:#3B82F6;margin-right:6px"></i>Saham</span><input id="sl-saham" type="range" min="0" max="100" class="range-slider" value="' + sVal + '" /><input id="num-saham" type="number" min="0" max="100" class="form-input tabular-nums" style="padding:6px 8px;text-align:center;font-weight:700" value="' + sVal + '" /></div>' +
                  '<div class="set2-slider-row"><span style="font-weight:600;font-size:13px"><i class="color-dot" style="background:#F97316;margin-right:6px"></i>Bitcoin</span><input id="sl-btc" type="range" min="0" max="100" class="range-slider" value="' + bVal + '" /><input id="num-btc" type="number" min="0" max="100" class="form-input tabular-nums" style="padding:6px 8px;text-align:center;font-weight:700" value="' + bVal + '" /></div>' +
                '</div>' +
                '<div class="set2-max-btc-box">' +
                  global.Ikon('shield', 22) +
                  '<div style="font-size:12px;font-weight:700">Batas Maksimal BTC</div>' +
                  '<input id="pg-max-btc" type="number" min="1" max="100" class="form-input tabular-nums" style="width:82px;text-align:center;font-weight:800;font-size:18px" value="' + maxBtc + '" />' +
                  '<div class="card-subtitle">% dari total portofolio</div>' +
                '</div>' +
              '</div>' +
              '<div id="pg-dca-guardrail-warn" class="alert-banner alert-warning ' + (bVal > maxBtc || !sum.dca.guardrail.aman ? '' : 'hidden') + '" style="margin-top:14px"><span class="alert-icon">' + global.Ikon('alert', 16) + '</span><p class="alert-text">' + esc(!sum.dca.guardrail.aman ? sum.dca.guardrail.rekomendasiTeks : 'Target Bitcoin melebihi batas maksimal BTC yang disepakati.') + '</p></div>' +
              '<div style="margin-top:14px;text-align:right"><button type="button" class="btn btn-primary" id="pg-save-guardrail">Simpan Guardrail DCA</button></div>' +
            '</div>';
        } else if (activeTab === 'kategori') {
          sectionHtml =
            '<div class="page-stack">' +
              '<div class="card">' +
                '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('wallet', 18) + '</span><div><h2 class="card-title">Manajemen Dompet &amp; Rekening</h2><p class="card-subtitle">Atur saldo awal dan pantau saldo aktual tanpa double-counting.</p></div></div>' +
                  '<div style="display:flex;gap:8px"><button type="button" class="btn btn-secondary btn-sm" id="pg-add-wallet">+ Tambah Dompet</button><button type="button" class="btn btn-primary btn-sm" id="pg-save-kat">Simpan Semua</button></div>' +
                '</div>' +
                '<div class="set3-mgmt-list" id="pg-wallet-list"></div>' +
              '</div>' +

              '<div class="card">' +
                '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('shield', 18) + '</span><div><h2 class="card-title">Instrumen Dana Darurat</h2><p class="card-subtitle">Sertakan opsi Tunai, Rekening Bank, atau Lainnya sesuai kebutuhan.</p></div></div><button type="button" class="btn btn-secondary btn-sm" id="pg-add-inst-dd">+ Tambah Instrumen</button></div>' +
                '<div class="set3-mgmt-list" id="pg-inst-dd-list"></div>' +
              '</div>' +

              '<div class="card">' +
                '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('dashboard', 18) + '</span><div><h2 class="card-title">Kategori Pemasukan</h2><p class="card-subtitle">Kategori yang sudah dipakai transaksi dilindungi dari penghapusan.</p></div></div><button type="button" class="btn btn-secondary btn-sm" id="pg-add-kat-masuk">+ Tambah Kategori</button></div>' +
                '<div class="set3-mgmt-list" id="pg-kat-masuk-list"></div>' +
              '</div>' +

              '<div class="card">' +
                '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('dashboard', 18) + '</span><div><h2 class="card-title">Kategori Pengeluaran</h2><p class="card-subtitle">Kategori yang sudah dipakai transaksi dilindungi dari penghapusan.</p></div></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-secondary btn-sm" id="pg-seed-kat-keluar">Muat Kategori Standar</button><button type="button" class="btn btn-secondary btn-sm" id="pg-add-kat-keluar">+ Tambah Kategori</button></div></div>' +
                '<div class="set3-mgmt-list" id="pg-kat-keluar-list"></div>' +
              '</div>' +
            '</div>';
        } else if (activeTab === 'keamanan') {
          sectionHtml =
            '<div class="card">' +
              '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('lock', 18) + '</span><div><h2 class="card-title">Keamanan PIN Terpisah &amp; Sesi</h2><p class="card-subtitle">Suami &amp; Istri dapat memiliki PIN 6-digit masing-masing yang disimpan aman (HMAC-SHA256).</p></div></div><button type="button" class="btn btn-secondary btn-sm" id="pg-lupa-pin-btn">Lupa PIN?</button></div>' +
              '<div class="form-group" style="margin-bottom:12px"><label class="form-label" for="pin-target-profil">Target PIN yang Diubah</label><select id="pin-target-profil" class="form-select">' +
                '<option value="Suami">PIN Pribadi ' + esc(namaSuami) + ' (Suami)</option>' +
                '<option value="Istri">PIN Pribadi ' + esc(namaIstri) + ' (Istri)</option>' +
                '<option value="Semua">PIN Bersama (Samakan Suami &amp; Istri)</option>' +
              '</select></div>' +
              '<div class="form-grid-3">' +
                '<div class="form-group"><label class="form-label" for="pin-lama">PIN Saat Ini</label><input id="pin-lama" type="password" inputmode="numeric" maxlength="6" class="form-input tabular-nums" placeholder="••••••" /></div>' +
                '<div class="form-group"><label class="form-label" for="pin-baru">PIN Baru (6 digit)</label><input id="pin-baru" type="password" inputmode="numeric" maxlength="6" class="form-input tabular-nums" placeholder="••••••" /></div>' +
                '<div class="form-group"><label class="form-label" for="pin-konf">Konfirmasi PIN Baru</label><input id="pin-konf" type="password" inputmode="numeric" maxlength="6" class="form-input tabular-nums" placeholder="••••••" /></div>' +
              '</div>' +
              '<div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center;margin-top:16px">' +
                '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
                  '<button type="button" class="btn btn-secondary btn-sm" id="pg-logout-btn">' + global.Ikon('logout', 15) + '<span>Keluar</span></button>' +
                  '<button type="button" class="btn btn-danger btn-sm" id="pg-cabut-sesi">' + global.Ikon('lock', 15) + '<span>Logout Semua Perangkat</span></button>' +
                '</div>' +
                '<button type="button" class="btn btn-primary btn-sm" id="pg-ganti-pin">Ubah PIN Keamanan</button>' +
              '</div>' +
            '</div>';
        } else {
          var gasConnected = global.API.isConfigured();
          sectionHtml =
            '<div class="page-stack">' +
              '<div class="card">' +
                '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('database', 18) + '</span><div><h2 class="card-title">Status Koneksi &amp; Backup Data</h2><p class="card-subtitle">Integrasi Google Apps Script, PropertiesService, dan ekspor JSON aman.</p></div></div><button type="button" class="btn btn-primary btn-sm" id="pg-backup-json">' + global.Ikon('download', 15) + '<span>Unduh Backup JSON</span></button></div>' +
                '<div class="set3-status-grid">' +
                  '<div class="set3-status-box"><div class="card-subtitle">Google Sheets &amp; GAS /exec</div><div style="margin-top:4px"><span class="badge ' + (gasConnected ? 'badge-emerald' : 'badge-warning') + '">' + (gasConnected ? 'Terhubung ke Production API' : 'Mode Demo / Belum Terhubung') + '</span></div></div>' +
                  '<div class="set3-status-box"><div class="card-subtitle">PropertiesService &amp; AuditLog</div><div style="font-weight:600;font-size:13px;margin-top:4px">' + ((bundle.auditLog || []).length) + ' jejak audit tercatat</div></div>' +
                  '<div class="set3-status-box"><div class="card-subtitle">Sinkronisasi Harga Terakhir</div><div style="font-weight:600;font-size:13px;margin-top:4px">' + esc(lastSync || 'Belum ada sinkronisasi') + '</div></div>' +
                  '<div class="set3-status-box"><div class="card-subtitle">Total Data Tersimpan</div><div style="font-weight:600;font-size:13px;margin-top:4px">' + (bundle.arusKas || []).length + ' Arus Kas &bull; ' + (bundle.portofolioDCA || []).length + ' DCA</div></div>' +
                '</div>' +
              '</div>' +

              '<div class="card">' +
                '<div class="card-head"><div class="dash2-card-title-row"><span class="dash2-card-ico">' + global.Ikon('refresh', 18) + '</span><div><h2 class="card-title">Migrasi Database Lama (Dry-Run &amp; Delta-Sync)</h2><p class="card-subtitle">Salin data dari Google Sheets versi sebelumnya secara aman dan idempoten.</p></div></div></div>' +
                '<div class="form-group"><label class="form-label" for="mig-url">URL atau ID Google Sheets Lama</label><input id="mig-url" type="text" class="form-input" placeholder="https://docs.google.com/spreadsheets/d/..." /></div>' +
                '<div style="display:flex;gap:8px;margin-top:10px">' +
                  '<button type="button" class="btn btn-secondary btn-sm" id="mig-pindai">Pindai (Dry-Run)</button>' +
                  '<button type="button" class="btn btn-primary btn-sm" id="mig-jalankan">Jalankan Migrasi</button>' +
                '</div>' +
                '<div id="mig-hasil" style="margin-top:10px"></div>' +
              '</div>' +
            '</div>';
        }

        ctx.el.innerHTML =
          '<div class="page-stack">' +
            '<div class="page-header">' +
              '<div><h1 class="page-title">Pengaturan &amp; Laporan</h1><p class="page-subtitle">Workspace pengelolaan akun pasangan, kategori, keamanan PIN, dan pelaporan keuangan.</p></div>' +
              '<div class="page-actions"><button type="button" class="btn btn-secondary" id="pg-top-a4-btn">' + global.Ikon('printer', 16) + '<span>Laporan Bulanan PDF</span></button></div>' +
            '</div>' +

            '<div class="set3-shell">' +
              '<nav class="set3-nav" aria-label="Menu Pengaturan">' +
                navItems.map(function (it) {
                  return '<button type="button" class="set3-nav-btn ' + (activeTab === it.id ? 'active' : '') + '" data-set-tab="' + it.id + '">' +
                    global.Ikon(it.ico, 17) + '<span>' + esc(it.label) + '</span>' +
                  '</button>';
                }).join('') +
              '</nav>' +
              '<div class="set3-panel">' + sectionHtml + '</div>' +
            '</div>' +
          '</div>';

        ctx.nanti(function (root) {
          $$('[data-set-tab]', root).forEach(function (b) {
            b.onclick = function () {
              global.Router.HST.setTab = b.getAttribute('data-set-tab');
              global.Router.segarkanDiam();
            };
          });
          if ($('#pg-top-a4-btn', root)) $('#pg-top-a4-btn', root).onclick = function () { bukaModalLaporanA4(bundle, ymRep); };

          if (activeTab === 'profil') {
            $$('[data-pg-switch]', root).forEach(function (b) {
              b.onclick = function () {
                global.Sesi.gantiProfil(b.getAttribute('data-pg-switch')).then(function (bootNew) {
                  perbaruiHeaderShell(bootNew);
                  toast('Profil aktif diubah ke ' + b.getAttribute('data-pg-switch') + '.', 'success');
                  global.Router.muatUlang();
                }).catch(function (err) { toast(err.message, 'error'); });
              };
            });
            if ($('#pg-logo-file', root)) $('#pg-logo-file', root).onchange = function (ev) {
              var f = ev.target.files && ev.target.files[0];
              if (!f) return;
              kompresIkonKecil(f).then(function (dataUrl) {
                draftLogo = dataUrl;
                $('#pg-logo-preview', root).innerHTML = '<img src="' + esc(draftLogo) + '" alt="Logo" style="width:100%;height:100%;object-fit:cover" />';
                toast('Logo siap disimpan. Klik Simpan Profil & Branding.', 'info');
              }).catch(function (err) { toast(err.message, 'error'); });
            };
            if ($('#pg-logo-reset', root)) $('#pg-logo-reset', root).onclick = function () {
              draftLogo = '';
              $('#pg-logo-preview', root).innerHTML = global.Ikon('logo', 26);
            };
            if ($('#pg-av-suami-file', root)) $('#pg-av-suami-file', root).onchange = function (ev) {
              var f = ev.target.files && ev.target.files[0];
              if (!f) return;
              kompresIkonKecil(f).then(function (dataUrl) {
                draftAvSuami = dataUrl;
                $('#pg-av-suami-prev', root).innerHTML = '<img src="' + esc(draftAvSuami) + '" alt="Suami" style="width:100%;height:100%;object-fit:cover" />';
              }).catch(function (err) { toast(err.message, 'error'); });
            };
            if ($('#pg-av-suami-reset', root)) $('#pg-av-suami-reset', root).onclick = function () {
              draftAvSuami = '';
              $('#pg-av-suami-prev', root).textContent = ($('#pg-suami', root).value || 'S').charAt(0).toUpperCase();
            };
            if ($('#pg-av-istri-file', root)) $('#pg-av-istri-file', root).onchange = function (ev) {
              var f = ev.target.files && ev.target.files[0];
              if (!f) return;
              kompresIkonKecil(f).then(function (dataUrl) {
                draftAvIstri = dataUrl;
                $('#pg-av-istri-prev', root).innerHTML = '<img src="' + esc(draftAvIstri) + '" alt="Istri" style="width:100%;height:100%;object-fit:cover" />';
              }).catch(function (err) { toast(err.message, 'error'); });
            };
            if ($('#pg-av-istri-reset', root)) $('#pg-av-istri-reset', root).onclick = function () {
              draftAvIstri = '';
              $('#pg-av-istri-prev', root).textContent = ($('#pg-istri', root).value || 'I').charAt(0).toUpperCase();
            };
            $('#pg-save-profil', root).onclick = function () {
              var btn = $('#pg-save-profil', root);
              btn.disabled = true; btn.textContent = 'Menyimpan...';
              global.T('pengaturan.simpan', {
                NamaAplikasi: $('#pg-app-name', root).value.trim() || 'Couple Finance',
                TaglineAplikasi: $('#pg-app-tag', root).value.trim() || 'Keuangan Transparan, Tumbuh Bersama',
                LogoAplikasiData: draftLogo,
                AvatarSuamiData: draftAvSuami,
                AvatarIstriData: draftAvIstri,
                NamaSuami: $('#pg-suami', root).value.trim() || 'Andi',
                NamaIstri: $('#pg-istri', root).value.trim() || 'Sari'
              }, { sesudah: [['auth.boot', {}], ['bundle.utama', {}]] }).then(function (res) {
                terapkanBranding({ nama: $('#pg-app-name', root).value.trim(), tagline: $('#pg-app-tag', root).value.trim(), logo: draftLogo, avatarSuami: draftAvSuami, avatarIstri: draftAvIstri });
                toast('Profil & branding aplikasi disimpan!', 'success');
                global.Router.muatUlang();
              }).catch(function (err) {
                btn.disabled = false; btn.textContent = 'Simpan Profil & Branding';
                toast(err.message, 'error');
              });
            };
          } else if (activeTab === 'notif') {
            $('#pg-rekap-toggle', root).onclick = function (e) {
              rekapAktif = !rekapAktif;
              e.currentTarget.classList.toggle('active', rekapAktif);
              e.currentTarget.setAttribute('aria-pressed', rekapAktif ? 'true' : 'false');
            };
            $('#pg-save-notif', root).onclick = function () {
              global.T('pengaturan.simpan', {
                EmailNotifikasi: $('#pg-email', root).value.trim(),
                AktifkanRekapBulanan: rekapAktif ? 'TRUE' : 'FALSE'
              }, { sesudah: [['bundle.utama', {}]] }).then(function () {
                toast('Preferensi notifikasi & laporan disimpan!', 'success');
                global.Router.muatUlang();
              }).catch(function (err) { toast(err.message, 'error'); });
            };
            $('#pg-kirim-rekap-now', root).onclick = function () {
              global.T('notif.antriRekap', { ym: ymRep, email: $('#pg-email', root).value.trim() }).then(function (r) {
                toast((r && r.pesan) || 'Rekap bulanan masuk antrean email.', 'success');
              }).catch(function (err) { toast(err.message, 'error'); });
            };
            $('#pg-open-a4-preview', root).onclick = function () { bukaModalLaporanA4(bundle, ymRep); };
          } else if (activeTab === 'dca') {
            function syncDcaInputs(fromNum) {
              var e = Number(fromNum ? $('#num-emas', root).value : $('#sl-emas', root).value) || 0;
              var s = Number(fromNum ? $('#num-saham', root).value : $('#sl-saham', root).value) || 0;
              var b = Number(fromNum ? $('#num-btc', root).value : $('#sl-btc', root).value) || 0;
              var maxB = Number($('#pg-max-btc', root).value) || 25;
              $('#sl-emas', root).value = e; $('#num-emas', root).value = e;
              $('#sl-saham', root).value = s; $('#num-saham', root).value = s;
              $('#sl-btc', root).value = b; $('#num-btc', root).value = b;
              var tot = e + s + b;
              var badge = $('#pg-dca-sum-badge', root);
              badge.textContent = 'Total: ' + tot + '% ' + (tot === 100 ? 'Valid' : '(Harus 100%)');
              badge.className = 'badge tabular-nums ' + (tot === 100 ? 'badge-emerald' : 'badge-critical');
              var warn = $('#pg-dca-guardrail-warn', root);
              if (warn) warn.classList.toggle('hidden', b <= maxB && sum.dca.guardrail.aman);
            }
            ['#sl-emas', '#sl-saham', '#sl-btc'].forEach(function (id) { $(id, root).oninput = function () { syncDcaInputs(false); }; });
            ['#num-emas', '#num-saham', '#num-btc', '#pg-max-btc'].forEach(function (id) { $(id, root).oninput = function () { syncDcaInputs(true); }; });

            $('#pg-save-guardrail', root).onclick = function () {
              var e = Number($('#num-emas', root).value), s = Number($('#num-saham', root).value), b = Number($('#num-btc', root).value);
              if (e + s + b !== 100) return toast('Total Emas + Saham + BTC harus tepat 100%.', 'error');
              global.T('pengaturan.simpan', {
                TargetAlokasiEmasPct: String(e),
                TargetAlokasiSahamPct: String(s),
                TargetAlokasiBtcPct: String(b),
                BatasMaksBtcPct: String(Number($('#pg-max-btc', root).value) || 25)
              }, { sesudah: [['bundle.utama', {}]] }).then(function () {
                toast('Guardrail alokasi DCA disimpan!', 'success');
                global.Router.muatUlang();
              }).catch(function (err) { toast(err.message, 'error'); });
            };
          } else if (activeTab === 'kategori') {
            function renderMgmtLists() {
              var wWrap = $('#pg-wallet-list', root);
              if (wWrap) {
                wWrap.innerHTML = sumberList.map(function (w, idx) {
                  var cnt = walletCounts[w] || 0;
                  var curBal = walletBalMap[w] !== undefined ? walletBalMap[w] : (Number(saldoAwalMap[w]) || 0);
                  return '<div class="set3-mgmt-row">' +
                    '<div class="set3-mgmt-info">' +
                      '<div class="set3-mgmt-name">' + esc(w) + ' <span class="badge badge-emerald">Aktif</span></div>' +
                      '<div class="set3-mgmt-meta tabular-nums">Saldo Saat Ini: <b>' + esc(global.CFLogic.formatIDR(curBal)) + '</b> &bull; ' + cnt + ' transaksi</div>' +
                    '</div>' +
                    '<div class="set3-mgmt-actions">' +
                      '<input type="text" inputmode="numeric" class="form-input tabular-nums cf-money-input" style="width:130px" data-saldo-dompet="' + esc(w) + '" value="' + esc(formatRibuanInput(Number(saldoAwalMap[w]) || 0)) + '" title="Saldo Awal (Rp)" />' +
                      '<button type="button" class="icon-btn-sm" data-w-edit="' + idx + '" title="Ubah Nama">' + global.Ikon('edit', 15) + '</button>' +
                      '<button type="button" class="icon-btn-sm text-critical" data-w-del="' + idx + '" ' + (cnt > 0 ? 'disabled title="Tidak dapat dihapus karena masih memiliki transaksi"' : 'title="Arsipkan / Hapus"') + '>' + global.Ikon('trash', 15) + '</button>' +
                    '</div>' +
                  '</div>';
                }).join('');
                ikatInputRibuan(wWrap);
                $$('[data-saldo-dompet]', wWrap).forEach(function (inp) {
                  inp.addEventListener('input', function () {
                    saldoAwalMap[inp.getAttribute('data-saldo-dompet')] = parseUang(inp.value) || 0;
                  });
                });
                $$('[data-w-edit]', wWrap).forEach(function (b) {
                  b.onclick = function () {
                    var idx = Number(b.getAttribute('data-w-edit'));
                    var oldName = sumberList[idx];
                    if ((walletCounts[oldName] || 0) > 0) return toast('Dompet yang sudah memiliki transaksi tidak dapat diubah namanya agar histori tetap utuh.', 'warning');
                    var nn = prompt('Nama dompet baru:', oldName);
                    if (nn && nn.trim() && sumberList.indexOf(nn.trim()) === -1) {
                      saldoAwalMap[nn.trim()] = saldoAwalMap[oldName] || 0;
                      delete saldoAwalMap[oldName];
                      sumberList[idx] = nn.trim();
                      renderMgmtLists();
                    }
                  };
                });
                $$('[data-w-del]', wWrap).forEach(function (b) {
                  b.onclick = function () {
                    var idx = Number(b.getAttribute('data-w-del'));
                    sumberList.splice(idx, 1);
                    renderMgmtLists();
                  };
                });
              }

              function renderCatList(elId, arr) {
                var el = $(elId, root);
                if (!el) return;
                el.innerHTML = arr.map(function (c, idx) {
                  var cnt = katCounts[c] || 0;
                  return '<div class="set3-mgmt-row">' +
                    '<div class="set3-mgmt-info"><div class="set3-mgmt-name">' + esc(c) + '</div><div class="set3-mgmt-meta tabular-nums">' + cnt + ' transaksi</div></div>' +
                    '<div class="set3-mgmt-actions">' +
                      '<button type="button" class="icon-btn-sm" data-c-edit="' + idx + '" title="Edit">' + global.Ikon('edit', 15) + '</button>' +
                      '<button type="button" class="icon-btn-sm text-critical" data-c-del="' + idx + '" ' + (cnt > 0 ? 'disabled title="Dipakai oleh transaksi aktif"' : 'title="Hapus"') + '>' + global.Ikon('trash', 15) + '</button>' +
                    '</div>' +
                  '</div>';
                }).join('');
                $$('[data-c-edit]', el).forEach(function (b) {
                  b.onclick = function () {
                    var idx = Number(b.getAttribute('data-c-edit'));
                    var oldName = arr[idx];
                    if ((katCounts[oldName] || 0) > 0) return toast('Kategori yang sudah dipakai transaksi tidak dapat diubah namanya agar histori tetap akurat.', 'warning');
                    var nn = prompt('Nama kategori baru:', oldName);
                    if (nn && nn.trim() && arr.indexOf(nn.trim()) === -1) {
                      arr[idx] = nn.trim();
                      renderMgmtLists();
                    }
                  };
                });
                $$('[data-c-del]', el).forEach(function (b) {
                  b.onclick = function () {
                    arr.splice(Number(b.getAttribute('data-c-del')), 1);
                    renderMgmtLists();
                  };
                });
              }
              renderCatList('#pg-kat-masuk-list', katMasuk);
              renderCatList('#pg-kat-keluar-list', katKeluar);
              var ddWrap = $('#pg-inst-dd-list', root);
              if (ddWrap) {
                ddWrap.innerHTML = instDarurat.map(function (ins, idx) {
                  return '<div class="set3-mgmt-row"><div class="set3-mgmt-info"><div class="set3-mgmt-name">' + esc(ins) + '</div></div><div class="set3-mgmt-actions"><button type="button" class="icon-btn-sm text-critical" data-inst-del="' + idx + '" title="Hapus">' + global.Ikon('trash', 15) + '</button></div></div>';
                }).join('');
                $$('[data-inst-del]', ddWrap).forEach(function (b) {
                  b.onclick = function () {
                    if (instDarurat.length <= 1) return toast('Minimal harus ada 1 instrumen dana darurat.', 'warning');
                    instDarurat.splice(Number(b.getAttribute('data-inst-del')), 1);
                    renderMgmtLists();
                  };
                });
              }
            }
            renderMgmtLists();

            if ($('#pg-add-inst-dd', root)) $('#pg-add-inst-dd', root).onclick = function () {
              var nn = prompt('Nama instrumen dana darurat baru (misal: Tunai, SeaBank, Emas):');
              if (nn && nn.trim() && instDarurat.indexOf(nn.trim()) === -1) {
                instDarurat.push(nn.trim());
                renderMgmtLists();
              }
            };
            if ($('#pg-seed-kat-keluar', root)) $('#pg-seed-kat-keluar', root).onclick = function () {
              var lengkap = ['Hunian & Utilitas', 'Cicilan KPR', 'Listrik, Air & Gas', 'Internet & Pulsa', 'Kebutuhan Pokok', 'Belanja Bulanan', 'Makan Harian & Kopi', 'Transportasi', 'BBM, Tol & Parkir', 'Servis & Pajak Kendaraan', 'Kuliner & Hiburan', 'Kesehatan', 'Asuransi & Pajak', 'Pendidikan & Anak', 'Perawatan Diri & Pakaian', 'Perawatan Rumah & Elektronik', 'Langganan Digital & Aplikasi', 'Hadiah, Kondangan & Keluarga', 'Liburan & Perjalanan', 'Cicilan & Kartu Kredit', 'Zakat & Sosial', 'Lainnya'];
              var added = 0;
              lengkap.forEach(function (k) {
                if (!katKeluar.some(function (x) { return x.toLowerCase() === k.toLowerCase(); })) {
                  katKeluar.push(k); added++;
                }
              });
              renderMgmtLists();
              toast(added > 0 ? (added + ' kategori standar ditambahkan. Klik Simpan Semua.') : 'Semua kategori standar sudah tersedia.', 'info');
            };

            $('#pg-add-wallet', root).onclick = function () {
              var nn = prompt('Nama dompet / rekening baru:');
              if (nn && nn.trim() && sumberList.indexOf(nn.trim()) === -1) {
                sumberList.push(nn.trim());
                saldoAwalMap[nn.trim()] = 0;
                renderMgmtLists();
              }
            };
            $('#pg-add-kat-masuk', root).onclick = function () {
              var nn = prompt('Nama kategori pemasukan baru:');
              if (nn && nn.trim() && katMasuk.indexOf(nn.trim()) === -1) {
                katMasuk.push(nn.trim());
                renderMgmtLists();
              }
            };
            $('#pg-add-kat-keluar', root).onclick = function () {
              var nn = prompt('Nama kategori pengeluaran baru:');
              if (nn && nn.trim() && katKeluar.indexOf(nn.trim()) === -1) {
                katKeluar.push(nn.trim());
                renderMgmtLists();
              }
            };
            $('#pg-save-kat', root).onclick = function () {
              $$('[data-saldo-dompet]', root).forEach(function (inp) {
                saldoAwalMap[inp.getAttribute('data-saldo-dompet')] = parseUang(inp.value) || 0;
              });
              global.T('pengaturan.simpan', {
                DaftarKategoriPemasukan: JSON.stringify(katMasuk),
                DaftarKategoriPengeluaran: JSON.stringify(katKeluar),
                DaftarSumberDana: JSON.stringify(sumberList),
                DaftarInstrumenDarurat: JSON.stringify(instDarurat),
                SaldoAwalDompet: JSON.stringify(saldoAwalMap)
              }, { sesudah: [['bundle.utama', {}]] }).then(function () {
                toast('Kategori, dompet, instrumen & saldo awal disimpan!', 'success');
                global.Router.muatUlang();
              }).catch(function (err) { toast(err.message, 'error'); });
            };
          } else if (activeTab === 'keamanan') {
            $('#pg-lupa-pin-btn', root).onclick = bukaModalLupaPin;
            $('#pg-ganti-pin', root).onclick = function () {
              var tp = $('#pin-target-profil', root).value;
              var pL = $('#pin-lama', root).value.trim(), pB = $('#pin-baru', root).value.trim(), pK = $('#pin-konf', root).value.trim();
              if (!/^\d{6}$/.test(pB)) return toast('PIN baru harus tepat 6 digit angka.', 'error');
              if (pB !== pK) return toast('Konfirmasi PIN baru tidak cocok.', 'error');
              global.T('auth.gantiPin', { targetProfil: tp, pinLama: pL, pinBaru: pB }).then(function (res) {
                toast((res && res.pesan) || 'PIN berhasil diperbarui!', 'success');
                $('#pin-lama', root).value = ''; $('#pin-baru', root).value = ''; $('#pin-konf', root).value = '';
              }).catch(function (err) { toast(err.message, 'error'); });
            };
            if ($('#pg-logout-btn', root)) $('#pg-logout-btn', root).onclick = function () {
              global.Sesi.keluar();
              global.Data.hapusSemua();
              tampilkanAuthView();
              toast('Anda telah keluar dari sesi.', 'info');
            };
            $('#pg-cabut-sesi', root).onclick = function () {
              if (!confirm('Kunci dan keluarkan semua perangkat aktif?')) return;
              global.T('auth.cabutSemua', {}).then(function () {
                global.Sesi.keluar();
                tampilkanAuthView('Seluruh sesi telah dikunci.');
              }).catch(function (err) { toast(err.message, 'error'); });
            };
          } else {
            $('#pg-backup-json', root).onclick = function () {
              global.T('sistem.backupJson', {}).then(function (data) {
                var jsonStr = JSON.stringify(data, null, 2);
                var blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
                var url = URL.createObjectURL(blob);
                var a = document.createElement('a');
                a.href = url;
                a.download = 'CoupleFinance_Backup_' + hariIni() + '.json';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                toast('Backup JSON berhasil diunduh (bebas PIN/token).', 'success');
              }).catch(function (err) { toast(err.message, 'error'); });
            };

            function jalankanMigrasiUi(action) {
              var src = $('#mig-url', root).value.trim();
              if (!src) return toast('Masukkan ID atau URL Spreadsheet lama.', 'error');
              var out = $('#mig-hasil', root);
              out.innerHTML = '<p class="card-subtitle">Memproses...</p>';
              var call = action === 'migrasi.pindai'
                ? global.API.panggil('migrasi.pindai', { sumberIdAtauUrl: src })
                : global.T('migrasi.jalankan', { sumberIdAtauUrl: src }, { sesudah: [['bundle.utama', {}]] });
              call.then(function (res) {
                out.innerHTML = '<div class="alert-banner alert-emerald" style="margin-bottom:8px"><span class="alert-text">' + esc(res.pesan) + '</span></div>' +
                  (res.hasil && res.hasil.length ? '<table class="data-table"><thead><tr><th>Tab</th><th class="num-right">Baru</th><th class="num-right">Diperbarui</th><th class="num-right">Dilewati</th></tr></thead><tbody>' +
                    res.hasil.map(function (h) {
                      return '<tr><td><b>' + esc(h.tab) + '</b></td><td class="num-right tabular-nums">' + h.inserted + '</td><td class="num-right tabular-nums">' + h.updated + '</td><td class="num-right tabular-nums">' + h.skipped + '</td></tr>';
                    }).join('') + '</tbody></table>' : '');
              }).catch(function (err) {
                out.innerHTML = '<div class="alert-banner alert-critical"><span class="alert-text">' + esc(err.message) + '</span></div>';
              });
            }
            $('#mig-pindai', root).onclick = function () { jalankanMigrasiUi('migrasi.pindai'); };
            $('#mig-jalankan', root).onclick = function () {
              if (confirm('Jalankan migrasi data nyata ke database aktif?')) jalankanMigrasiUi('migrasi.jalankan');
            };
          }
        });
      });
    }
  });

  // ============================================================================
  // INISIALISASI GLOBAL & EVENT BINDING
  // ============================================================================
  function ikatGlobalEvents() {
    isiSlotIkon(document);

    // Format ribuan otomatis (titik) untuk seluruh input nominal/harga (.cf-money-input)
    document.addEventListener('input', function (e) {
      var inp = e.target;
      if (!inp || !inp.classList || !inp.classList.contains('cf-money-input')) return;
      var oldVal = inp.value;
      var pos = inp.selectionStart || oldVal.length;
      var digitsBefore = oldVal.slice(0, pos).replace(/\D/g, '').length;
      var formatted = formatRibuanInput(oldVal);
      if (inp.value !== formatted) {
        inp.value = formatted;
        if (document.activeElement === inp && inp.setSelectionRange) {
          var newPos = 0, seen = 0;
          while (newPos < formatted.length && seen < digitsBefore) {
            if (/\d/.test(formatted.charAt(newPos))) seen++;
            newPos++;
          }
          inp.setSelectionRange(newPos, newPos);
        }
      }
    });

    // Theme toggles
    ['#auth-theme-toggle', '#btn-theme-toggle'].forEach(function (id) {
      var b = $(id);
      if (b) b.onclick = toggleTheme;
    });

    // Active profile bottom sheet & Forgot PIN
    if ($('#btn-open-profile-sheet')) $('#btn-open-profile-sheet').onclick = bukaModalGantiProfil;
    if ($('#btn-forgot-pin')) $('#btn-forgot-pin').onclick = bukaModalLupaPin;

    function tekanDigitPin(d) {
      if (authVerifying || authLocked || pinBuffer.length >= 6) return;
      pinBuffer += String(d);
      sinkronDotsPin(false);
      if (pinBuffer.length === 6) kirimLoginPin();
    }

    function hapusDigitPin() {
      if (authVerifying || authLocked || !pinBuffer.length) return;
      pinBuffer = pinBuffer.slice(0, -1);
      sinkronDotsPin(false);
    }

    // Touch Keypad (1-9, 0, Backspace)
    $$('#auth-view [data-pin-key]').forEach(function (btn) {
      btn.onclick = function () { tekanDigitPin(btn.getAttribute('data-pin-key')); };
    });
    if ($('#btn-pin-backspace')) {
      $('#btn-pin-backspace').onclick = hapusDigitPin;
    }

    // Keyboard & Paste support when #auth-view is active and modal is closed
    document.addEventListener('keydown', function (e) {
      var authView = $('#auth-view');
      var modalRoot = $('#modal-root');
      if (!authView || authView.classList.contains('hidden')) return;
      if (modalRoot && !modalRoot.classList.contains('hidden')) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        tekanDigitPin(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        hapusDigitPin();
      }
    });

    document.addEventListener('paste', function (e) {
      var authView = $('#auth-view');
      var modalRoot = $('#modal-root');
      if (!authView || authView.classList.contains('hidden')) return;
      if (modalRoot && !modalRoot.classList.contains('hidden')) return;
      var txt = ((e.clipboardData || window.clipboardData).getData('text') || '').replace(/\D/g, '');
      if (txt.length === 6 && !authVerifying && !authLocked) {
        e.preventDefault();
        pinBuffer = txt;
        sinkronDotsPin(false);
        kirimLoginPin();
      }
    });

    var pinForm = $('#pin-form');
    if (pinForm) {
      pinForm.onsubmit = function (e) {
        e.preventDefault();
        kirimLoginPin();
      };
    }

    // Router active nav highlight
    global.Router.onNavigate = function (id) {
      document.body.setAttribute('data-route', id || 'dashboard');
      $$('.sidebar-link, .bottom-nav-item').forEach(function (a) {
        a.classList.toggle('active', a.getAttribute('data-route') === id);
      });
    };

    // Refresh button (_fresh: true)
    if ($('#btn-refresh-data')) {
      $('#btn-refresh-data').onclick = function () {
        global.Data.hapusSemua();
        global.Q('bundle.utama', { _fresh: true }, { paksa: true }).then(function () {
          global.Router.muatUlang();
          toast('Data terbaru disinkronkan.', 'success');
        }).catch(function (err) { toast(err.message, 'error'); });
      };
    }

    // Kunci Layar & Keluar (Logout)
    ['#btn-lock-app', '#menu-btn-lock'].forEach(function (id) {
      var b = $(id);
      if (b) b.onclick = function () {
        global.Sesi.keluar();
        tampilkanAuthView();
        toast('Layar dikunci. Masukkan PIN untuk membuka.', 'info');
      };
    });
    ['#btn-logout-topbar', '#menu-btn-logout'].forEach(function (id) {
      var b = $(id);
      if (b) b.onclick = function () {
        global.Sesi.keluar();
        global.Data.hapusSemua();
        tampilkanAuthView();
        toast('Anda telah keluar dari sesi.', 'info');
      };
    });

    // Profile Switcher dropdown
    var swBtn = $('#btn-profile-switcher');
    var swMenu = $('#profile-switcher-menu');
    if (swBtn && swMenu) {
      swBtn.onclick = function (e) {
        e.stopPropagation();
        var hidden = swMenu.classList.toggle('hidden');
        swBtn.setAttribute('aria-expanded', hidden ? 'false' : 'true');
      };
      document.addEventListener('click', function () {
        if (!swMenu.classList.contains('hidden')) swMenu.classList.add('hidden');
      });
      $$('[data-switch-profile]', swMenu).forEach(function (b) {
        b.onclick = function () {
          var prof = b.getAttribute('data-switch-profile');
          global.Sesi.gantiProfil(prof).then(function () {
            perbaruiHeaderShell(global.Sesi.bootTersimpan());
            global.Router.segarkanDiam();
            toast('Profil aktif diubah ke ' + prof, 'success');
          }).catch(function (err) { toast(err.message, 'error'); });
        };
      });
    }

    // Mobile FAB quick-add
    if ($('#mobile-fab')) {
      $('#mobile-fab').onclick = function () {
        global.Q('bundle.utama', {}).then(function (b) { bukaModalArusKas(b, null, 'Pengeluaran'); });
      };
    }

    // Global Search
    var gsInp = $('#global-search-input');
    var gsDrop = $('#global-search-results');
    if (gsInp && gsDrop) {
      gsInp.oninput = function () {
        var q = gsInp.value.trim().toLowerCase();
        if (!q) { gsDrop.classList.add('hidden'); return; }
        global.Q('bundle.utama', {}).then(function (b) {
          if (!b) return;
          var matches = (b.arusKas || []).filter(function (r) {
            return [r.Catatan, r.Kategori, r.SumberDana, r.Pelaku].join(' ').toLowerCase().indexOf(q) > -1;
          }).slice(0, 5);
          if (!matches.length) {
            gsDrop.innerHTML = '<div class="search-group-label">Tidak ada transaksi cocok</div>';
          } else {
            gsDrop.innerHTML = '<div class="search-group-label">Arus Kas</div>' + matches.map(function (r) {
              return '<button type="button" class="search-result-item" data-jump-ak="' + esc(r.Kategori) + '">' +
                '<div class="search-item-left"><span class="search-item-title">' + esc(r.Catatan || r.Kategori) + '</span><span class="search-item-sub">' + esc(r.Tanggal) + ' • ' + esc(r.Pelaku) + '</span></div>' +
                '<div class="search-item-right tabular-nums">' + esc(global.CFLogic.formatIDR(r.Nominal)) + '</div></button>';
            }).join('');
            $$('[data-jump-ak]', gsDrop).forEach(function (btn) {
              btn.onclick = function () {
                gsDrop.classList.add('hidden');
                global.Router.HST.aruskas = Object.assign(global.Router.HST.aruskas || {}, { q: gsInp.value.trim() });
                global.Router.arah('aruskas');
              };
            });
          }
          gsDrop.classList.remove('hidden');
        });
      };
      document.addEventListener('click', function (e) {
        if (!e.target.closest('#global-search-wrap')) gsDrop.classList.add('hidden');
      });
    }

    global.Sesi.onExpire = function (msg) { tampilkanAuthView(msg); };
  }

  function bootApp() {
    ikatGlobalEvents();

    if (/[?&]demo=1/.test(global.location.search)) {
      global.CFLogic.setDemoMode(true);
    }

    // Daftarkan Service Worker PWA (hanya untuk aset statis, bukan API GAS)
    if ('serviceWorker' in navigator && /^https?:$/.test(global.location.protocol)) {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }

    // F5 tanpa menunggu (gas-scale-turbo2 §4.3)
    var sesi = global.Sesi.aktif();
    var bootLama = sesi ? global.Sesi.bootTersimpan() : null;
    if (sesi && bootLama) {
      global.Data.pulihkanSesi();
      masukKeShell(bootLama);
      global.API.panggil('auth.boot', {}, { diam: true }).then(function (b) {
        if (global.hashData(b) !== global.hashData(bootLama)) {
          global.Sesi.terapkanBoot(b);
          perbaruiHeaderShell(b);
        }
      }).catch(function () {});
    } else {
      tampilkanAuthView();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootApp);
  else bootApp();
})(window);

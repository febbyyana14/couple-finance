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
  var saldoTersembunyi = false;
  var lockTimerId = null;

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
    if (authLogo && !authLogo.innerHTML) authLogo.innerHTML = global.Ikon('logo', 28);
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

  function badgePelaku(p) {
    var cls = p === 'Istri' ? 'badge-istri' : (p === 'Suami' ? 'badge-suami' : 'badge-bersama');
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
  // SCREEN 1: AUTH & PROFILE LOCK
  // ============================================================================
  function ambilPinInputs() {
    return $$('#pin-inputs-wrap .pin-box');
  }

  function nilaiPin() {
    return ambilPinInputs().map(function (i) { return i.value || ''; }).join('');
  }

  function bersihkanPin() {
    ambilPinInputs().forEach(function (i) { i.value = ''; i.classList.remove('filled'); });
    var first = $('#pin-digit-0');
    if (first) first.focus();
  }

  function tampilkanCooldown(sisaDetik) {
    clearInterval(lockTimerId);
    var banner = $('#pin-lockout-banner');
    var timerEl = $('#pin-cooldown-timer');
    var btn = $('#pin-submit-btn');
    if (!banner || !timerEl) return;
    if (!sisaDetik || sisaDetik <= 0) {
      banner.classList.add('hidden');
      if (btn) btn.disabled = false;
      return;
    }
    banner.classList.remove('hidden');
    if (btn) btn.disabled = true;
    var rem = Math.ceil(sisaDetik);
    var tick = function () {
      var m = String(Math.floor(rem / 60)).padStart(2, '0');
      var s = String(rem % 60).padStart(2, '0');
      timerEl.textContent = m + ':' + s;
      if (rem <= 0) {
        clearInterval(lockTimerId);
        banner.classList.add('hidden');
        if (btn) btn.disabled = false;
      }
      rem--;
    };
    tick();
    lockTimerId = setInterval(tick, 1000);
  }

  function pilihProfilAuth(profil) {
    selectedProfile = profil === 'Istri' ? 'Istri' : 'Suami';
    var bs = $('#btn-profile-suami'), bi = $('#btn-profile-istri');
    if (bs) {
      bs.classList.toggle('active', selectedProfile === 'Suami');
      bs.setAttribute('aria-checked', selectedProfile === 'Suami' ? 'true' : 'false');
      $('#auth-state-suami').textContent = selectedProfile === 'Suami' ? 'Aktif' : 'Pilih';
    }
    if (bi) {
      bi.classList.toggle('active', selectedProfile === 'Istri');
      bi.setAttribute('aria-checked', selectedProfile === 'Istri' ? 'true' : 'false');
      $('#auth-state-istri').textContent = selectedProfile === 'Istri' ? 'Aktif' : 'Pilih';
    }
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
        if (st && st.pasangan) {
          $('#auth-name-suami').textContent = st.pasangan.NamaSuami || 'Suami';
          $('#auth-name-istri').textContent = st.pasangan.NamaIstri || 'Istri';
        }
        if (st && st.terkunci && st.sisaDetik > 0) {
          tampilkanCooldown(st.sisaDetik);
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

    var av = $('#topbar-profile-avatar');
    var lbl = $('#topbar-profile-label');
    if (av) {
      av.textContent = (me.nama || me.profil || 'S').charAt(0).toUpperCase();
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
      SumberDana: (peng.DaftarSumberDana || [])[0] || 'BCA Bersama',
      DompetTujuan: (peng.DaftarSumberDana || [])[1] || '',
      Pelaku: pelakuDefault,
      Catatan: '',
      LinkBukti: ''
    };

    var katMasuk = Array.isArray(peng.DaftarKategoriPemasukan) ? peng.DaftarKategoriPemasukan : ['Gaji Suami', 'Gaji Istri', 'Bonus & THR', 'Lainnya'];
    var katKeluar = Array.isArray(peng.DaftarKategoriPengeluaran) ? peng.DaftarKategoriPengeluaran : ['Kebutuhan Pokok', 'Cicilan KPR', 'Belanja Bulanan', 'Kuliner & Hiburan', 'Lainnya'];
    var sumberList = Array.isArray(peng.DaftarSumberDana) ? peng.DaftarSumberDana : ['BCA Bersama', 'Mandiri Suami', 'Mandiri Istri', 'Tunai'];
    var buktiPayload = null;

    var html =
      '<form id="form-aruskas" class="page-stack" novalidate>' +
        '<div class="segmented-control" id="ak-tipe-seg">' +
          ['Pemasukan', 'Pengeluaran', 'Transfer', 'Reimburse'].map(function (t) {
            return '<button type="button" class="seg-btn ' + (item.Tipe === t ? 'active' : '') + '" data-tipe="' + t + '">' + t + '</button>';
          }).join('') +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="ak-tgl">Tanggal</label><input id="ak-tgl" type="date" class="form-input" value="' + esc(item.Tanggal) + '" required /></div>' +
          '<div class="form-group"><label class="form-label" for="ak-nominal">Nominal (Rp)</label><input id="ak-nominal" type="number" min="1" step="1" class="form-input tabular-nums" placeholder="0" value="' + esc(item.Nominal) + '" required /></div>' +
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
        '<div class="form-group"><label class="form-label">Foto Struk / Bukti (Opsional)</label>' +
          '<label class="receipt-upload-zone" for="ak-file">' +
            '<input id="ak-file" type="file" accept="image/*" class="sr-only" />' +
            '<span id="ak-file-label">' + (item.LinkBukti ? 'Bukti terlampir (klik untuk ganti)' : 'Klik untuk pilih foto struk (otomatis dikompres)') + '</span>' +
          '</label>' +
          '<div id="ak-preview-wrap" class="receipt-thumb-row hidden"></div>' +
        '</div>' +
      '</form>';

    var footer =
      '<button type="button" class="btn btn-secondary" id="ak-batal">Batal</button>' +
      '<button type="button" class="btn btn-primary" id="ak-simpan">' + (editItem ? 'Simpan Perubahan' : 'Simpan Transaksi') + '</button>';

    bukaModal(editItem ? 'Edit Transaksi Arus Kas' : 'Catat Transaksi Arus Kas', html, footer);

    var curTipe = item.Tipe || 'Pengeluaran';
    function sinkronFormTipe() {
      var katSel = $('#ak-kat');
      var opts = curTipe === 'Pemasukan' ? katMasuk : (curTipe === 'Transfer' ? ['Transfer Antar Dompet'] : (curTipe === 'Reimburse' ? ['Reimburse'] : katKeluar));
      katSel.innerHTML = opts.map(function (k) {
        return '<option value="' + esc(k) + '" ' + (item.Kategori === k ? 'selected' : '') + '>' + esc(k) + '</option>';
      }).join('');
      $('#ak-sifat-wrap').classList.toggle('hidden', curTipe !== 'Pengeluaran');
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

    $('#ak-file').onchange = function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) return;
      kompresGambar(f).then(function (res) {
        buktiPayload = res;
        $('#ak-file-label').textContent = 'Siap diunggah: ' + res.fileName;
        var pw = $('#ak-preview-wrap');
        pw.classList.remove('hidden');
        pw.innerHTML = '<img src="' + res.previewUrl + '" alt="Pratinjau Struk" class="receipt-thumb-img" /><span class="form-hint">Dikompres otomatis agar hemat kuota Drive.</span>';
      }).catch(function (err) { toast(err.message, 'error'); });
    };

    $('#ak-batal').onclick = tutupModal;
    $('#ak-simpan').onclick = function () {
      var nom = Number($('#ak-nominal').value);
      if (!nom || nom <= 0) return toast('Nominal harus lebih dari 0.', 'error');
      var btn = $('#ak-simpan');
      btn.disabled = true; btn.textContent = 'Menyimpan...';
      var pay = {
        id: editItem ? editItem.ID : undefined,
        tanggal: $('#ak-tgl').value || hariIni(),
        tipe: curTipe,
        kategori: $('#ak-kat').value,
        sifatPengeluaran: curTipe === 'Pengeluaran' ? $('#ak-sifat').value : '',
        nominal: nom,
        sumberDana: $('#ak-sumber').value,
        dompetTujuan: curTipe === 'Transfer' ? $('#ak-tujuan').value : '',
        pelaku: $('#ak-pelaku').value,
        catatan: $('#ak-catatan').value.trim(),
        linkBukti: item.LinkBukti || ''
      };
      if (buktiPayload) {
        pay.buktiBase64 = buktiPayload.base64;
        pay.buktiMime = buktiPayload.mimeType;
        pay.buktiNama = buktiPayload.fileName;
      }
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
    var instList = Array.isArray(peng.DaftarInstrumenDarurat) ? peng.DaftarInstrumenDarurat : ['RDPU Bibit', 'Bank Jago Kantong Darurat', 'Deposito'];
    var curTipe = defaultTipe || 'Setor';

    var html =
      '<div class="page-stack">' +
        '<div class="segmented-control" id="dd-tipe-seg">' +
          '<button type="button" class="seg-btn ' + (curTipe === 'Setor' ? 'active' : '') + '" data-tipe="Setor">Setor Dana</button>' +
          '<button type="button" class="seg-btn ' + (curTipe === 'Tarik' ? 'active' : '') + '" data-tipe="Tarik">Tarik Darurat</button>' +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="dd-tgl">Tanggal</label><input id="dd-tgl" type="date" class="form-input" value="' + hariIni() + '" /></div>' +
          '<div class="form-group"><label class="form-label" for="dd-nominal">Nominal (Rp)</label><input id="dd-nominal" type="number" min="1" class="form-input tabular-nums" placeholder="0" /></div>' +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="dd-inst">Instrumen Penyimpanan</label><select id="dd-inst" class="form-select">' +
            instList.map(function (i) { return '<option value="' + esc(i) + '">' + esc(i) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="form-group"><label class="form-label" for="dd-pelaku">Pelaku</label><select id="dd-pelaku" class="form-select">' +
            ['Suami', 'Istri', 'Bersama'].map(function (p) { return '<option value="' + p + '" ' + ((sesi && sesi.me && sesi.me.profil === p) ? 'selected' : '') + '>' + p + '</option>'; }).join('') +
          '</select></div>' +
        '</div>' +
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
      var nom = Number($('#dd-nominal').value);
      if (!nom || nom <= 0) return toast('Nominal harus lebih dari 0.', 'error');
      var btn = $('#dd-simpan');
      btn.disabled = true; btn.textContent = 'Menyimpan...';
      global.T('darurat.simpan', {
        tanggal: $('#dd-tgl').value || hariIni(),
        tipe: curTipe,
        nominal: nom,
        instrumen: $('#dd-inst').value,
        pelaku: $('#dd-pelaku').value,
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

  function bukaModalDCA(bundle, defaultAset) {
    var sesi = global.Sesi.aktif();
    var curAset = defaultAset || 'Saham';
    var curAksi = 'Beli';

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
              '<button type="button" class="seg-btn active" data-aksi="Beli">Beli (DCA)</button>' +
              '<button type="button" class="seg-btn" data-aksi="Jual">Jual</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="dca-tgl">Tanggal</label><input id="dca-tgl" type="date" class="form-input" value="' + hariIni() + '" /></div>' +
          '<div class="form-group"><label class="form-label" for="dca-ticker">Ticker / Kode Aset</label><input id="dca-ticker" type="text" class="form-input" value="BBCA" placeholder="ANTAM / BBCA / BTC" style="text-transform:uppercase" /></div>' +
        '</div>' +
        '<div class="form-grid-3">' +
          '<div class="form-group"><label class="form-label" id="dca-unit-lbl" for="dca-unit">Jumlah (Lot)</label><input id="dca-unit" type="number" step="any" min="0" class="form-input tabular-nums" placeholder="1" /></div>' +
          '<div class="form-group"><label class="form-label" id="dca-harga-lbl" for="dca-harga">Harga / Lembar (Rp)</label><input id="dca-harga" type="number" step="any" min="0" class="form-input tabular-nums" placeholder="10000" /></div>' +
          '<div class="form-group"><label class="form-label" for="dca-fee">Biaya Admin (Rp)</label><input id="dca-fee" type="number" step="1" min="0" class="form-input tabular-nums" value="0" /></div>' +
        '</div>' +
        '<div class="formula-preview-box" id="dca-formula-preview">Total Nominal: <b>Rp 0</b></div>' +
        '<div class="form-grid-2">' +
          '<div class="form-group"><label class="form-label" for="dca-pelaku">Pelaku</label><select id="dca-pelaku" class="form-select">' +
            ['Suami', 'Istri', 'Bersama'].map(function (p) { return '<option value="' + p + '" ' + ((sesi && sesi.me && sesi.me.profil === p) ? 'selected' : '') + '>' + p + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="form-group"><label class="form-label" for="dca-catatan">Platform / Catatan</label><input id="dca-catatan" type="text" class="form-input" placeholder="Stockbit / Pegadaian / Pintu" /></div>' +
        '</div>' +
      '</div>';

    bukaModal('Catat Transaksi Investasi DCA', html,
      '<button type="button" class="btn btn-secondary" id="dca-batal">Batal</button>' +
      '<button type="button" class="btn btn-primary" id="dca-simpan">Simpan Transaksi DCA</button>', true);

    function updateLabelsAndPreview() {
      var uLbl = $('#dca-unit-lbl'), hLbl = $('#dca-harga-lbl'), tick = $('#dca-ticker');
      if (curAset === 'Saham') {
        uLbl.textContent = 'Jumlah (Lot, 1 Lot = 100 lbr)';
        hLbl.textContent = 'Harga / Lembar (Rp)';
      } else if (curAset === 'BTC') {
        uLbl.textContent = 'Jumlah BTC (hingga 8 desimal)';
        hLbl.textContent = 'Harga / 1 BTC (Rp)';
        if (!tick.value || tick.value === 'BBCA' || tick.value === 'ANTAM') tick.value = 'BTC';
      } else {
        uLbl.textContent = 'Berat Emas (gram)';
        hLbl.textContent = 'Harga / Gram (Rp)';
        if (!tick.value || tick.value === 'BBCA' || tick.value === 'BTC') tick.value = 'ANTAM';
      }
      var u = Number($('#dca-unit').value) || 0;
      var h = Number($('#dca-harga').value) || 0;
      var fee = Number($('#dca-fee').value) || 0;
      var ef = global.CFLogic.unitEfektif(curAset, u);
      var tot = global.CFLogic.hitungNominalDCA(curAset, curAksi, u, h, fee);
      var ket = curAset === 'Saham' ? (u + ' Lot × 100 = ' + ef + ' lembar') : (global.CFLogic.formatUnit(curAset, u));
      $('#dca-formula-preview').innerHTML =
        'Unit Efektif: <b>' + esc(ket) + '</b> • Rumus ' + curAksi + ': <b>' + esc(global.CFLogic.formatIDR(tot)) + '</b>';
    }

    $$('#dca-aset-seg .seg-btn').forEach(function (b) {
      b.onclick = function () {
        curAset = b.getAttribute('data-aset');
        $$('#dca-aset-seg .seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        if (curAset === 'Saham' && ($('#dca-ticker').value === 'ANTAM' || $('#dca-ticker').value === 'BTC')) $('#dca-ticker').value = 'BBCA';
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
    ['#dca-unit', '#dca-harga', '#dca-fee'].forEach(function (id) { $(id).oninput = updateLabelsAndPreview; });
    updateLabelsAndPreview();

    $('#dca-batal').onclick = tutupModal;
    $('#dca-simpan').onclick = function () {
      var u = Number($('#dca-unit').value);
      var h = Number($('#dca-harga').value);
      var ticker = String($('#dca-ticker').value || '').trim().toUpperCase();
      if (!ticker) return toast('Ticker aset wajib diisi.', 'error');
      if (!u || u <= 0) return toast('Jumlah unit harus lebih dari 0.', 'error');
      if (!h || h <= 0) return toast('Harga satuan harus lebih dari 0.', 'error');
      var btn = $('#dca-simpan');
      btn.disabled = true; btn.textContent = 'Menyimpan...';
      global.T('dca.simpan', {
        tanggal: $('#dca-tgl').value || hariIni(),
        aset: curAset,
        ticker: ticker,
        aksi: curAksi,
        jumlahUnit: u,
        hargaSatuan: h,
        biayaAdmin: Number($('#dca-fee').value) || 0,
        pelaku: $('#dca-pelaku').value,
        catatan: $('#dca-catatan').value.trim()
      }, { sesudah: [['bundle.utama', {}]] }).then(function () {
        tutupModal();
        toast('Transaksi DCA ' + ticker + ' tersimpan!', 'success');
        global.Router.muatUlang();
      }).catch(function (err) {
        btn.disabled = false; btn.textContent = 'Simpan Transaksi DCA';
        toast(err.message, 'error');
      });
    };
  }

  function bukaModalUpdateHarga(bundle) {
    var list = (bundle && bundle.hargaPasar) || [];
    var rowsHtml = list.map(function (h, idx) {
      return '<div class="form-grid-3" style="align-items:end;padding-bottom:10px;border-bottom:1px solid var(--border);">' +
        '<div class="form-group"><label class="form-label">' + esc(h.Ticker) + ' (' + esc(h.Aset) + ')</label><input type="text" class="form-input" value="' + esc(h.NamaAset || h.Ticker) + '" data-h-nama="' + idx + '" /></div>' +
        '<div class="form-group"><label class="form-label">Harga / ' + esc(h.Satuan || 'unit') + '</label><input type="number" step="any" class="form-input tabular-nums" value="' + esc(h.HargaTerkini) + '" data-h-val="' + idx + '" /></div>' +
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
          hargaTerkini: Number($('[data-h-val="' + idx + '"]').value) || 0,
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
  // HALAMAN 2: DASHBOARD OVERVIEW
  // ============================================================================
  global.Router.daftar('dashboard', {
    judul: 'Dashboard',
    muat: function () { return [['bundle.utama', {}]]; },
    render: function (ctx) {
      return global.Q('bundle.utama', {}).then(function (bundle) {
        if (ctx.basi() || !bundle) return;
        var sum = global.CFLogic.hitungRingkasanGlobal(bundle);
        var sesi = global.Sesi.aktif();
        var nama = (sesi && sesi.me && sesi.me.nama) || 'Pasangan';
        var toggleDonut = global.Router.HST.dashDonut || 'kategori';

        var donutSegs = toggleDonut === 'sifat'
          ? [
              { label: 'Wajib / Tetap', value: sum.cf.pengeluaranWajib, pct: sum.cf.pengeluaran > 0 ? (sum.cf.pengeluaranWajib / sum.cf.pengeluaran * 100) : 0, color: '#059669' },
              { label: 'Gaya Hidup', value: sum.cf.pengeluaranGayaHidup, pct: sum.cf.pengeluaran > 0 ? (sum.cf.pengeluaranGayaHidup / sum.cf.pengeluaran * 100) : 0, color: '#F59E0B' }
            ]
          : sum.cf.perKategori.slice(0, 5).map(function (k) {
              return { label: k.kategori, value: k.nominal, pct: k.pct, color: k.warna };
            });

        var dcaSegs = sum.dca.alokasi.map(function (a) {
          return { label: a.label, value: a.nilai, pct: a.aktualPct, color: a.warna };
        });

        ctx.el.innerHTML =
          '<div class="dashboard-bento">' +
            '<div class="bento-col">' +
              '<div class="hero-wealth-card">' +
                '<div class="hero-inner">' +
                  '<div class="hero-top-row">' +
                    '<div class="hero-greeting">Halo, ' + esc(nama) + '</div>' +
                    '<span class="hero-health-pill">' + esc(sum.statusSehat) + ' • Savings Rate ' + esc(global.CFLogic.formatPct(sum.cf.savingsRate)) + '</span>' +
                  '</div>' +
                  '<div class="hero-balance-label">Total Kekayaan Terpantau</div>' +
                  '<div class="hero-balance-row">' +
                    '<div class="hero-balance-amount tabular-nums" id="hero-total-val">' + esc(maskMoney(global.CFLogic.formatIDR(sum.totalKekayaan))) + '</div>' +
                    '<button type="button" class="hero-eye-btn" id="btn-toggle-eye" aria-label="Sembunyikan/Tampilkan Saldo">' + global.Ikon(saldoTersembunyi ? 'eye-off' : 'eye', 18) + '</button>' +
                  '</div>' +
                  '<div class="hero-bottom-row">' +
                    '<span class="hero-delta-chip">Net Bulan Ini: ' + esc(maskMoney(global.CFLogic.formatIDR(sum.cf.netCashflow, { signed: true }))) + '</span>' +
                    '<span class="hero-breakdown-text">Gabungan Kas, Dana Darurat &amp; Portofolio DCA</span>' +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<div class="quick-actions-grid">' +
                '<button type="button" class="quick-action-btn" data-qa="masuk"><span class="qa-icon masuk">' + global.Ikon('arrow-down', 20) + '</span><span class="qa-label">Catat Masuk</span></button>' +
                '<button type="button" class="quick-action-btn" data-qa="keluar"><span class="qa-icon keluar">' + global.Ikon('arrow-up', 20) + '</span><span class="qa-label">Catat Keluar</span></button>' +
                '<button type="button" class="quick-action-btn" data-qa="transfer"><span class="qa-icon transfer">' + global.Ikon('transfer', 20) + '</span><span class="qa-label">Transfer</span></button>' +
                '<button type="button" class="quick-action-btn" data-qa="darurat"><span class="qa-icon darurat">' + global.Ikon('shield', 20) + '</span><span class="qa-label">Setor Darurat</span></button>' +
                '<button type="button" class="quick-action-btn" data-qa="dca"><span class="qa-icon dca">' + global.Ikon('trending-up', 20) + '</span><span class="qa-label">Beli DCA</span></button>' +
              '</div>' +

              '<div class="card">' +
                '<div class="card-head"><div><h2 class="card-title">Tren Arus Kas Bulanan</h2><p class="card-subtitle">Perbandingan pemasukan vs pengeluaran riil (6 bulan terakhir)</p></div>' +
                '<div class="chart-legend-inline"><span class="legend-dot-item"><i class="color-dot" style="background:#10B981"></i>Pemasukan</span><span class="legend-dot-item"><i class="color-dot" style="background:#0F172A"></i>Pengeluaran</span></div></div>' +
                '<div class="bar-chart-container">' + global.CFCharts.barTrenBulanan(sum.cf.tren6Bulan) + '</div>' +
              '</div>' +

              '<div class="dashboard-subgrid-2">' +
                '<div class="card">' +
                  '<div class="card-head"><h2 class="card-title">Ringkasan Pengeluaran</h2>' +
                    '<div class="pill-tabs">' +
                      '<button type="button" class="pill-tab ' + (toggleDonut === 'kategori' ? 'active' : '') + '" data-dtab="kategori">Kategori</button>' +
                      '<button type="button" class="pill-tab ' + (toggleDonut === 'sifat' ? 'active' : '') + '" data-dtab="sifat">Wajib vs Gaya</button>' +
                    '</div>' +
                  '</div>' +
                  '<div class="donut-split">' +
                    '<div class="donut-svg-box">' + global.CFCharts.donut(donutSegs, 'Total Keluar', global.CFLogic.formatIDR(sum.cf.pengeluaran, { compact: true }), '', 154) + '</div>' +
                    '<div class="donut-legend-list">' +
                      (donutSegs.length ? donutSegs.map(function (s) {
                        return '<div class="donut-legend-row"><span class="donut-legend-left"><i class="color-dot" style="background:' + esc(s.color) + '"></i><span class="truncate">' + esc(s.label) + '</span></span><b class="tabular-nums">' + esc(global.CFLogic.formatPct(s.pct, 0)) + '</b></div>';
                      }).join('') : '<p class="card-subtitle">Belum ada pengeluaran bulan ini.</p>') +
                    '</div>' +
                  '</div>' +
                '</div>' +

                '<div class="card">' +
                  '<div class="card-head"><h2 class="card-title">Dana Darurat</h2><a href="#/darurat" class="btn btn-sm btn-secondary">Detail</a></div>' +
                  '<div class="donut-split">' +
                    '<div class="donut-svg-box">' + global.CFCharts.ringProgress(sum.dd.pctTercapai, 124, 11, 'Tercapai') + '</div>' +
                    '<div class="page-stack" style="gap:6px">' +
                      '<div class="card-subtitle">Terkumpul Saat Ini</div>' +
                      '<div class="kpi-value tabular-nums" style="font-size:20px">' + esc(maskMoney(global.CFLogic.formatIDR(sum.dd.saldoTerkumpul))) + '</div>' +
                      '<div class="card-subtitle">Target: ' + esc(maskMoney(global.CFLogic.formatIDR(sum.dd.targetDarurat))) + '</div>' +
                    '</div>' +
                  '</div>' +
                  '<div class="alert-banner alert-emerald" style="margin-top:12px"><span class="alert-text">' + esc(sum.dd.statusLabel) + '</span></div>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div class="bento-col">' +
              '<div class="card">' +
                '<div class="card-head"><h2 class="card-title">Portofolio DCA</h2><span class="badge badge-transfer">' + sum.dca.holdingsAll.length + ' Aset</span></div>' +
                '<div class="card-subtitle">Total Nilai Pasar</div>' +
                '<div class="kpi-value tabular-nums" style="margin:4px 0 8px">' + esc(maskMoney(global.CFLogic.formatIDR(sum.dca.grandNilaiPasar))) + '</div>' +
                '<div style="margin-bottom:12px"><span class="badge ' + (sum.dca.totalUnrealizedPL >= 0 ? 'badge-emerald' : 'badge-critical') + ' tabular-nums">' +
                  esc(maskMoney(global.CFLogic.formatIDR(sum.dca.totalUnrealizedPL, { signed: true }))) + ' (' + esc(global.CFLogic.formatPct(sum.dca.totalUnrealizedPct)) + ')' +
                '</span></div>' +
                '<div class="donut-split">' +
                  '<div class="donut-svg-box">' + global.CFCharts.donut(dcaSegs, 'Alokasi', '100%', '', 130) + '</div>' +
                  '<div class="donut-legend-list">' +
                    sum.dca.alokasi.map(function (a) {
                      return '<div class="donut-legend-row"><span class="donut-legend-left"><i class="color-dot" style="background:' + esc(a.warna) + '"></i><span>' + esc(a.aset) + '</span></span><b class="tabular-nums">' + esc(global.CFLogic.formatPct(a.aktualPct)) + '</b></div>';
                    }).join('') +
                  '</div>' +
                '</div>' +
                (!sum.dca.guardrail.aman
                  ? '<div class="alert-banner alert-warning" style="margin-top:14px"><span class="alert-icon">' + global.Ikon('alert', 16) + '</span><p class="alert-text">' + esc(sum.dca.guardrail.rekomendasiTeks) + '</p></div>'
                  : '<div class="alert-banner alert-emerald" style="margin-top:14px"><span class="alert-icon">' + global.Ikon('check', 16) + '</span><p class="alert-text">Alokasi DCA mematuhi batas guardrail pasangan.</p></div>') +
                '<a href="#/dca" class="btn btn-primary btn-block" style="margin-top:14px">Kelola Portofolio &rarr;</a>' +
              '</div>' +

              '<div class="card">' +
                '<div class="card-head"><h2 class="card-title">Aktivitas Terbaru</h2><a href="#/aruskas" class="btn btn-sm btn-secondary">Lihat Semua</a></div>' +
                '<div class="activity-list">' +
                  (sum.aktivitasTerbaru.length ? sum.aktivitasTerbaru.map(function (act) {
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
            '</div>' +
          '</div>';

        ctx.nanti(function (root) {
          var eyeBtn = $('#btn-toggle-eye', root);
          if (eyeBtn) eyeBtn.onclick = function () {
            saldoTersembunyi = !saldoTersembunyi;
            try { sessionStorage.setItem('cf_hide_balance', saldoTersembunyi ? '1' : '0'); } catch (e) {}
            global.Router.segarkanDiam();
          };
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
  // HALAMAN 3: ARUS KAS (CASHFLOW)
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
          q: ''
        };
        var cf = global.CFLogic.hitungArusKas(bundle.arusKas, st);

        ctx.el.innerHTML =
          '<div class="page-stack">' +
            '<div class="page-header">' +
              '<div><h1 class="page-title">Arus Kas Rumah Tangga</h1><p class="page-subtitle">Pantau pemasukan, pengeluaran wajib &amp; gaya hidup, serta mutasi transfer secara transparan.</p></div>' +
              '<div class="page-actions">' +
                '<button type="button" class="btn btn-secondary" id="ak-csv-btn">' + global.Ikon('download', 16) + '<span>Export CSV</span></button>' +
                '<button type="button" class="btn btn-secondary" id="ak-pdf-btn">' + global.Ikon('printer', 16) + '<span>Laporan PDF</span></button>' +
                '<button type="button" class="btn btn-primary" id="ak-add-btn">' + global.Ikon('plus', 16) + '<span>Catat Transaksi</span></button>' +
              '</div>' +
            '</div>' +

            '<div class="card card-compact">' +
              '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:10px">' +
                '<div class="pill-tabs">' +
                  ['Semua', 'Pemasukan', 'Pengeluaran', 'Transfer', 'Reimburse'].map(function (t) {
                    return '<button type="button" class="pill-tab ' + (st.tipe === t ? 'active-solid' : '') + '" data-ak-tipe="' + t + '">' + t + '</button>';
                  }).join('') +
                '</div>' +
                '<select id="ak-filter-ym" class="form-select" style="width:auto;min-width:165px">' +
                  periodes.map(function (p) { return '<option value="' + p.ym + '" ' + (st.ym === p.ym ? 'selected' : '') + '>' + esc(p.label) + '</option>'; }).join('') +
                  '<option value="ALL" ' + (st.ym === 'ALL' ? 'selected' : '') + '>Semua Periode</option>' +
                '</select>' +
              '</div>' +
              '<div class="form-grid-3">' +
                '<select id="ak-filter-sifat" class="form-select"><option value="Semua">Semua Sifat Pengeluaran</option><option value="Wajib/Tetap" ' + (st.sifat === 'Wajib/Tetap' ? 'selected' : '') + '>Wajib / Tetap</option><option value="Gaya Hidup/Opsional" ' + (st.sifat === 'Gaya Hidup/Opsional' ? 'selected' : '') + '>Gaya Hidup / Opsional</option></select>' +
                '<select id="ak-filter-pelaku" class="form-select"><option value="Semua">Semua Pelaku (Suami, Istri, Bersama)</option><option value="Suami" ' + (st.pelaku === 'Suami' ? 'selected' : '') + '>Suami</option><option value="Istri" ' + (st.pelaku === 'Istri' ? 'selected' : '') + '>Istri</option><option value="Bersama" ' + (st.pelaku === 'Bersama' ? 'selected' : '') + '>Bersama</option></select>' +
                '<input id="ak-filter-q" type="search" class="form-input" placeholder="Cari deskripsi, kategori, atau rekening..." value="' + esc(st.q) + '" />' +
              '</div>' +
            '</div>' +

            '<div class="kpi-grid-4">' +
              '<div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Total Pemasukan</span><span class="kpi-icon-box income">' + global.Ikon('arrow-down', 17) + '</span></div><div class="kpi-value text-income tabular-nums">' + esc(global.CFLogic.formatIDR(cf.pemasukan)) + '</div><div class="kpi-caption">Pemasukan riil keluarga</div></div>' +
              '<div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Total Pengeluaran</span><span class="kpi-icon-box expense">' + global.Ikon('arrow-up', 17) + '</span></div><div class="kpi-value text-expense tabular-nums">' + esc(global.CFLogic.formatIDR(cf.pengeluaran)) + '</div><div class="kpi-caption">Wajib ' + esc(global.CFLogic.formatIDR(cf.pengeluaranWajib, { compact: true })) + ' • Gaya ' + esc(global.CFLogic.formatIDR(cf.pengeluaranGayaHidup, { compact: true })) + '</div></div>' +
              '<div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Net Cashflow</span><span class="kpi-icon-box wallet">' + global.Ikon('wallet', 17) + '</span></div><div class="kpi-value tabular-nums">' + esc(global.CFLogic.formatIDR(cf.netCashflow, { signed: true })) + '</div><div class="kpi-caption">Transfer (' + esc(global.CFLogic.formatIDR(cf.totalTransfer, { compact: true })) + ') dikecualikan</div></div>' +
              '<div class="kpi-card card-emerald-tint"><div class="kpi-top"><span class="kpi-label">Savings Rate %</span><span class="kpi-icon-box income">' + global.Ikon('sparkles', 17) + '</span></div><div class="kpi-value text-primary-brand tabular-nums">' + esc(global.CFLogic.formatPct(cf.savingsRate)) + '</div><div class="kpi-caption">Transfer &amp; Reimburse dikecualikan</div></div>' +
            '</div>' +

            '<div class="card card-flush">' +
              '<div class="table-section-head"><h2 class="card-title">Riwayat Transaksi</h2><span class="card-subtitle">' + cf.rows.length + ' transaksi ditampilkan</span></div>' +
              (cf.rows.length ? (
                '<div class="desktop-table-wrap"><table class="data-table"><thead><tr>' +
                  '<th>Tanggal</th><th>Deskripsi &amp; Kategori</th><th>Sifat / Tipe</th><th>Sumber &rarr; Tujuan</th><th>Pelaku</th><th class="num-right">Nominal</th><th class="num-right">Aksi</th>' +
                '</tr></thead><tbody>' +
                  cf.rows.map(function (r) {
                    var sifatBadge = r.Tipe === 'Transfer' ? '<span class="badge badge-transfer">Transfer</span>'
                      : (r.Tipe === 'Reimburse' ? '<span class="badge badge-transfer">Reimburse</span>'
                      : (r.Tipe === 'Pemasukan' ? '<span class="badge badge-emerald">Masuk</span>'
                      : (r.SifatPengeluaran === 'Wajib/Tetap' ? '<span class="badge badge-wajib">Wajib</span>' : '<span class="badge badge-gayahidup">Gaya Hidup</span>')));
                    var nomCls = (r.Tipe === 'Pemasukan') ? 'text-income' : (r.Tipe === 'Pengeluaran' ? 'text-expense' : '');
                    var nomStr = global.CFLogic.formatIDR(r.Tipe === 'Pengeluaran' ? -Number(r.Nominal) : Number(r.Nominal), { signed: r.Tipe === 'Pemasukan' || r.Tipe === 'Pengeluaran' });
                    var alur = r.DompetTujuan ? (esc(r.SumberDana) + ' &rarr; ' + esc(r.DompetTujuan)) : esc(r.SumberDana);
                    return '<tr>' +
                      '<td class="tabular-nums">' + esc(r.Tanggal) + '</td>' +
                      '<td><div style="font-weight:600">' + esc(r.Catatan || r.Kategori) + '</div><div class="card-subtitle">' + esc(r.Kategori) + '</div></td>' +
                      '<td>' + sifatBadge + '</td>' +
                      '<td>' + alur + '</td>' +
                      '<td>' + badgePelaku(r.Pelaku) + '</td>' +
                      '<td class="num-right tabular-nums ' + nomCls + '" style="font-weight:700">' + esc(nomStr) + '</td>' +
                      '<td class="num-right" style="white-space:nowrap">' +
                        (r.LinkBukti ? '<a href="' + esc(r.LinkBukti) + '" target="_blank" rel="noopener" class="icon-btn-sm" title="Lihat Bukti">' + global.Ikon('image', 15) + '</a> ' : '') +
                        '<button type="button" class="icon-btn-sm" data-ak-edit="' + esc(r.ID) + '" title="Edit">' + global.Ikon('edit', 15) + '</button> ' +
                        '<button type="button" class="icon-btn-sm text-critical" data-ak-del="' + esc(r.ID) + '" title="Hapus">' + global.Ikon('trash', 15) + '</button>' +
                      '</td>' +
                    '</tr>';
                  }).join('') +
                '</tbody></table></div>' +
                '<div class="mobile-card-list">' +
                  cf.rows.map(function (r) {
                    var nomCls = (r.Tipe === 'Pemasukan') ? 'text-income' : (r.Tipe === 'Pengeluaran' ? 'text-expense' : '');
                    return '<div class="mobile-item-card">' +
                      '<div class="mobile-item-top"><div><div class="mobile-item-title">' + esc(r.Catatan || r.Kategori) + '</div><div class="mobile-item-sub">' + esc(r.Tanggal) + ' • ' + esc(r.Kategori) + '</div></div>' +
                      '<div class="mobile-item-amount tabular-nums ' + nomCls + '">' + esc(global.CFLogic.formatIDR(r.Tipe === 'Pengeluaran' ? -Number(r.Nominal) : Number(r.Nominal), { signed: r.Tipe === 'Pemasukan' || r.Tipe === 'Pengeluaran' })) + '</div></div>' +
                      '<div class="mobile-item-bottom"><div class="mobile-item-badges">' + badgePelaku(r.Pelaku) + '<span class="badge badge-transfer">' + esc(r.Tipe) + '</span></div>' +
                      '<div class="mobile-item-actions"><button type="button" class="icon-btn-sm" data-ak-edit="' + esc(r.ID) + '">' + global.Ikon('edit', 15) + '</button><button type="button" class="icon-btn-sm text-critical" data-ak-del="' + esc(r.ID) + '">' + global.Ikon('trash', 15) + '</button></div></div>' +
                    '</div>';
                  }).join('') +
                '</div>'
              ) : '<div class="empty-state"><h3>Belum ada transaksi pada filter ini</h3><p>Catat pemasukan, pengeluaran, atau ubah filter periode.</p><button type="button" class="btn btn-primary" id="ak-empty-add">+ Catat Transaksi</button></div>') +
            '</div>' +
          '</div>';

        ctx.nanti(function (root) {
          var addBtn = $('#ak-add-btn', root) || $('#ak-empty-add', root);
          if (addBtn) addBtn.onclick = function () { bukaModalArusKas(bundle, null, 'Pengeluaran'); };
          if ($('#ak-empty-add', root)) $('#ak-empty-add', root).onclick = function () { bukaModalArusKas(bundle, null, 'Pengeluaran'); };

          $('#ak-csv-btn', root).onclick = function () {
            unduhCSV('CoupleFinance_ArusKas_' + (st.ym || 'Semua') + '.csv',
              ['ID', 'Tanggal', 'Tipe', 'Kategori', 'SifatPengeluaran', 'Nominal', 'SumberDana', 'DompetTujuan', 'Pelaku', 'Catatan'],
              cf.rows.map(function (r) { return [r.ID, r.Tanggal, r.Tipe, r.Kategori, r.SifatPengeluaran, r.Nominal, r.SumberDana, r.DompetTujuan, r.Pelaku, r.Catatan]; })
            );
          };

          $('#ak-pdf-btn', root).onclick = function () {
            cetakLaporanBulananA4(bundle, st.ym === 'ALL' ? (periodes[0] && periodes[0].ym) : st.ym);
          };

          $$('[data-ak-tipe]', root).forEach(function (b) {
            b.onclick = function () { st.tipe = b.getAttribute('data-ak-tipe'); global.Router.segarkanDiam(); };
          });
          $('#ak-filter-ym', root).onchange = function (e) { st.ym = e.target.value; global.Router.segarkanDiam(); };
          $('#ak-filter-sifat', root).onchange = function (e) { st.sifat = e.target.value; global.Router.segarkanDiam(); };
          $('#ak-filter-pelaku', root).onchange = function (e) { st.pelaku = e.target.value; global.Router.segarkanDiam(); };
          $('#ak-filter-q', root).oninput = function (e) { st.q = e.target.value; global.Router.segarkanDiam(); };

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
  // HALAMAN 4: DANA DARURAT (EMERGENCY FUND)
  // ============================================================================
  global.Router.daftar('darurat', {
    judul: 'Dana Darurat',
    muat: function () { return [['bundle.utama', {}]]; },
    render: function (ctx) {
      return global.Q('bundle.utama', {}).then(function (bundle) {
        if (ctx.basi() || !bundle) return;
        var dd = global.CFLogic.hitungDanaDarurat(bundle.danaDarurat, bundle.arusKas, bundle.pengaturan);

        ctx.el.innerHTML =
          '<div class="page-stack">' +
            '<div class="page-header">' +
              '<div><h1 class="page-title">Dana Darurat</h1><p class="page-subtitle">Cadangan likuiditas bersama untuk ketenangan finansial keluarga.</p></div>' +
              '<div class="page-actions">' +
                '<button type="button" class="btn btn-danger-outline" id="dd-tarik-btn">- Tarik Darurat</button>' +
                '<button type="button" class="btn btn-primary" id="dd-setor-btn">+ Setor Dana Darurat</button>' +
              '</div>' +
            '</div>' +

            '<div class="darurat-split-grid">' +
              '<div class="card">' +
                '<div class="darurat-hero-top">' +
                  '<div class="donut-svg-box">' + global.CFCharts.ringProgress(dd.pctTercapai, 144, 13, 'Tercapai') + '</div>' +
                  '<div class="page-stack" style="gap:6px">' +
                    '<div class="card-subtitle">Saldo Terkumpul</div>' +
                    '<div class="kpi-value tabular-nums" style="font-size:28px">' + esc(global.CFLogic.formatIDR(dd.saldoTerkumpul)) + '</div>' +
                    '<div class="card-subtitle">Target Dana Darurat: <b>' + esc(global.CFLogic.formatIDR(dd.targetDarurat)) + '</b></div>' +
                    '<div><span class="badge ' + (dd.kekurangan > 0 ? 'badge-warning' : 'badge-emerald') + ' tabular-nums">' +
                      (dd.kekurangan > 0 ? 'Kurang ' + esc(global.CFLogic.formatIDR(dd.kekurangan)) : 'Target 100% Tercapai!') +
                    '</span></div>' +
                  '</div>' +
                '</div>' +

                '<div style="margin-top:20px;display:flex;flex-wrap:wrap;gap:14px;align-items:end;justify-content:space-between">' +
                  '<div><div class="card-subtitle" style="margin-bottom:6px">Basis Perhitungan</div>' +
                    '<div class="pill-tabs">' +
                      [['Wajib', 'Pengeluaran Wajib'], ['Semua', 'Total Pengeluaran'], ['Manual', 'Manual']].map(function (b) {
                        return '<button type="button" class="pill-tab ' + (dd.basis === b[0] ? 'active' : '') + '" data-dd-basis="' + b[0] + '">' + b[1] + '</button>';
                      }).join('') +
                    '</div>' +
                  '</div>' +
                  '<div><div class="card-subtitle" style="margin-bottom:6px">Durasi (Bulan)</div>' +
                    '<div class="pill-tabs">' +
                      [3, 6, 9, 12].map(function (m) {
                        return '<button type="button" class="pill-tab ' + (Number(dd.kelipatan) === m ? 'active-solid' : '') + '" data-dd-mult="' + m + '">' + m + 'x</button>';
                      }).join('') +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<div class="card">' +
                '<div class="card-head"><div><h2 class="card-title">Sebaran Instrumen</h2><p class="card-subtitle">Distribusi dana likuid di ' + dd.sebaranInstrumen.length + ' akun</p></div></div>' +
                '<div class="page-stack" style="gap:14px">' +
                  (dd.sebaranInstrumen.length ? dd.sebaranInstrumen.map(function (inst) {
                    return '<div><div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:6px">' +
                      '<span style="display:flex;align-items:center;gap:8px;font-weight:600"><i class="color-dot" style="background:' + esc(inst.warna) + '"></i>' + esc(inst.instrumen) + '</span>' +
                      '<span class="tabular-nums"><b>' + esc(global.CFLogic.formatIDR(inst.nominal)) + '</b> <span class="card-subtitle">(' + esc(global.CFLogic.formatPct(inst.pct)) + ')</span></span>' +
                    '</div><div class="progress-track"><div class="progress-fill" style="width:' + inst.pct.toFixed(1) + '%;background:' + esc(inst.warna) + '"></div></div></div>';
                  }).join('') : '<p class="card-subtitle">Belum ada saldo dana darurat.</p>') +
                '</div>' +
                '<div style="border-top:1px solid var(--border);margin-top:18px;padding-top:14px;display:flex;justify-content:space-between;align-items:center">' +
                  '<span class="card-subtitle">Total Dana Likuid</span><b class="tabular-nums" style="font-size:18px">' + esc(global.CFLogic.formatIDR(dd.saldoTerkumpul)) + '</b>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div class="card card-flush">' +
              '<div class="table-section-head"><h2 class="card-title">Riwayat Mutasi Dana Darurat</h2><span class="badge badge-transfer">' + dd.rows.length + ' mutasi</span></div>' +
              (dd.rows.length ? '<div class="desktop-table-wrap"><table class="data-table"><thead><tr><th>Tanggal</th><th>Tipe</th><th>Instrumen</th><th>Pelaku</th><th>Catatan</th><th class="num-right">Nominal</th><th class="num-right">Aksi</th></tr></thead><tbody>' +
                dd.rows.map(function (r) {
                  var isSetor = r.Tipe === 'Setor';
                  return '<tr>' +
                    '<td class="tabular-nums">' + esc(r.Tanggal) + '</td>' +
                    '<td><span class="badge ' + (isSetor ? 'badge-setor' : 'badge-tarik') + '">' + esc(r.Tipe) + '</span></td>' +
                    '<td>' + esc(r.Instrumen) + '</td>' +
                    '<td>' + badgePelaku(r.Pelaku) + '</td>' +
                    '<td>' + esc(r.Catatan) + '</td>' +
                    '<td class="num-right tabular-nums ' + (isSetor ? 'text-income' : 'text-expense') + '" style="font-weight:700">' + esc(global.CFLogic.formatIDR(isSetor ? Number(r.Nominal) : -Number(r.Nominal), { signed: true })) + '</td>' +
                    '<td class="num-right"><button type="button" class="icon-btn-sm text-critical" data-dd-del="' + esc(r.ID) + '">' + global.Ikon('trash', 15) + '</button></td>' +
                  '</tr>';
                }).join('') +
              '</tbody></table></div>' +
              '<div class="mobile-card-list">' +
                dd.rows.map(function (r) {
                  var isSetor = r.Tipe === 'Setor';
                  return '<div class="mobile-item-card"><div class="mobile-item-top"><div><div class="mobile-item-title">' + esc(r.Instrumen) + '</div><div class="mobile-item-sub">' + esc(r.Tanggal) + ' • ' + esc(r.Catatan || r.Tipe) + '</div></div>' +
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
  // HALAMAN 5: INVESTASI DCA & GUARDRAIL
  // ============================================================================
  global.Router.daftar('dca', {
    judul: 'Investasi DCA',
    muat: function () { return [['bundle.utama', {}]]; },
    render: function (ctx) {
      return global.Q('bundle.utama', {}).then(function (bundle) {
        if (ctx.basi() || !bundle) return;
        var tabAset = global.Router.HST.dcaTab || 'Semua';
        var dca = global.CFLogic.hitungPortofolioDCA(bundle.portofolioDCA, bundle.hargaPasar, bundle.pengaturan, tabAset);
        var dcaSegs = dca.alokasi.map(function (a) { return { label: a.label, value: a.nilai, pct: a.aktualPct, color: a.warna }; });

        ctx.el.innerHTML =
          '<div class="page-stack">' +
            '<div class="page-header">' +
              '<div><h1 class="page-title">Portofolio Investasi DCA</h1><p class="page-subtitle">Pantau akumulasi jangka panjang, guardrail alokasi, dan performa Moving Average Cost (MAC).</p></div>' +
              '<div class="page-actions">' +
                '<button type="button" class="btn btn-secondary" id="dca-csv-btn">' + global.Ikon('download', 16) + '<span>Export CSV</span></button>' +
                '<button type="button" class="btn btn-secondary" id="dca-harga-btn">' + global.Ikon('refresh', 16) + '<span>Update Harga Pasar</span></button>' +
                '<button type="button" class="btn btn-primary" id="dca-add-btn">' + global.Ikon('plus', 16) + '<span>Catat Beli/Jual</span></button>' +
              '</div>' +
            '</div>' +

            '<div class="pill-tabs" style="width:fit-content">' +
              [['Semua', 'Ringkasan Gabungan'], ['Emas', 'Emas'], ['Saham', 'Saham'], ['BTC', 'Bitcoin (BTC)']].map(function (t) {
                return '<button type="button" class="pill-tab ' + (tabAset === t[0] ? 'active-solid' : '') + '" data-dca-tab="' + t[0] + '">' + t[1] + '</button>';
              }).join('') +
            '</div>' +

            '<div class="kpi-grid-4">' +
              '<div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Total Modal Aktif</span><span class="kpi-icon-box wallet">' + global.Ikon('wallet', 17) + '</span></div><div class="kpi-value tabular-nums">' + esc(global.CFLogic.formatIDR(dca.totalModalAktif)) + '</div><div class="kpi-caption">Cost basis posisi aktif (MAC)</div></div>' +
              '<div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Nilai Pasar Saat Ini</span><span class="kpi-icon-box income">' + global.Ikon('trending-up', 17) + '</span></div><div class="kpi-value tabular-nums">' + esc(global.CFLogic.formatIDR(dca.totalNilaiPasar)) + '</div><div class="kpi-caption">Valuasi mark-to-market</div></div>' +
              '<div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Unrealized P/L</span><span class="badge ' + (dca.totalUnrealizedPL >= 0 ? 'badge-emerald' : 'badge-critical') + ' tabular-nums">' + esc(global.CFLogic.formatPct(dca.totalUnrealizedPct)) + '</span></div><div class="kpi-value tabular-nums ' + (dca.totalUnrealizedPL >= 0 ? 'text-income' : 'text-expense') + '">' + esc(global.CFLogic.formatIDR(dca.totalUnrealizedPL, { signed: true })) + '</div><div class="kpi-caption">Potensi keuntungan berjalan</div></div>' +
              '<div class="kpi-card"><div class="kpi-top"><span class="kpi-label">Realized P/L</span><span class="kpi-icon-box income">' + global.Ikon('check', 17) + '</span></div><div class="kpi-value tabular-nums ' + (dca.totalRealizedPL >= 0 ? 'text-income' : 'text-expense') + '">' + esc(global.CFLogic.formatIDR(dca.totalRealizedPL, { signed: true })) + '</div><div class="kpi-caption">Terealisasi dari aksi Jual</div></div>' +
            '</div>' +

            '<div class="card">' +
              '<div class="card-head"><div><h2 class="card-title">Monthly Allocation Guardrail</h2><p class="card-subtitle">Perbandingan alokasi aktual terhadap target proporsi portofolio bulanan</p></div>' +
              '<span class="badge ' + (dca.guardrail.aman ? 'badge-emerald' : 'badge-critical') + '">' + (dca.guardrail.aman ? 'Sesuai Guardrail' : dca.guardrail.pelanggaran.length + ' Aset Overweight') + '</span></div>' +
              '<div class="dca-guardrail-grid">' +
                '<div class="donut-svg-box">' + global.CFCharts.donut(dcaSegs, 'Total Nilai', global.CFLogic.formatIDR(dca.grandNilaiPasar, { compact: true }), '100%', 168) + '</div>' +
                '<div class="page-stack" style="gap:14px">' +
                  dca.alokasi.map(function (a) {
                    return '<div class="guardrail-item">' +
                      '<div class="guardrail-item-head">' +
                        '<span style="display:flex;align-items:center;gap:8px;font-weight:700"><i class="color-dot" style="background:' + esc(a.warna) + '"></i>' + esc(a.label) +
                          (a.overweight ? ' <span class="badge badge-critical tabular-nums">Overweight +' + a.deviasiPct.toFixed(1) + '%</span>' : '') +
                        '</span>' +
                        '<span class="card-subtitle tabular-nums">Target <b>' + a.targetPct + '%</b> vs Aktual <b>' + a.aktualPct.toFixed(1) + '%</b></span>' +
                      '</div>' +
                      global.CFCharts.barGuardrail(a) +
                    '</div>';
                  }).join('') +
                  '<div class="alert-banner ' + (dca.guardrail.aman ? 'alert-emerald' : 'alert-warning') + '">' +
                    '<span class="alert-icon">' + global.Ikon(dca.guardrail.aman ? 'check' : 'alert', 16) + '</span>' +
                    '<p class="alert-text">' + esc(dca.guardrail.rekomendasiTeks) + '</p>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div class="card card-flush">' +
              '<div class="table-section-head"><h2 class="card-title">Holdings (Per Aset &amp; Ticker — MAC Engine)</h2><span class="badge badge-transfer">' + dca.holdings.length + ' Aset Aktif</span></div>' +
              (dca.holdings.length ? '<div class="desktop-table-wrap"><table class="data-table"><thead><tr>' +
                '<th>Ticker &amp; Nama Aset</th><th class="num-right">Unit Aktif</th><th class="num-right">Avg Buy Price (MAC)</th><th class="num-right">Harga Terkini</th><th class="num-right">Nilai Pasar</th><th class="num-right">Unrealized P/L</th><th class="num-right">Realized P/L</th>' +
              '</tr></thead><tbody>' +
                dca.holdings.map(function (h) {
                  var srcCls = h.sumberHarga === 'API' ? 'badge-sumber-api' : (h.sumberHarga === 'Formula' ? 'badge-sumber-formula' : 'badge-sumber-manual');
                  return '<tr>' +
                    '<td><div style="font-weight:700">' + esc(h.ticker) + ' <span class="badge badge-transfer">' + esc(h.aset) + '</span></div><div class="card-subtitle">' + esc(h.namaAset) + '</div></td>' +
                    '<td class="num-right tabular-nums" style="font-weight:600">' + esc(global.CFLogic.formatUnit(h.aset, h.unitAktif)) + '</td>' +
                    '<td class="num-right tabular-nums">' + esc(global.CFLogic.formatIDR(h.mac)) + '</td>' +
                    '<td class="num-right tabular-nums"><div>' + esc(global.CFLogic.formatIDR(h.hargaTerkini)) + '</div><div><span class="badge ' + srcCls + '">' + esc(h.sumberHarga) + '</span></div></td>' +
                    '<td class="num-right tabular-nums" style="font-weight:700">' + esc(global.CFLogic.formatIDR(h.nilaiPasar)) + '</td>' +
                    '<td class="num-right tabular-nums ' + (h.unrealizedPL >= 0 ? 'text-income' : 'text-expense') + '" style="font-weight:700"><div>' + esc(global.CFLogic.formatIDR(h.unrealizedPL, { signed: true })) + '</div><div class="card-subtitle">' + esc(global.CFLogic.formatPct(h.unrealizedPct)) + '</div></td>' +
                    '<td class="num-right tabular-nums ' + (h.realizedPL >= 0 ? 'text-income' : 'text-expense') + '" style="font-weight:600">' + esc(global.CFLogic.formatIDR(h.realizedPL, { signed: h.realizedPL !== 0 })) + '</td>' +
                  '</tr>';
                }).join('') +
              '</tbody></table></div>' : '<div class="empty-state"><h3>Belum ada posisi aset</h3><p>Catat pembelian DCA pertama Anda.</p></div>') +
            '</div>' +

            '<div class="card card-flush">' +
              '<div class="table-section-head"><h2 class="card-title">Riwayat Transaksi DCA</h2><span class="card-subtitle">' + dca.riwayat.length + ' transaksi</span></div>' +
              (dca.riwayat.length ? '<div class="desktop-table-wrap"><table class="data-table"><thead><tr><th>Tanggal</th><th>Aksi</th><th>Aset / Ticker</th><th class="num-right">Unit</th><th class="num-right">Harga Satuan</th><th class="num-right">Total Nominal</th><th>Pelaku</th><th class="num-right">Aksi</th></tr></thead><tbody>' +
                dca.riwayat.map(function (tx) {
                  return '<tr>' +
                    '<td class="tabular-nums">' + esc(tx.Tanggal) + '</td>' +
                    '<td><span class="badge ' + (tx.Aksi === 'Beli' ? 'badge-beli' : 'badge-jual') + '">' + esc(tx.Aksi) + '</span></td>' +
                    '<td><b>' + esc(tx.Ticker) + '</b> <span class="card-subtitle">(' + esc(tx.Aset) + ')</span></td>' +
                    '<td class="num-right tabular-nums">' + esc(global.CFLogic.formatUnit(tx.Aset, tx.JumlahUnit)) + '</td>' +
                    '<td class="num-right tabular-nums">' + esc(global.CFLogic.formatIDR(tx.HargaSatuan)) + '</td>' +
                    '<td class="num-right tabular-nums" style="font-weight:700">' + esc(global.CFLogic.formatIDR(tx.TotalNominal)) + '</td>' +
                    '<td>' + badgePelaku(tx.Pelaku) + '</td>' +
                    '<td class="num-right"><button type="button" class="icon-btn-sm text-critical" data-dca-del="' + esc(tx.ID) + '">' + global.Ikon('trash', 15) + '</button></td>' +
                  '</tr>';
                }).join('') +
              '</tbody></table></div>' : '') +
            '</div>' +
          '</div>';

        ctx.nanti(function (root) {
          $('#dca-add-btn', root).onclick = function () { bukaModalDCA(bundle, tabAset === 'Semua' ? 'Saham' : tabAset); };
          $('#dca-harga-btn', root).onclick = function () { bukaModalUpdateHarga(bundle); };
          $('#dca-csv-btn', root).onclick = function () {
            unduhCSV('CoupleFinance_PortofolioDCA.csv',
              ['ID', 'Tanggal', 'Aset', 'Ticker', 'Aksi', 'JumlahUnit', 'HargaSatuan', 'BiayaAdmin', 'TotalNominal', 'Pelaku', 'Catatan'],
              dca.riwayat.map(function (tx) { return [tx.ID, tx.Tanggal, tx.Aset, tx.Ticker, tx.Aksi, tx.JumlahUnit, tx.HargaSatuan, tx.BiayaAdmin, tx.TotalNominal, tx.Pelaku, tx.Catatan]; })
            );
          };
          $$('[data-dca-tab]', root).forEach(function (b) {
            b.onclick = function () { global.Router.HST.dcaTab = b.getAttribute('data-dca-tab'); global.Router.segarkanDiam(); };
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

        var katMasuk = Array.isArray(peng.DaftarKategoriPemasukan) ? peng.DaftarKategoriPemasukan.slice() : [];
        var katKeluar = Array.isArray(peng.DaftarKategoriPengeluaran) ? peng.DaftarKategoriPengeluaran.slice() : [];
        var sumberList = Array.isArray(peng.DaftarSumberDana) ? peng.DaftarSumberDana.slice() : [];

        ctx.el.innerHTML =
          '<div class="page-stack">' +
            '<div class="page-header"><div><h1 class="page-title">Pengaturan &amp; Laporan</h1><p class="page-subtitle">Kelola profil pasangan, guardrail DCA, kategori transaksi, keamanan PIN, migrasi, dan laporan bulanan.</p></div></div>' +

            '<div class="settings-split-grid">' +
              '<div class="page-stack">' +
                '<div class="card">' +
                  '<div class="card-head"><h2 class="card-title">1. Profil Pasangan</h2></div>' +
                  '<div class="form-grid-2">' +
                    '<div class="form-group"><label class="form-label" for="pg-suami">Nama Suami</label><input id="pg-suami" class="form-input" value="' + esc(peng.NamaSuami || 'Andi') + '" /></div>' +
                    '<div class="form-group"><label class="form-label" for="pg-istri">Nama Istri</label><input id="pg-istri" class="form-input" value="' + esc(peng.NamaIstri || 'Sari') + '" /></div>' +
                  '</div>' +
                  '<div class="form-group" style="margin-top:12px"><label class="form-label" for="pg-email">Email Notifikasi Rekap Bulanan</label><input id="pg-email" type="email" class="form-input" value="' + esc(peng.EmailNotifikasi || '') + '" placeholder="pasangan@email.com" /></div>' +
                  '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px">' +
                    '<div><div style="font-weight:600;font-size:14px">Rekap Bulanan Otomatis</div><div class="card-subtitle">Antrekan email ringkasan setiap tanggal 1 pukul 08:00 WIB</div></div>' +
                    '<button type="button" id="pg-rekap-toggle" class="toggle-switch ' + (String(peng.AktifkanRekapBulanan).toUpperCase() === 'TRUE' ? 'active' : '') + '" aria-pressed="' + (String(peng.AktifkanRekapBulanan).toUpperCase() === 'TRUE' ? 'true' : 'false') + '"><span class="toggle-knob"></span></button>' +
                  '</div>' +
                  '<div style="margin-top:14px;text-align:right"><button type="button" class="btn btn-primary" id="pg-save-profil">Simpan Profil</button></div>' +
                '</div>' +

                '<div class="card">' +
                  '<div class="card-head"><h2 class="card-title">2. Guardrail Alokasi DCA</h2><span id="pg-dca-sum-badge" class="badge badge-emerald tabular-nums">Total: 100% Valid</span></div>' +
                  '<div class="page-stack" style="gap:12px">' +
                    '<div class="slider-box"><div style="display:flex;justify-content:space-between"><span>Target Emas (%)</span><b class="tabular-nums" id="val-emas">' + esc(peng.TargetAlokasiEmasPct || 30) + '%</b></div><input id="sl-emas" type="range" min="0" max="100" class="range-slider" value="' + esc(peng.TargetAlokasiEmasPct || 30) + '" /></div>' +
                    '<div class="slider-box"><div style="display:flex;justify-content:space-between"><span>Target Saham (%)</span><b class="tabular-nums" id="val-saham">' + esc(peng.TargetAlokasiSahamPct || 50) + '%</b></div><input id="sl-saham" type="range" min="0" max="100" class="range-slider" value="' + esc(peng.TargetAlokasiSahamPct || 50) + '" /></div>' +
                    '<div class="slider-box"><div style="display:flex;justify-content:space-between"><span>Target Bitcoin / BTC (%)</span><b class="tabular-nums" id="val-btc">' + esc(peng.TargetAlokasiBtcPct || 20) + '%</b></div><input id="sl-btc" type="range" min="0" max="100" class="range-slider" value="' + esc(peng.TargetAlokasiBtcPct || 20) + '" /></div>' +
                    '<div class="form-group"><label class="form-label" for="pg-max-btc">Batas Maksimal BTC (%) sebelum Peringatan Guardrail</label><input id="pg-max-btc" type="number" min="1" max="100" class="form-input tabular-nums" value="' + esc(peng.BatasMaksBtcPct || 25) + '" /></div>' +
                  '</div>' +
                  '<div style="margin-top:14px;text-align:right"><button type="button" class="btn btn-primary" id="pg-save-guardrail">Simpan Guardrail</button></div>' +
                '</div>' +

                '<div class="card">' +
                  '<div class="card-head"><h2 class="card-title">3. Kategori &amp; Sumber Dana</h2></div>' +
                  '<div class="page-stack" style="gap:14px">' +
                    '<div><div class="form-label" style="margin-bottom:6px">Pemasukan</div><div class="chips-wrap" id="chips-masuk"></div></div>' +
                    '<div><div class="form-label" style="margin-bottom:6px">Pengeluaran</div><div class="chips-wrap" id="chips-keluar"></div></div>' +
                    '<div><div class="form-label" style="margin-bottom:6px">Dompet / Rekening</div><div class="chips-wrap" id="chips-sumber"></div></div>' +
                  '</div>' +
                  '<div style="margin-top:14px;text-align:right"><button type="button" class="btn btn-primary" id="pg-save-kat">Simpan Kategori</button></div>' +
                '</div>' +

                '<div class="card">' +
                  '<div class="card-head"><h2 class="card-title">4. Keamanan PIN (PropertiesService)</h2></div>' +
                  '<div class="form-grid-3">' +
                    '<div class="form-group"><label class="form-label" for="pin-lama">PIN Lama</label><input id="pin-lama" type="password" inputmode="numeric" maxlength="6" class="form-input tabular-nums" placeholder="••••••" /></div>' +
                    '<div class="form-group"><label class="form-label" for="pin-baru">PIN Baru (6 digit)</label><input id="pin-baru" type="password" inputmode="numeric" maxlength="6" class="form-input tabular-nums" placeholder="••••••" /></div>' +
                    '<div class="form-group"><label class="form-label" for="pin-konf">Konfirmasi PIN</label><input id="pin-konf" type="password" inputmode="numeric" maxlength="6" class="form-input tabular-nums" placeholder="••••••" /></div>' +
                  '</div>' +
                  '<div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;align-items:center;margin-top:14px">' +
                    '<button type="button" class="btn btn-danger" id="pg-cabut-sesi">' + global.Ikon('lock', 15) + '<span>Kunci &amp; Logout Semua Sesi</span></button>' +
                    '<button type="button" class="btn btn-primary" id="pg-ganti-pin">Simpan PIN Baru</button>' +
                  '</div>' +
                '</div>' +

                '<div class="card">' +
                  '<div class="card-head"><h2 class="card-title">5. Migrasi Database Lama (Dry-Run &amp; Delta-Sync)</h2></div>' +
                  '<p class="card-subtitle" style="margin-bottom:10px">Impor aman dari Google Sheets lama tanpa mengubah file sumber.</p>' +
                  '<div class="form-group"><label class="form-label" for="mig-url">URL atau ID Google Sheets Lama</label><input id="mig-url" type="text" class="form-input" placeholder="https://docs.google.com/spreadsheets/d/..." /></div>' +
                  '<div style="display:flex;gap:8px;margin-top:10px">' +
                    '<button type="button" class="btn btn-secondary" id="mig-pindai">Pindai (Dry-Run)</button>' +
                    '<button type="button" class="btn btn-primary" id="mig-jalankan">Jalankan Migrasi</button>' +
                  '</div>' +
                  '<div id="mig-hasil" style="margin-top:12px"></div>' +
                '</div>' +
              '</div>' +

              '<div class="sticky-report-col">' +
                '<div class="card">' +
                  '<div class="card-head">' +
                    '<select id="rep-ym" class="form-select" style="width:auto">' +
                      periodes.map(function (p) { return '<option value="' + p.ym + '" ' + (ymRep === p.ym ? 'selected' : '') + '>' + esc(p.label) + '</option>'; }).join('') +
                    '</select>' +
                    '<button type="button" class="btn btn-navy" id="rep-print-btn">' + global.Ikon('printer', 16) + '<span>Cetak / PDF</span></button>' +
                  '</div>' +
                  '<div class="report-paper-preview">' +
                    '<div style="font-size:11px;font-weight:700;color:var(--primary);letter-spacing:.06em">PRATINJAU LAPORAN BULANAN</div>' +
                    '<h3 style="margin:4px 0 10px;font-size:16px">Couple Finance — ' + esc(global.CFLogic.labelBulan(sum.ymAktif, false)) + '</h3>' +
                    '<div class="report-mini-grid-3">' +
                      '<div class="report-mini-box"><div class="card-subtitle">Pemasukan</div><b class="text-income tabular-nums">' + esc(global.CFLogic.formatIDR(sum.cf.pemasukan, { compact: true })) + '</b></div>' +
                      '<div class="report-mini-box"><div class="card-subtitle">Pengeluaran</div><b class="text-expense tabular-nums">' + esc(global.CFLogic.formatIDR(sum.cf.pengeluaran, { compact: true })) + '</b></div>' +
                      '<div class="report-mini-box"><div class="card-subtitle">Savings Rate</div><b class="text-primary-brand tabular-nums">' + esc(global.CFLogic.formatPct(sum.cf.savingsRate)) + '</b></div>' +
                    '</div>' +
                    '<div style="margin-top:12px;font-size:12.5px">Dana Darurat: <b>' + Math.round(sum.dd.pctTercapai) + '%</b> (' + esc(global.CFLogic.formatIDR(sum.dd.saldoTerkumpul, { compact: true })) + ')</div>' +
                    '<div style="margin-top:4px;font-size:12.5px">Portofolio DCA: <b>' + esc(global.CFLogic.formatIDR(sum.dca.grandNilaiPasar, { compact: true })) + '</b></div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>';

        ctx.nanti(function (root) {
          var rekapAktif = String(peng.AktifkanRekapBulanan).toUpperCase() === 'TRUE';
          $('#pg-rekap-toggle', root).onclick = function (e) {
            rekapAktif = !rekapAktif;
            e.currentTarget.classList.toggle('active', rekapAktif);
            e.currentTarget.setAttribute('aria-pressed', rekapAktif ? 'true' : 'false');
          };

          $('#pg-save-profil', root).onclick = function () {
            global.T('pengaturan.simpan', {
              NamaSuami: $('#pg-suami', root).value.trim() || 'Andi',
              NamaIstri: $('#pg-istri', root).value.trim() || 'Sari',
              EmailNotifikasi: $('#pg-email', root).value.trim(),
              AktifkanRekapBulanan: rekapAktif ? 'TRUE' : 'FALSE'
            }, { sesudah: [['auth.boot', {}], ['bundle.utama', {}]] }).then(function () {
              toast('Profil pasangan disimpan!', 'success');
              global.Router.muatUlang();
            }).catch(function (err) { toast(err.message, 'error'); });
          };

          function syncSliders() {
            var e = Number($('#sl-emas', root).value), s = Number($('#sl-saham', root).value), b = Number($('#sl-btc', root).value);
            $('#val-emas', root).textContent = e + '%';
            $('#val-saham', root).textContent = s + '%';
            $('#val-btc', root).textContent = b + '%';
            var tot = e + s + b;
            var badge = $('#pg-dca-sum-badge', root);
            badge.textContent = 'Total: ' + tot + '% ' + (tot === 100 ? 'Valid' : '(Harus 100%)');
            badge.className = 'badge tabular-nums ' + (tot === 100 ? 'badge-emerald' : 'badge-critical');
          }
          ['#sl-emas', '#sl-saham', '#sl-btc'].forEach(function (id) { $(id, root).oninput = syncSliders; });

          $('#pg-save-guardrail', root).onclick = function () {
            var e = Number($('#sl-emas', root).value), s = Number($('#sl-saham', root).value), b = Number($('#sl-btc', root).value);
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

          function renderChips(containerId, arr) {
            var el = $(containerId, root);
            el.innerHTML = arr.map(function (item, idx) {
              return '<span class="tag-chip">' + esc(item) + '<button type="button" class="chip-remove-btn" data-rm="' + idx + '">&times;</button></span>';
            }).join('') + '<input type="text" class="chip-add-input" placeholder="+ Tambah..." />';
            $$('[data-rm]', el).forEach(function (btn) {
              btn.onclick = function () { arr.splice(Number(btn.getAttribute('data-rm')), 1); renderChips(containerId, arr); };
            });
            var inp = $('.chip-add-input', el);
            inp.onkeydown = function (ev) {
              if (ev.key === 'Enter') {
                ev.preventDefault();
                var v = inp.value.trim();
                if (v && arr.indexOf(v) === -1) arr.push(v);
                renderChips(containerId, arr);
              }
            };
          }
          renderChips('#chips-masuk', katMasuk);
          renderChips('#chips-keluar', katKeluar);
          renderChips('#chips-sumber', sumberList);

          $('#pg-save-kat', root).onclick = function () {
            global.T('pengaturan.simpan', {
              DaftarKategoriPemasukan: JSON.stringify(katMasuk),
              DaftarKategoriPengeluaran: JSON.stringify(katKeluar),
              DaftarSumberDana: JSON.stringify(sumberList)
            }, { sesudah: [['bundle.utama', {}]] }).then(function () {
              toast('Kategori & sumber dana disimpan!', 'success');
            }).catch(function (err) { toast(err.message, 'error'); });
          };

          $('#pg-ganti-pin', root).onclick = function () {
            var pL = $('#pin-lama', root).value.trim(), pB = $('#pin-baru', root).value.trim(), pK = $('#pin-konf', root).value.trim();
            if (!/^\d{6}$/.test(pB)) return toast('PIN baru harus tepat 6 digit angka.', 'error');
            if (pB !== pK) return toast('Konfirmasi PIN baru tidak cocok.', 'error');
            global.T('auth.gantiPin', { pinLama: pL, pinBaru: pB }).then(function () {
              toast('PIN Keluarga berhasil diperbarui!', 'success');
              $('#pin-lama', root).value = ''; $('#pin-baru', root).value = ''; $('#pin-konf', root).value = '';
            }).catch(function (err) { toast(err.message, 'error'); });
          };

          $('#pg-cabut-sesi', root).onclick = function () {
            if (!confirm('Kunci dan keluarkan semua perangkat aktif?')) return;
            global.T('auth.cabutSemua', {}).then(function () {
              global.Sesi.keluar();
              tampilkanAuthView('Seluruh sesi telah dikunci.');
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

          $('#rep-ym', root).onchange = function (e) { global.Router.HST.repYm = e.target.value; global.Router.segarkanDiam(); };
          $('#rep-print-btn', root).onclick = function () { cetakLaporanBulananA4(bundle, $('#rep-ym', root).value); };
        });
      });
    }
  });

  // ============================================================================
  // INISIALISASI GLOBAL & EVENT BINDING
  // ============================================================================
  function ikatGlobalEvents() {
    isiSlotIkon(document);

    // Theme toggles
    ['#auth-theme-toggle', '#btn-theme-toggle'].forEach(function (id) {
      var b = $(id);
      if (b) b.onclick = toggleTheme;
    });

    // Auth profile cards
    if ($('#btn-profile-suami')) $('#btn-profile-suami').onclick = function () { pilihProfilAuth('Suami'); };
    if ($('#btn-profile-istri')) $('#btn-profile-istri').onclick = function () { pilihProfilAuth('Istri'); };

    // 6-digit PIN inputs auto-advance, backspace, & paste
    var pins = ambilPinInputs();
    pins.forEach(function (inp, idx) {
      inp.addEventListener('input', function () {
        inp.value = inp.value.replace(/\D/g, '').slice(-1);
        inp.classList.toggle('filled', !!inp.value);
        if (inp.value && idx < pins.length - 1) pins[idx + 1].focus();
      });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Backspace' && !inp.value && idx > 0) pins[idx - 1].focus();
      });
      inp.addEventListener('paste', function (e) {
        var txt = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '');
        if (txt.length === 6) {
          e.preventDefault();
          pins.forEach(function (p, i) { p.value = txt[i] || ''; p.classList.toggle('filled', !!p.value); });
          pins[5].focus();
        }
      });
    });

    // Auth Form Submit (1-call login!)
    var pinForm = $('#pin-form');
    if (pinForm) {
      pinForm.onsubmit = function (e) {
        e.preventDefault();
        var pin = nilaiPin();
        if (pin.length !== 6) return toast('Masukkan 6 digit PIN keamanan.', 'warning');
        var btn = $('#pin-submit-btn');
        var lbl = $('#pin-submit-label');
        btn.disabled = true; lbl.textContent = 'Memverifikasi...';
        $('#pin-error-banner').classList.add('hidden');

        global.Sesi.masuk(selectedProfile, pin).then(function (boot) {
          btn.disabled = false; lbl.textContent = 'Masuk ke Dashboard';
          masukKeShell(boot);
          toast('Selamat datang, ' + ((boot && boot.me && boot.me.nama) || selectedProfile) + '!', 'success');
        }).catch(function (err) {
          btn.disabled = false; lbl.textContent = 'Masuk ke Dashboard';
          bersihkanPin();
          if (err.fields && err.fields.sisaDetik) tampilkanCooldown(err.fields.sisaDetik);
          var errEl = $('#pin-error-banner');
          errEl.innerHTML = '<span class="alert-icon">' + global.Ikon('alert', 16) + '</span><p class="alert-text">' + esc(err.message) + '</p>';
          errEl.classList.remove('hidden');
        });
      };
    }

    // Router active nav highlight
    global.Router.onNavigate = function (id) {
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

    // Lock app buttons
    ['#btn-lock-app', '#menu-btn-lock'].forEach(function (id) {
      var b = $(id);
      if (b) b.onclick = function () {
        global.Sesi.keluar();
        tampilkanAuthView();
        toast('Aplikasi dikunci.', 'info');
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

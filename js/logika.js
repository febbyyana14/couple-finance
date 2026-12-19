/**
 * ============================================================================
 * Couple Finance v1.1.0 — logika.js
 * Mesin Perhitungan Keuangan Murni (Arus Kas, Dana Darurat, DCA MAC & Guardrail)
 * + Mode Demo Interaktif berbasis sessionStorage
 * ============================================================================
 */
(function (global) {
  'use strict';

  var NAMA_BULAN = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  var NAMA_BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  var PALET_KATEGORI = ['#006948', '#3B82F6', '#F59E0B', '#8B5CF6', '#EC4899', '#14B8A6', '#64748B', '#F97316'];

  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }

  function round8(v) {
    return Math.round(num(v) * 1e8) / 1e8;
  }

  function round4(v) {
    return Math.round(num(v) * 1e4) / 1e4;
  }

  function formatIDR(n, opts) {
    opts = opts || {};
    var v = Math.round(num(n));
    var abs = Math.abs(v);
    if (opts.compact) {
      var prefixC = v < 0 ? '-' : (opts.signed && v > 0 ? '+' : '');
      if (abs >= 1e9) return prefixC + 'Rp ' + (abs / 1e9).toFixed(1).replace('.', ',') + ' M';
      if (abs >= 1e6) return prefixC + 'Rp ' + (abs / 1e6).toFixed(1).replace('.', ',') + ' jt';
      if (abs >= 1e3) return prefixC + 'Rp ' + Math.round(abs / 1e3) + ' rb';
    }
    var formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    var prefix = v < 0 ? '-Rp ' : (opts.signed && v > 0 ? '+Rp ' : 'Rp ');
    return prefix + formatted;
  }

  function formatPct(n, digits) {
    var d = digits === undefined ? 1 : digits;
    var val = num(n);
    return val.toFixed(d) + '%';
  }

  function formatUnit(aset, unit) {
    var u = num(unit);
    if (aset === 'BTC') return u.toFixed(8) + ' BTC';
    if (aset === 'Saham') {
      var lotStr = Number.isInteger(u) ? String(u) : String(round4(u));
      var lbr = Math.round(u * 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      return lotStr + ' Lot (' + lbr + ' lbr)';
    }
    return u.toFixed(4) + ' gr';
  }

  function unitEfektif(aset, jumlahUnit) {
    var u = num(jumlahUnit);
    if (aset === 'Saham') return u * 100;
    if (aset === 'BTC') return round8(u);
    return round4(u);
  }

  function hitungNominalDCA(aset, aksi, jumlahUnit, hargaSatuan, biayaAdmin) {
    var ef = unitEfektif(aset, jumlahUnit);
    var gross = ef * num(hargaSatuan);
    var fee = num(biayaAdmin);
    if (aksi === 'Jual') return Math.round(gross - fee);
    return Math.round(gross + fee);
  }

  function labelBulan(ym, pendek) {
    if (!ym || ym.length < 7) return ym || '-';
    var parts = ym.split('-');
    var y = parts[0];
    var mIdx = parseInt(parts[1], 10) - 1;
    var nama = (pendek ? NAMA_BULAN_PENDEK : NAMA_BULAN)[mIdx] || parts[1];
    return pendek ? nama : (nama + ' ' + y);
  }

  function daftarPeriode(arusKas) {
    var map = {};
    var now = new Date();
    var ymNow = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
    map[ymNow] = 1;
    (arusKas || []).forEach(function (r) {
      var t = String(r.Tanggal || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(t)) map[t] = 1;
    });
    return Object.keys(map).sort().reverse().map(function (ym) {
      return { ym: ym, label: labelBulan(ym, false) };
    });
  }

  function rataPengeluaranBulanan(arusKas) {
    var byMonth = {};
    (arusKas || []).forEach(function (r) {
      if (r.Tipe !== 'Pengeluaran') return;
      var ym = String(r.Tanggal || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) return;
      if (!byMonth[ym]) byMonth[ym] = { wajib: 0, total: 0 };
      var nom = num(r.Nominal);
      byMonth[ym].total += nom;
      if (r.SifatPengeluaran === 'Wajib/Tetap') byMonth[ym].wajib += nom;
    });
    var months = Object.keys(byMonth).sort().reverse().slice(0, 6);
    if (!months.length) return { rataWajib: 0, rataTotal: 0 };
    var sumW = 0, sumT = 0;
    months.forEach(function (m) { sumW += byMonth[m].wajib; sumT += byMonth[m].total; });
    return {
      rataWajib: Math.round(sumW / months.length),
      rataTotal: Math.round(sumT / months.length)
    };
  }

  function hitungArusKas(arusKas, filter) {
    filter = filter || {};
    var list = (arusKas || []).slice().sort(function (a, b) {
      return String(b.Tanggal || '').localeCompare(String(a.Tanggal || '')) ||
        String(b.CreatedAt || '').localeCompare(String(a.CreatedAt || ''));
    });

    // Hitung metrik periode (berdasarkan bulan ym yang dipilih, atau semua jika ym === 'ALL')
    var ymTarget = filter.ym || '';
    var barisPeriode = ymTarget && ymTarget !== 'ALL'
      ? list.filter(function (r) { return String(r.Tanggal || '').slice(0, 7) === ymTarget; })
      : list;

    var pemasukan = 0, pengeluaran = 0, pengeluaranWajib = 0, pengeluaranGayaHidup = 0;
    var totalTransfer = 0, totalReimburse = 0, totalPenyesuaian = 0;
    var mapKat = {};

    barisPeriode.forEach(function (r) {
      var nom = num(r.Nominal);
      if (r.Tipe === 'Pemasukan') {
        pemasukan += nom;
      } else if (r.Tipe === 'Pengeluaran') {
        pengeluaran += nom;
        if (r.SifatPengeluaran === 'Wajib/Tetap') pengeluaranWajib += nom;
        else pengeluaranGayaHidup += nom;
        var kat = r.Kategori || 'Lainnya';
        mapKat[kat] = (mapKat[kat] || 0) + nom;
      } else if (r.Tipe === 'Transfer') {
        totalTransfer += nom;
      } else if (r.Tipe === 'Reimburse') {
        totalReimburse += nom;
      } else if (r.Tipe === 'Penyesuaian') {
        totalPenyesuaian += (r.SifatPengeluaran === 'Kurang' ? -nom : nom);
      }
    });

    var netCashflow = pemasukan - pengeluaran;
    var savingsRate = pemasukan > 0 ? ((netCashflow / pemasukan) * 100) : 0;

    var perKategori = Object.keys(mapKat).map(function (k, idx) {
      var v = mapKat[k];
      return {
        kategori: k,
        nominal: v,
        pct: pengeluaran > 0 ? (v / pengeluaran) * 100 : 0,
        warna: PALET_KATEGORI[idx % PALET_KATEGORI.length]
      };
    }).sort(function (a, b) { return b.nominal - a.nominal; });

    // Tren 6 bulan terakhir (mengecualikan Transfer & Reimburse)
    var refYm = ymTarget && ymTarget !== 'ALL' ? ymTarget : (daftarPeriode(list)[0] || {}).ym;
    var tren6Bulan = [];
    if (refYm) {
      var parts = refYm.split('-');
      var baseDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, 1);
      for (var i = 5; i >= 0; i--) {
        var d = new Date(baseDate.getFullYear(), baseDate.getMonth() - i, 1);
        var mKey = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
        var mMasuk = 0, mKeluar = 0;
        list.forEach(function (r) {
          if (String(r.Tanggal || '').slice(0, 7) !== mKey) return;
          if (r.Tipe === 'Pemasukan') mMasuk += num(r.Nominal);
          else if (r.Tipe === 'Pengeluaran') mKeluar += num(r.Nominal);
        });
        tren6Bulan.push({ ym: mKey, label: labelBulan(mKey, true), masuk: mMasuk, keluar: mKeluar });
      }
    }

    // Terapkan filter tabel UI
    var qText = String(filter.q || '').trim().toLowerCase();
    var rows = barisPeriode.filter(function (r) {
      if (filter.tipe && filter.tipe !== 'Semua' && r.Tipe !== filter.tipe) return false;
      if (filter.sifat && filter.sifat !== 'Semua' && r.SifatPengeluaran !== filter.sifat) return false;
      if (filter.pelaku && filter.pelaku !== 'Semua' && r.Pelaku !== filter.pelaku) return false;
      if (qText) {
        var hay = [r.Kategori, r.Catatan, r.SumberDana, r.DompetTujuan, r.Pelaku, r.Tipe].join(' ').toLowerCase();
        if (hay.indexOf(qText) === -1) return false;
      }
      return true;
    });

    var rata = rataPengeluaranBulanan(list);
    return {
      rows: rows,
      pemasukan: pemasukan,
      pengeluaran: pengeluaran,
      pengeluaranWajib: pengeluaranWajib,
      pengeluaranGayaHidup: pengeluaranGayaHidup,
      totalTransfer: totalTransfer,
      totalReimburse: totalReimburse,
      netCashflow: netCashflow,
      savingsRate: savingsRate,
      perKategori: perKategori,
      tren6Bulan: tren6Bulan,
      rataWajibBulanan: rata.rataWajib,
      rataTotalBulanan: rata.rataTotal
    };
  }

  function hitungDanaDarurat(danaDarurat, arusKas, pengaturan) {
    pengaturan = pengaturan || {};
    var rows = (danaDarurat || []).slice().sort(function (a, b) {
      return String(b.Tanggal || '').localeCompare(String(a.Tanggal || '')) ||
        String(b.CreatedAt || '').localeCompare(String(a.CreatedAt || ''));
    });

    var saldoTerkumpul = 0;
    var byInstrumen = {};
    rows.forEach(function (r) {
      var nom = num(r.Nominal);
      var inst = r.Instrumen || 'Lainnya';
      if (r.Tipe === 'Setor') {
        saldoTerkumpul += nom;
        byInstrumen[inst] = (byInstrumen[inst] || 0) + nom;
      } else if (r.Tipe === 'Tarik') {
        saldoTerkumpul -= nom;
        byInstrumen[inst] = (byInstrumen[inst] || 0) - nom;
      }
    });
    if (saldoTerkumpul < 0) saldoTerkumpul = 0;

    var basis = pengaturan.BasisHitungDarurat || 'Wajib';
    var kelipatan = Math.max(1, num(pengaturan.TargetKelipatanDarurat || 6));
    var patokanManual = num(pengaturan.NominalPatokanDarurat || 10000000);
    var rata = rataPengeluaranBulanan(arusKas);

    var rataBulananDipakai = patokanManual;
    if (basis === 'Wajib') rataBulananDipakai = rata.rataWajib > 0 ? rata.rataWajib : patokanManual;
    else if (basis === 'Semua') rataBulananDipakai = rata.rataTotal > 0 ? rata.rataTotal : patokanManual;

    var targetDarurat = Math.round(rataBulananDipakai * kelipatan);
    var kekurangan = Math.max(0, targetDarurat - saldoTerkumpul);
    var pctTercapai = targetDarurat > 0 ? Math.min(100, (saldoTerkumpul / targetDarurat) * 100) : 0;

    var statusLabel = pctTercapai >= 100
      ? 'Target Tercapai — Likuiditas Keluarga Sangat Aman'
      : (pctTercapai >= 50
        ? 'On Track — ' + Math.round(pctTercapai) + '% dari target ' + kelipatan + 'x ' + (basis === 'Wajib' ? 'pengeluaran wajib' : (basis === 'Semua' ? 'total pengeluaran' : 'patokan manual'))
        : 'Perlu Ditingkatkan — Fokus sisihkan rutin bulanan');

    var sebaranInstrumen = Object.keys(byInstrumen).filter(function (k) { return byInstrumen[k] > 0; }).map(function (k, idx) {
      var val = byInstrumen[k];
      return {
        instrumen: k,
        nominal: val,
        pct: saldoTerkumpul > 0 ? (val / saldoTerkumpul) * 100 : 0,
        warna: PALET_KATEGORI[idx % PALET_KATEGORI.length]
      };
    }).sort(function (a, b) { return b.nominal - a.nominal; });

    return {
      rows: rows,
      saldoTerkumpul: saldoTerkumpul,
      basis: basis,
      kelipatan: kelipatan,
      rataBulananDipakai: rataBulananDipakai,
      targetDarurat: targetDarurat,
      kekurangan: kekurangan,
      pctTercapai: pctTercapai,
      statusLabel: statusLabel,
      sebaranInstrumen: sebaranInstrumen
    };
  }

  function hitungPortofolioDCA(portofolioDCA, hargaPasar, pengaturan, filterAset) {
    pengaturan = pengaturan || {};
    var hargaMap = {};
    (hargaPasar || []).forEach(function (h) {
      var k = String(h.Aset || '') + '_' + String(h.Ticker || '').toUpperCase();
      hargaMap[k] = h;
    });

    // Proses kronologis terurut dari tanggal terlama agar MAC akurat
    var kronologis = (portofolioDCA || []).slice().sort(function (a, b) {
      return String(a.Tanggal || '').localeCompare(String(b.Tanggal || '')) ||
        String(a.CreatedAt || '').localeCompare(String(b.CreatedAt || ''));
    });

    var pos = {};
    kronologis.forEach(function (tx) {
      var aset = tx.Aset || 'Saham';
      var ticker = String(tx.Ticker || '').toUpperCase();
      var k = aset + '_' + ticker;
      if (!pos[k]) {
        pos[k] = {
          aset: aset,
          ticker: ticker,
          unitAktif: 0,
          unitEfektifAktif: 0,
          modalAktif: 0,
          mac: 0,
          realizedPL: 0
        };
      }
      var p = pos[k];
      var jumlah = num(tx.JumlahUnit);
      var ef = unitEfektif(aset, jumlah);
      var harga = num(tx.HargaSatuan);
      var fee = num(tx.BiayaAdmin);

      if (tx.Aksi === 'Beli') {
        var totalBeli = num(tx.TotalNominal) || Math.round(ef * harga + fee);
        p.modalAktif += totalBeli;
        p.unitAktif = aset === 'BTC' ? round8(p.unitAktif + jumlah) : round4(p.unitAktif + jumlah);
        p.unitEfektifAktif = aset === 'BTC' ? round8(p.unitEfektifAktif + ef) : round4(p.unitEfektifAktif + ef);
        p.mac = p.unitEfektifAktif > 0 ? (p.modalAktif / p.unitEfektifAktif) : 0;
      } else if (tx.Aksi === 'Jual') {
        var proceeds = num(tx.TotalNominal) || Math.round(ef * harga - fee);
        var costBasis = ef * p.mac;
        p.realizedPL += (proceeds - costBasis);
        p.modalAktif = Math.max(0, p.modalAktif - costBasis);
        p.unitAktif = aset === 'BTC' ? Math.max(0, round8(p.unitAktif - jumlah)) : Math.max(0, round4(p.unitAktif - jumlah));
        p.unitEfektifAktif = aset === 'BTC' ? Math.max(0, round8(p.unitEfektifAktif - ef)) : Math.max(0, round4(p.unitEfektifAktif - ef));
        if (p.unitEfektifAktif <= 1e-9) {
          p.unitAktif = 0; p.unitEfektifAktif = 0; p.modalAktif = 0; p.mac = 0;
        }
      }
    });

    var batasHariStale = Math.max(1, num(pengaturan.BatasHariHargaStale || 7));
    var nowMs = Date.now();
    var staleCount = 0;
    var unavailableCount = 0;

    var holdingsAll = Object.keys(pos).map(function (k) {
      var p = pos[k];
      var hp = hargaMap[k] || null;
      var rawHarga = hp ? num(hp.HargaTerkini) : 0;
      var hasHarga = Boolean(hp && rawHarga > 0);
      var isCostFallback = !hasHarga;
      var hargaTerkini = hasHarga ? rawHarga : p.mac;

      var priceStatus = 'Fresh';
      var priceNote = 'Harga pasar aktual';
      if (!hasHarga) {
        priceStatus = 'Unavailable';
        priceNote = 'Estimasi biaya perolehan (MAC) — harga pasar belum tersedia';
        if (p.unitEfektifAktif > 0) unavailableCount++;
      } else {
        var syncStr = String(hp.LastPriceSync || '').trim();
        var syncMs = syncStr ? Date.parse(syncStr.replace(' ', 'T')) : NaN;
        if (!syncStr || isNaN(syncMs) || ((nowMs - syncMs) / 86400000) > batasHariStale) {
          priceStatus = 'Stale';
          priceNote = 'Harga kedaluwarsa (> ' + batasHariStale + ' hari) — segera perbarui';
          if (p.unitEfektifAktif > 0) staleCount++;
        }
      }

      var nilaiPasar = Math.round(p.unitEfektifAktif * hargaTerkini);
      var unrealizedPL = isCostFallback ? 0 : (nilaiPasar - p.modalAktif);
      var unrealizedPct = (!isCostFallback && p.modalAktif > 0) ? (unrealizedPL / p.modalAktif) * 100 : 0;
      return {
        aset: p.aset,
        ticker: p.ticker,
        namaAset: (hp && hp.NamaAset) || p.ticker,
        unitAktif: p.unitAktif,
        unitEfektifAktif: p.unitEfektifAktif,
        mac: p.mac,
        modalAktif: Math.round(p.modalAktif),
        hargaTerkini: hargaTerkini,
        isCostFallback: isCostFallback,
        priceStatus: priceStatus,
        priceNote: priceNote,
        sumberHarga: (hp && hp.SumberHarga) || 'Manual',
        lastPriceSync: (hp && hp.LastPriceSync) || '',
        nilaiPasar: nilaiPasar,
        unrealizedPL: Math.round(unrealizedPL),
        unrealizedPct: unrealizedPct,
        realizedPL: Math.round(p.realizedPL)
      };
    }).filter(function (h) { return h.unitEfektifAktif > 0 || Math.abs(h.realizedPL) > 0; });

    // Hitung alokasi & guardrail dari SELURUH aset aktif (tidak terpengaruh tab filter)
    var nilaiPerAset = { Emas: 0, Saham: 0, BTC: 0 };
    var grandNilai = 0, grandModal = 0, grandUnrealized = 0, grandRealized = 0;
    holdingsAll.forEach(function (h) {
      nilaiPerAset[h.aset] = (nilaiPerAset[h.aset] || 0) + h.nilaiPasar;
      grandNilai += h.nilaiPasar;
      grandModal += h.modalAktif;
      grandUnrealized += h.unrealizedPL;
      grandRealized += h.realizedPL;
    });

    var targetEmas = num(pengaturan.TargetAlokasiEmasPct || 30);
    var targetSaham = num(pengaturan.TargetAlokasiSahamPct || 50);
    var targetBtc = num(pengaturan.TargetAlokasiBtcPct || 20);
    var batasMaksBtc = num(pengaturan.BatasMaksBtcPct || 25);

    var alokasi = [
      { aset: 'Emas', label: 'Emas', nilai: nilaiPerAset.Emas, targetPct: targetEmas, warna: '#F59E0B' },
      { aset: 'Saham', label: 'Saham', nilai: nilaiPerAset.Saham, targetPct: targetSaham, warna: '#3B82F6' },
      { aset: 'BTC', label: 'Bitcoin (BTC)', nilai: nilaiPerAset.BTC, targetPct: targetBtc, warna: '#F97316' }
    ].map(function (a) {
      a.aktualPct = grandNilai > 0 ? (a.nilai / grandNilai) * 100 : 0;
      a.deviasiPct = a.aktualPct - a.targetPct;
      var batas = a.aset === 'BTC' ? batasMaksBtc : (a.targetPct + 10);
      a.overweight = grandNilai > 0 && a.aktualPct > batas;
      a.batasPct = batas;
      return a;
    });

    var pelanggaran = alokasi.filter(function (a) { return a.overweight; }).map(function (a) {
      return {
        aset: a.aset,
        aktualPct: a.aktualPct,
        batasPct: a.batasPct,
        selisihPct: a.aktualPct - a.targetPct,
        pesan: 'Porsi ' + a.aset + ' saat ini ' + a.aktualPct.toFixed(1) + '% melewati batas maksimal ' + a.batasPct + '%. Pertimbangkan mengalihkan DCA bulan ini ke aset lain.'
      };
    });

    var holdings = filterAset && filterAset !== 'Semua'
      ? holdingsAll.filter(function (h) { return h.aset === filterAset; })
      : holdingsAll;

    var subNilai = 0, subModal = 0, subUnreal = 0, subReal = 0;
    holdings.forEach(function (h) {
      subNilai += h.nilaiPasar; subModal += h.modalAktif; subUnreal += h.unrealizedPL; subReal += h.realizedPL;
    });

    var riwayat = kronologis.slice().reverse().filter(function (tx) {
      return !filterAset || filterAset === 'Semua' || tx.Aset === filterAset;
    });

    return {
      holdings: holdings,
      holdingsAll: holdingsAll,
      totalModalAktif: subModal,
      totalNilaiPasar: subNilai,
      totalUnrealizedPL: subUnreal,
      totalUnrealizedPct: subModal > 0 ? (subUnreal / subModal) * 100 : 0,
      totalRealizedPL: subReal,
      grandNilaiPasar: grandNilai,
      alokasi: alokasi,
      guardrail: {
        aman: pelanggaran.length === 0,
        pelanggaran: pelanggaran,
        rekomendasiTeks: pelanggaran.length ? pelanggaran[0].pesan : 'Proporsi aset DCA sesuai dengan kesepakatan pasangan.'
      },
      priceAlerts: {
        staleCount: staleCount,
        unavailableCount: unavailableCount,
        hasWarnings: (staleCount + unavailableCount) > 0
      },
      riwayat: riwayat
    };
  }

  /**
   * Menghitung saldo aktual masing-masing dompet kas secara akurat.
   * Bucket virtual tujuan ('Dana Darurat', 'Investasi DCA') dikecualikan dari Total Saldo Kas
   * agar pemindahan dana dari kas ke Dana Darurat/DCA tidak menyebabkan double-counting Total Wealth.
   */
  function hitungSaldoDompet(arusKas, pengaturan) {
    pengaturan = pengaturan || {};
    var virtualBuckets = { 'dana darurat': 1, 'investasi dca': 1 };
    var saldoAwalMap = {};
    var rawAwal = pengaturan.SaldoAwalDompet;
    if (typeof rawAwal === 'object' && rawAwal !== null) {
      saldoAwalMap = rawAwal;
    } else if (typeof rawAwal === 'string' && rawAwal.trim()) {
      try { saldoAwalMap = JSON.parse(rawAwal); } catch (e) { saldoAwalMap = {}; }
    }

    var daftar = Array.isArray(pengaturan.DaftarSumberDana) ? pengaturan.DaftarSumberDana : [];
    var dompetMap = {};
    function ensureDompet(nama) {
      var k = String(nama || '').trim();
      if (!k || virtualBuckets[k.toLowerCase()]) return null;
      if (!dompetMap[k]) {
        dompetMap[k] = {
          dompet: k,
          saldoAwal: num(saldoAwalMap[k] || 0),
          pemasukan: 0,
          pengeluaran: 0,
          transferMasuk: 0,
          transferKeluar: 0,
          reimburse: 0,
          penyesuaian: 0,
          saldoAkhir: num(saldoAwalMap[k] || 0)
        };
      }
      return dompetMap[k];
    }

    daftar.forEach(ensureDompet);
    Object.keys(saldoAwalMap).forEach(ensureDompet);

    (arusKas || []).forEach(function (r) {
      var nom = num(r.Nominal);
      var dAsal = ensureDompet(r.SumberDana);
      if (r.Tipe === 'Pemasukan' && dAsal) {
        dAsal.pemasukan += nom;
      } else if (r.Tipe === 'Pengeluaran' && dAsal) {
        dAsal.pengeluaran += nom;
      } else if (r.Tipe === 'Reimburse' && dAsal) {
        dAsal.reimburse += nom;
      } else if (r.Tipe === 'Penyesuaian' && dAsal) {
        dAsal.penyesuaian += (r.SifatPengeluaran === 'Kurang' ? -nom : nom);
      } else if (r.Tipe === 'Transfer') {
        if (dAsal) dAsal.transferKeluar += nom;
        var dTujuan = ensureDompet(r.DompetTujuan);
        if (dTujuan) dTujuan.transferMasuk += nom;
      }
    });

    var totalSaldoKas = 0;
    var list = Object.keys(dompetMap).map(function (k) {
      var d = dompetMap[k];
      d.saldoAkhir = Math.round(
        d.saldoAwal + d.pemasukan - d.pengeluaran + d.transferMasuk - d.transferKeluar + d.reimburse + d.penyesuaian
      );
      totalSaldoKas += d.saldoAkhir;
      return d;
    });

    return {
      totalSaldoKas: Math.round(totalSaldoKas),
      perDompet: list
    };
  }

  function hitungDividenSaham(dividenList, dcaHoldings, filter) {
    dividenList = Array.isArray(dividenList) ? dividenList : [];
    dcaHoldings = Array.isArray(dcaHoldings) ? dcaHoldings : [];
    filter = filter || {};

    var fTahun = String(filter.tahun || 'Semua');
    var fBulan = String(filter.bulan || 'Semua');
    var fTicker = String(filter.ticker || 'Semua').toUpperCase();
    var fStatus = String(filter.status || 'Semua');
    var fQ = String(filter.q || '').trim().toLowerCase();

    var totalBruto = 0, totalPajak = 0, totalBersih = 0, totalDireinvestasikan = 0, totalSisa = 0;
    var mapTahun = {}, mapBulan = {}, mapTicker = {};

    var modalByTicker = {};
    dcaHoldings.forEach(function (h) {
      if (h.aset === 'Saham') modalByTicker[h.ticker] = (modalByTicker[h.ticker] || 0) + num(h.modalAktif);
    });

    var filtered = [];
    dividenList.forEach(function (d) {
      var tgl = String(d.Tanggal || '');
      var thn = tgl.slice(0, 4);
      var bln = tgl.slice(0, 7);
      var tick = String(d.Ticker || '').toUpperCase();

      if (fTahun !== 'Semua' && thn !== fTahun) return;
      if (fBulan !== 'Semua' && bln !== fBulan) return;
      if (fTicker !== 'SEMUA' && tick !== fTicker) return;
      if (fStatus !== 'Semua' && d.Status !== fStatus) return;
      if (fQ) {
        var hay = (d.ID + ' ' + tick + ' ' + (d.NamaSaham || '') + ' ' + (d.Catatan || '') + ' ' + (d.DompetTujuan || '')).toLowerCase();
        if (hay.indexOf(fQ) === -1) return;
      }

      var bruto = num(d.DividenBruto);
      var pajak = num(d.Pajak);
      var bersih = num(d.DividenBersih);
      var reinv = num(d.DanaDireinvestasikan);
      var sisa = Math.max(0, bersih - reinv);

      totalBruto += bruto;
      totalPajak += pajak;
      totalBersih += bersih;
      totalDireinvestasikan += reinv;
      totalSisa += sisa;

      if (thn) {
        if (!mapTahun[thn]) mapTahun[thn] = { tahun: thn, bersih: 0, reinv: 0, kas: 0 };
        mapTahun[thn].bersih += bersih;
        mapTahun[thn].reinv += reinv;
        mapTahun[thn].kas += sisa;
      }
      if (bln) {
        if (!mapBulan[bln]) mapBulan[bln] = { ym: bln, label: labelBulan(bln, true), bersih: 0, reinv: 0 };
        mapBulan[bln].bersih += bersih;
        mapBulan[bln].reinv += reinv;
      }
      if (tick) {
        if (!mapTicker[tick]) mapTicker[tick] = { ticker: tick, nama: d.NamaSaham || tick, bersih: 0, reinv: 0, sisa: 0, count: 0 };
        mapTicker[tick].bersih += bersih;
        mapTicker[tick].reinv += reinv;
        mapTicker[tick].sisa += sisa;
        mapTicker[tick].count += 1;
      }

      filtered.push(d);
    });

    var perTahun = Object.keys(mapTahun).sort().map(function (k, idx, arr) {
      var cur = mapTahun[k];
      var prev = idx > 0 ? mapTahun[arr[idx - 1]] : null;
      cur.growthPct = (prev && prev.bersih > 0) ? ((cur.bersih - prev.bersih) / prev.bersih) * 100 : null;
      return cur;
    });

    var perBulan = Object.keys(mapBulan).sort().slice(-12).map(function (k) { return mapBulan[k]; });

    var perTicker = Object.keys(mapTicker).map(function (k) {
      var t = mapTicker[k];
      var modal = modalByTicker[k] || 0;
      t.yieldOnCost = modal > 0 ? (t.bersih / modal) * 100 : null;
      return t;
    }).sort(function (a, b) { return b.bersih - a.bersih; });

    var totalModalSaham = Object.keys(modalByTicker).reduce(function (acc, k) { return acc + modalByTicker[k]; }, 0);
    var portfolioYieldOnCost = totalModalSaham > 0 ? (totalBersih / totalModalSaham) * 100 : null;
    var reinvestPct = totalBersih > 0 ? (totalDireinvestasikan / totalBersih) * 100 : 0;

    return {
      totalBruto: Math.round(totalBruto),
      totalPajak: Math.round(totalPajak),
      totalBersih: Math.round(totalBersih),
      totalDireinvestasikan: Math.round(totalDireinvestasikan),
      totalSisa: Math.round(totalSisa),
      reinvestPct: reinvestPct,
      portfolioYieldOnCost: portfolioYieldOnCost,
      perTahun: perTahun,
      perBulan: perBulan,
      perTicker: perTicker,
      rows: filtered
    };
  }

  /**
   * Menghitung Financial Health Score (0-100) dengan formula transparan:
   * - Savings Rate (40 poin): penuh di >= 20%
   * - Emergency Fund Coverage (40 poin): penuh di >= 100% target
   * - DCA Guardrail Compliance (20 poin): penuh jika tidak ada aset overweight
   * Mengembalikan 'Data Belum Cukup' bila belum ada data pemasukan/pengeluaran/aset.
   */
  function hitungFinancialHealth(cf, dd, dca, hasAnyData) {
    if (!hasAnyData) {
      return {
        skor: null,
        status: 'Data Belum Cukup',
        alasan: ['Belum ada data pemasukan, pengeluaran, atau aset yang cukup untuk dinilai.'],
        rincian: { savingsPts: 0, daruratPts: 0, guardrailPts: 0 }
      };
    }

    var sr = Math.max(0, num(cf && cf.savingsRate));
    var savingsPts = Math.round(Math.min(40, (sr / 20) * 40));
    var ddPct = Math.max(0, num(dd && dd.pctTercapai));
    var daruratPts = Math.round(Math.min(40, (ddPct / 100) * 40));
    var pelanggaranCount = (dca && dca.guardrail && Array.isArray(dca.guardrail.pelanggaran)) ? dca.guardrail.pelanggaran.length : 0;
    var guardrailPts = pelanggaranCount === 0 ? 20 : (pelanggaranCount === 1 ? 10 : 0);

    var skor = Math.min(100, savingsPts + daruratPts + guardrailPts);
    var status = skor >= 80 ? 'Sangat Baik' : (skor >= 60 ? 'Sehat' : (skor >= 40 ? 'Perlu Perhatian' : 'Kritis'));

    var alasan = [
      'Savings Rate ' + sr.toFixed(1) + '% (' + savingsPts + '/40 poin)',
      'Dana Darurat ' + Math.round(ddPct) + '% (' + daruratPts + '/40 poin)',
      pelanggaranCount === 0 ? 'Guardrail DCA patuh (20/20 poin)' : (pelanggaranCount + ' aset melewati guardrail (' + guardrailPts + '/20 poin)')
    ];

    return {
      skor: skor,
      status: status,
      alasan: alasan,
      rincian: { savingsPts: savingsPts, daruratPts: daruratPts, guardrailPts: guardrailPts }
    };
  }

  function hitungRingkasanGlobal(bundle, ym) {
    bundle = bundle || {};
    var periodes = daftarPeriode(bundle.arusKas);
    var ymAktif = ym || (periodes[0] ? periodes[0].ym : '');
    var cf = hitungArusKas(bundle.arusKas, { ym: ymAktif });
    var dd = hitungDanaDarurat(bundle.danaDarurat, bundle.arusKas, bundle.pengaturan);
    var dca = hitungPortofolioDCA(bundle.portofolioDCA, bundle.hargaPasar, bundle.pengaturan, 'Semua');
    var dompet = hitungSaldoDompet(bundle.arusKas, bundle.pengaturan);

    var kasKumulatif = dompet.totalSaldoKas;
    var totalKekayaan = Math.round(kasKumulatif + dd.saldoTerkumpul + dca.grandNilaiPasar);

    var hasAnyData = (bundle.arusKas && bundle.arusKas.length > 0) ||
      (bundle.danaDarurat && bundle.danaDarurat.length > 0) ||
      (bundle.portofolioDCA && bundle.portofolioDCA.length > 0);
    var health = hitungFinancialHealth(cf, dd, dca, hasAnyData);

    // Aktivitas terbaru gabungan 3 modul
    var gabung = [];
    (bundle.arusKas || []).forEach(function (r) {
      gabung.push({
        modul: 'aruskas',
        tanggal: r.Tanggal,
        createdAt: r.CreatedAt || r.Tanggal,
        judul: r.Catatan || r.Kategori,
        sub: r.Kategori + ' • ' + r.Tipe,
        pelaku: r.Pelaku || 'Bersama',
        nominal: r.Tipe === 'Pengeluaran' ? -num(r.Nominal) : num(r.Nominal),
        tipe: r.Tipe
      });
    });
    (bundle.danaDarurat || []).forEach(function (r) {
      gabung.push({
        modul: 'darurat',
        tanggal: r.Tanggal,
        createdAt: r.CreatedAt || r.Tanggal,
        judul: (r.Tipe === 'Setor' ? 'Setor ' : 'Tarik ') + 'Dana Darurat',
        sub: r.Instrumen || 'Dana Darurat',
        pelaku: r.Pelaku || 'Bersama',
        nominal: r.Tipe === 'Tarik' ? -num(r.Nominal) : num(r.Nominal),
        tipe: r.Tipe
      });
    });
    (bundle.portofolioDCA || []).forEach(function (r) {
      gabung.push({
        modul: 'dca',
        tanggal: r.Tanggal,
        createdAt: r.CreatedAt || r.Tanggal,
        judul: 'Investasi ' + r.Aksi + ' ' + r.Ticker,
        sub: formatUnit(r.Aset, r.JumlahUnit),
        pelaku: r.Pelaku || 'Bersama',
        nominal: num(r.TotalNominal),
        tipe: 'DCA'
      });
    });
    gabung.sort(function (a, b) {
      return String(b.tanggal || '').localeCompare(String(a.tanggal || '')) ||
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });

    return {
      ymAktif: ymAktif,
      kasKumulatif: kasKumulatif,
      dompet: dompet,
      totalKekayaan: totalKekayaan,
      statusSehat: health.status,
      health: health,
      cf: cf,
      dd: dd,
      dca: dca,
      auditLog: bundle.auditLog || [],
      aktivitasTerbaru: gabung.slice(0, 7)
    };
  }

  // ============================================================================
  // MODE DEMO INTERAKTIF (AKTIF JIKA GAS_URL BELUM DIISI / ?demo=1)
  // ============================================================================
  var DEMO_FLAG_KEY = 'cf_demo_active';
  var DEMO_STORE_KEY = 'cf_demo_store_v1';

  function buatSeedDemo() {
    return {
      pengaturan: {
        NamaSuami: 'Andi',
        NamaIstri: 'Sari',
        EmailNotifikasi: 'andi.sari@couplefinance.id',
        AktifkanRekapBulanan: 'FALSE',
        BasisHitungDarurat: 'Wajib',
        TargetKelipatanDarurat: '6',
        NominalPatokanDarurat: '10000000',
        TargetAlokasiEmasPct: '30',
        TargetAlokasiSahamPct: '50',
        TargetAlokasiBtcPct: '20',
        BatasMaksBtcPct: '25',
        DaftarKategoriPemasukan: ['Gaji Suami', 'Gaji Istri', 'Bonus & THR', 'Dividen & Bunga', 'Lainnya'],
        DaftarKategoriPengeluaran: ['Hunian & Utilitas', 'Cicilan KPR', 'Listrik, Air & Gas', 'Internet & Pulsa', 'Kebutuhan Pokok', 'Belanja Bulanan', 'Makan Harian & Kopi', 'Transportasi', 'BBM, Tol & Parkir', 'Servis & Pajak Kendaraan', 'Kuliner & Hiburan', 'Kesehatan', 'Asuransi & Pajak', 'Pendidikan & Anak', 'Perawatan Diri & Pakaian', 'Perawatan Rumah & Elektronik', 'Langganan Digital & Aplikasi', 'Hadiah, Kondangan & Keluarga', 'Liburan & Perjalanan', 'Cicilan & Kartu Kredit', 'Zakat & Sosial', 'Lainnya'],
        DaftarSumberDana: ['Rekening Bersama', 'Rekening Suami', 'Rekening Istri', 'Dompet Digital', 'Tunai'],
        DaftarInstrumenDarurat: ['RDPU / Reksa Dana', 'Kantong Darurat Bank', 'Deposito', 'Tabungan Bersama', 'Tunai (Cash)', 'Lainnya'],
        NamaAplikasi: 'Couple Finance',
        TaglineAplikasi: 'Keuangan Transparan, Tumbuh Bersama',
        LogoAplikasiData: '',
        AvatarSuamiData: '',
        AvatarIstriData: ''
      },
      arusKas: [
        { ID: 'CF-202612-01', Tanggal: '2026-12-01', Tipe: 'Pemasukan', Kategori: 'Gaji Suami', SifatPengeluaran: '', Nominal: 16500000, SumberDana: 'BCA Bersama', DompetTujuan: '', Pelaku: 'Suami', Catatan: 'Gaji Bulanan Andi', LinkBukti: '', CreatedAt: '2026-12-01 09:00:00' },
        { ID: 'CF-202612-02', Tanggal: '2026-12-02', Tipe: 'Pemasukan', Kategori: 'Gaji Istri', SifatPengeluaran: '', Nominal: 12000000, SumberDana: 'Mandiri Istri', DompetTujuan: '', Pelaku: 'Istri', Catatan: 'Gaji Bulanan Sari', LinkBukti: '', CreatedAt: '2026-12-02 09:15:00' },
        { ID: 'CF-202612-03', Tanggal: '2026-12-05', Tipe: 'Pengeluaran', Kategori: 'Cicilan KPR', SifatPengeluaran: 'Wajib/Tetap', Nominal: 6500000, SumberDana: 'BCA Bersama', DompetTujuan: '', Pelaku: 'Bersama', Catatan: 'Cicilan KPR Rumah', LinkBukti: '', CreatedAt: '2026-12-05 10:00:00' },
        { ID: 'CF-202612-04', Tanggal: '2026-12-08', Tipe: 'Pengeluaran', Kategori: 'Hunian & Utilitas', SifatPengeluaran: 'Wajib/Tetap', Nominal: 1450000, SumberDana: 'BCA Bersama', DompetTujuan: '', Pelaku: 'Suami', Catatan: 'Token Listrik & Internet Biznet', LinkBukti: '', CreatedAt: '2026-12-08 11:30:00' },
        { ID: 'CF-202612-05', Tanggal: '2026-12-10', Tipe: 'Pengeluaran', Kategori: 'Belanja Bulanan', SifatPengeluaran: 'Wajib/Tetap', Nominal: 1850000, SumberDana: 'BCA Bersama', DompetTujuan: '', Pelaku: 'Istri', Catatan: 'Belanja Bulanan Superindo', LinkBukti: '', CreatedAt: '2026-12-10 17:20:00' },
        { ID: 'CF-202612-06', Tanggal: '2026-12-12', Tipe: 'Transfer', Kategori: 'Transfer Antar Dompet', SifatPengeluaran: '', Nominal: 1500000, SumberDana: 'BCA Bersama', DompetTujuan: 'GoPay Istri', Pelaku: 'Istri', Catatan: 'Topup Saldo Harian', LinkBukti: '', CreatedAt: '2026-12-12 08:45:00' },
        { ID: 'CF-202612-07', Tanggal: '2026-12-15', Tipe: 'Pengeluaran', Kategori: 'Kuliner & Hiburan', SifatPengeluaran: 'Gaya Hidup/Opsional', Nominal: 1250000, SumberDana: 'GoPay Istri', DompetTujuan: '', Pelaku: 'Bersama', Catatan: 'Makan Malam Anniversary', LinkBukti: '', CreatedAt: '2026-12-15 20:10:00' },
        { ID: 'CF-202612-08', Tanggal: '2026-12-18', Tipe: 'Reimburse', Kategori: 'Reimburse', SifatPengeluaran: '', Nominal: 850000, SumberDana: 'Mandiri Istri', DompetTujuan: '', Pelaku: 'Istri', Catatan: 'Klaim Kesehatan Kantor', LinkBukti: '', CreatedAt: '2026-12-18 14:00:00' }
      ],
      danaDarurat: [
        { ID: 'DD-202610-01', Tanggal: '2026-10-01', Tipe: 'Setor', Nominal: 22800000, Instrumen: 'RDPU Bibit', Pelaku: 'Bersama', Catatan: 'Alokasi dana likuid awal', CreatedAt: '2026-10-01 09:00:00' },
        { ID: 'DD-202611-01', Tanggal: '2026-11-02', Tipe: 'Setor', Nominal: 12000000, Instrumen: 'Bank Jago Kantong Darurat', Pelaku: 'Istri', Catatan: 'Tabungan darurat cepat', CreatedAt: '2026-11-02 10:00:00' },
        { ID: 'DD-202612-01', Tanggal: '2026-12-05', Tipe: 'Setor', Nominal: 6000000, Instrumen: 'Deposito', Pelaku: 'Suami', Catatan: 'Penempatan deposito 3 bulan', CreatedAt: '2026-12-05 11:00:00' }
      ],
      portofolioDCA: [
        { ID: 'DCA-202609-01', Tanggal: '2026-09-10', Aset: 'Emas', Ticker: 'ANTAM', Aksi: 'Beli', JumlahUnit: 25.5, HargaSatuan: 1320000, BiayaAdmin: 0, TotalNominal: 33660000, Pelaku: 'Bersama', Catatan: 'Pegadaian Digital', CreatedAt: '2026-09-10 10:00:00' },
        { ID: 'DCA-202610-01', Tanggal: '2026-10-12', Aset: 'Saham', Ticker: 'BBCA', Aksi: 'Beli', JumlahUnit: 15, HargaSatuan: 9450, BiayaAdmin: 21262, TotalNominal: 14196262, Pelaku: 'Suami', Catatan: 'Stockbit', CreatedAt: '2026-10-12 10:30:00' },
        { ID: 'DCA-202610-02', Tanggal: '2026-10-15', Aset: 'Saham', Ticker: 'BBRI', Aksi: 'Beli', JumlahUnit: 20, HargaSatuan: 4850, BiayaAdmin: 14550, TotalNominal: 9714550, Pelaku: 'Istri', Catatan: 'Stockbit', CreatedAt: '2026-10-15 11:00:00' },
        { ID: 'DCA-202611-01', Tanggal: '2026-11-20', Aset: 'BTC', Ticker: 'BTC', Aksi: 'Beli', JumlahUnit: 0.0245, HargaSatuan: 1241061224, BiayaAdmin: 30000, TotalNominal: 30436000, Pelaku: 'Bersama', Catatan: 'Pintu App', CreatedAt: '2026-11-20 15:00:00' }
      ],
      hargaPasar: [
        { ID: 'Emas_ANTAM', Aset: 'Emas', Ticker: 'ANTAM', NamaAset: 'Emas Antam', HargaTerkini: 1526024, Satuan: 'gram', SumberHarga: 'Manual', LastPriceSync: '2026-12-19 09:30:00' },
        { ID: 'Saham_BBCA', Aset: 'Saham', Ticker: 'BBCA', NamaAset: 'Bank Central Asia', HargaTerkini: 10650, Satuan: 'lembar', SumberHarga: 'Formula', LastPriceSync: '2026-12-19 09:30:00' },
        { ID: 'Saham_BBRI', Aset: 'Saham', Ticker: 'BBRI', NamaAset: 'Bank Rakyat Indonesia', HargaTerkini: 5226, Satuan: 'lembar', SumberHarga: 'Formula', LastPriceSync: '2026-12-19 09:30:00' },
        { ID: 'BTC_BTC', Aset: 'BTC', Ticker: 'BTC', NamaAset: 'Bitcoin', HargaTerkini: 1552751020, Satuan: 'BTC', SumberHarga: 'API', LastPriceSync: '2026-12-19 09:30:00' }
      ],
      pin: '123456'
    };
  }

  function getDemoStore() {
    try {
      var raw = sessionStorage.getItem(DEMO_STORE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    var seed = buatSeedDemo();
    saveDemoStore(seed);
    return seed;
  }

  function saveDemoStore(s) {
    try { sessionStorage.setItem(DEMO_STORE_KEY, JSON.stringify(s)); } catch (e) {}
  }

  function isDemoMode() {
    try { return sessionStorage.getItem(DEMO_FLAG_KEY) === '1'; } catch (e) { return false; }
  }

  function setDemoMode(on) {
    try {
      if (on) sessionStorage.setItem(DEMO_FLAG_KEY, '1');
      else sessionStorage.removeItem(DEMO_FLAG_KEY);
    } catch (e) {}
  }

  function demoBootPayload(store, profil) {
    var nama = profil === 'Istri' ? store.pengaturan.NamaIstri : store.pengaturan.NamaSuami;
    return {
      me: { id: profil, profil: profil, nama: nama, role: 'Co-Owner' },
      branding: {
        app: store.pengaturan.NamaAplikasi || 'Couple Finance',
        tagline: store.pengaturan.TaglineAplikasi || 'Keuangan Transparan, Tumbuh Bersama',
        logoData: store.pengaturan.LogoAplikasiData || ''
      },
      pasangan: { NamaSuami: store.pengaturan.NamaSuami, NamaIstri: store.pengaturan.NamaIstri },
      menu: [
        { id: 'dashboard', label: 'Dashboard' },
        { id: 'aruskas', label: 'Arus Kas' },
        { id: 'darurat', label: 'Dana Darurat' },
        { id: 'dca', label: 'Investasi' },
        { id: 'pengaturan', label: 'Pengaturan' }
      ],
      pengaturan: store.pengaturan
    };
  }

  function demoHandle(req) {
    var store = getDemoStore();
    var action = req.action;
    var p = req.payload || {};
    var now = new Date().toISOString().replace('T', ' ').slice(0, 19);

    function execSingle(act, pay, tok) {
      var profilAktif = (tok && tok.indexOf('DEMO_') === 0) ? tok.replace('DEMO_', '') : 'Suami';
      if (act === 'auth.status') {
        return {
          ok: true,
          data: {
            terkunci: false,
            sisaDetik: 0,
            app: store.pengaturan.NamaAplikasi || 'Couple Finance',
            tagline: store.pengaturan.TaglineAplikasi || 'Keuangan Transparan, Tumbuh Bersama',
            logoData: store.pengaturan.LogoAplikasiData || '',
            avatarSuami: store.pengaturan.AvatarSuamiData || '',
            avatarIstri: store.pengaturan.AvatarIstriData || '',
            pasangan: { NamaSuami: store.pengaturan.NamaSuami, NamaIstri: store.pengaturan.NamaIstri },
            pinTerpisah: { Suami: Boolean(store.pinSuami), Istri: Boolean(store.pinIstri) }
          }
        };
      }
      if (act === 'auth.login') {
        var pr = pay.profil === 'Istri' ? 'Istri' : 'Suami';
        var expectedPin = pr === 'Istri' ? (store.pinIstri || store.pin) : (store.pinSuami || store.pin);
        if (String(pay.pin || '') !== expectedPin) {
          return { ok: false, error: { code: 'AUTH_INVALID', message: 'PIN Demo salah (default: 123456).' } };
        }
        var boot = demoBootPayload(store, pr);
        return { ok: true, data: { token: 'DEMO_' + pr, me: boot.me } };
      }
      if (act === 'auth.boot') return { ok: true, data: demoBootPayload(store, profilAktif) };
      if (act === 'auth.gantiProfil') {
        var np = pay.profil === 'Istri' ? 'Istri' : 'Suami';
        var nb = demoBootPayload(store, np);
        return { ok: true, tokenBaru: 'DEMO_' + np, data: { token: 'DEMO_' + np, me: nb.me } };
      }
      if (act === 'auth.gantiPin') {
        var tp = pay.targetProfil || 'Semua';
        var expectedOld = tp === 'Istri' ? (store.pinIstri || store.pin) : (tp === 'Suami' ? (store.pinSuami || store.pin) : store.pin);
        if (String(pay.pinLama || '') !== expectedOld) return { ok: false, error: { code: 'AUTH_INVALID', message: 'PIN lama tidak cocok.' } };
        if (tp === 'Suami') store.pinSuami = String(pay.pinBaru || '123456');
        else if (tp === 'Istri') store.pinIstri = String(pay.pinBaru || '123456');
        else { store.pin = String(pay.pinBaru || '123456'); delete store.pinSuami; delete store.pinIstri; }
        saveDemoStore(store);
        return { ok: true, data: { pesan: 'PIN Demo berhasil diperbarui.' } };
      }
      if (act === 'auth.cabutSemua') return { ok: true, data: { pesan: 'Sesi Demo dikunci.' } };
      if (act === 'bundle.utama') {
        return { ok: true, data: { arusKas: store.arusKas, danaDarurat: store.danaDarurat, portofolioDCA: store.portofolioDCA, hargaPasar: store.hargaPasar, dividenSaham: store.dividenSaham || [], pengaturan: store.pengaturan, auditLog: store.auditLog || [] } };
      }
      if (act === 'aruskas.simpan') {
        var item = {
          ID: pay.id || ('CF-' + Date.now()),
          Tanggal: pay.tanggal || now.slice(0, 10),
          Tipe: pay.tipe || 'Pengeluaran',
          Kategori: pay.kategori || (pay.tipe === 'Penyesuaian' ? 'Penyesuaian Saldo' : 'Lainnya'),
          SifatPengeluaran: pay.tipe === 'Pengeluaran' ? (pay.sifatPengeluaran || 'Wajib/Tetap') : (pay.tipe === 'Penyesuaian' ? (pay.sifatPengeluaran || 'Tambah') : ''),
          Nominal: num(pay.nominal),
          SumberDana: pay.sumberDana || 'BCA Bersama',
          DompetTujuan: pay.tipe === 'Transfer' ? (pay.dompetTujuan || '') : '',
          Pelaku: pay.pelaku || profilAktif,
          Catatan: pay.catatan || '',
          LinkBukti: pay.buktiBase64 ? '#demo-bukti' : (pay.linkBukti || ''),
          CreatedAt: now
        };
        var idx = store.arusKas.findIndex(function (x) { return x.ID === item.ID; });
        var actAud = idx > -1 ? 'UPDATE' : 'CREATE';
        if (idx > -1) store.arusKas[idx] = item; else store.arusKas.unshift(item);
        store.auditLog = store.auditLog || [];
        store.auditLog.unshift({ ID: 'AUD-' + Date.now(), Timestamp: now, Tabel: 'ArusKas', RecordID: item.ID, Aksi: actAud, Oleh: profilAktif, Ringkasan: item.Tipe + ' ' + item.Kategori + ' ' + formatIDR(item.Nominal) });
        saveDemoStore(store);
        return { ok: true, data: { item: item, pesan: 'Transaksi tersimpan (Mode Demo).' } };
      }
      if (act === 'aruskas.hapus') {
        store.arusKas = store.arusKas.filter(function (x) { return x.ID !== pay.id; });
        saveDemoStore(store);
        return { ok: true, data: { pesan: 'Transaksi dihapus.' } };
      }
      if (act === 'darurat.simpan') {
        var ddItem = {
          ID: pay.id || ('DD-' + Date.now()),
          Tanggal: pay.tanggal || now.slice(0, 10),
          Tipe: pay.tipe || 'Setor',
          Nominal: num(pay.nominal),
          Instrumen: pay.instrumen || 'RDPU Bibit',
          Pelaku: pay.pelaku || profilAktif,
          Catatan: pay.catatan || '',
          CreatedAt: now
        };
        store.danaDarurat.unshift(ddItem);
        saveDemoStore(store);
        return { ok: true, data: { item: ddItem, pesan: 'Mutasi Dana Darurat tersimpan.' } };
      }
      if (act === 'darurat.hapus') {
        store.danaDarurat = store.danaDarurat.filter(function (x) { return x.ID !== pay.id; });
        saveDemoStore(store);
        return { ok: true, data: { pesan: 'Mutasi dihapus.' } };
      }
      if (act === 'darurat.target') {
        if (pay.basis) store.pengaturan.BasisHitungDarurat = pay.basis;
        if (pay.kelipatan) store.pengaturan.TargetKelipatanDarurat = String(pay.kelipatan);
        if (pay.patokanManual !== undefined) store.pengaturan.NominalPatokanDarurat = String(pay.patokanManual);
        saveDemoStore(store);
        return { ok: true, data: { pengaturan: store.pengaturan } };
      }
      if (act === 'dca.simpan') {
        var aset = pay.aset || 'Saham';
        var ticker = String(pay.ticker || '').toUpperCase();
        var aksi = pay.aksi || 'Beli';
        var jml = num(pay.jumlahUnit);
        var hrg = num(pay.hargaSatuan);
        var fee = num(pay.biayaAdmin);
        var tot = hitungNominalDCA(aset, aksi, jml, hrg, fee);
        var dcaItem = {
          ID: pay.id || ('DCA-' + Date.now()),
          Tanggal: pay.tanggal || now.slice(0, 10),
          Aset: aset, Ticker: ticker, Aksi: aksi,
          JumlahUnit: aset === 'BTC' ? round8(jml) : round4(jml),
          HargaSatuan: hrg, BiayaAdmin: fee, TotalNominal: tot,
          Pelaku: pay.pelaku || profilAktif, Catatan: pay.catatan || '', CreatedAt: now
        };
        var nextList = store.portofolioDCA.concat([dcaItem]);
        var cek = hitungPortofolioDCA(nextList, store.hargaPasar, store.pengaturan, 'Semua');
        var matchPos = cek.holdingsAll.find(function (h) { return h.aset === aset && h.ticker === ticker; });
        if (aksi === 'Jual') {
          var prevCheck = hitungPortofolioDCA(store.portofolioDCA, store.hargaPasar, store.pengaturan, 'Semua');
          var prevPos = prevCheck.holdingsAll.find(function (h) { return h.aset === aset && h.ticker === ticker; });
          if (!prevPos || unitEfektif(aset, jml) > prevPos.unitEfektifAktif + 1e-9) {
            return { ok: false, error: { code: 'VALIDATION', message: 'Jumlah jual melebihi unit aktif yang dimiliki.' } };
          }
        }
        store.portofolioDCA.push(dcaItem);
        if (!store.hargaPasar.some(function (hp) { return hp.Aset === aset && hp.Ticker === ticker; })) {
          store.hargaPasar.push({
            ID: aset + '_' + ticker, Aset: aset, Ticker: ticker,
            NamaAset: pay.namaAset || ticker, HargaTerkini: hrg,
            Satuan: aset === 'Saham' ? 'lembar' : (aset === 'BTC' ? 'BTC' : 'gram'),
            SumberHarga: 'Manual', LastPriceSync: now
          });
        }
        saveDemoStore(store);
        return { ok: true, data: { item: dcaItem, pesan: 'Transaksi DCA tersimpan.' } };
      }
      if (act === 'dca.hapus') {
        store.portofolioDCA = store.portofolioDCA.filter(function (x) { return x.ID !== pay.id; });
        saveDemoStore(store);
        return { ok: true, data: { pesan: 'Transaksi DCA dihapus.' } };
      }
      if (act === 'harga.simpan') {
        (pay.items || []).forEach(function (it) {
          var idH = it.aset + '_' + String(it.ticker || '').toUpperCase();
          var found = store.hargaPasar.find(function (x) { return x.ID === idH; });
          if (found) {
            found.HargaTerkini = num(it.hargaTerkini);
            found.SumberHarga = it.sumberHarga || 'Manual';
            found.LastPriceSync = now;
          } else {
            store.hargaPasar.push({
              ID: idH, Aset: it.aset, Ticker: String(it.ticker || '').toUpperCase(),
              NamaAset: it.namaAset || it.ticker, HargaTerkini: num(it.hargaTerkini),
              Satuan: it.satuan || 'lembar', SumberHarga: it.sumberHarga || 'Manual', LastPriceSync: now
            });
          }
        });
        saveDemoStore(store);
        return { ok: true, data: { hargaPasar: store.hargaPasar, pesan: 'Harga pasar diperbarui.' } };
      }
      if (act === 'pengaturan.simpan') {
        Object.keys(pay).forEach(function (k) {
          if (k === '_sesudah' || k === 'clientTxId') return;
          var v = pay[k];
          if (/^(Daftar|SaldoAwalDompet)/.test(k) && typeof v === 'string') {
            try { v = JSON.parse(v); } catch (e) {}
          }
          store.pengaturan[k] = v;
        });
        saveDemoStore(store);
        return { ok: true, data: { pengaturan: store.pengaturan, pesan: 'Pengaturan disimpan (Mode Demo).' } };
      }
      if (act === 'migrasi.pindai' || act === 'migrasi.jalankan') {
        return { ok: true, data: { dryRun: act === 'migrasi.pindai', hasil: [], pesan: 'Fitur migrasi penuh aktif saat terhubung ke Google Apps Script.' } };
      }
      if (act === 'notif.antriRekap' || act === 'notif.kuras') {
        return { ok: true, data: { pesan: 'Simulasi antrean rekap email selesai (Mode Demo).' } };
      }
      if (act === 'audit.list') {
        return { ok: true, data: (store.auditLog || []).slice(0, 100) };
      }
      if (act === 'dividen.list') {
        return { ok: true, data: (store.dividenSaham || []).slice() };
      }
      if (act === 'dividen.simpan') {
        store.dividenSaham = store.dividenSaham || [];
        var tickD = String(pay.ticker || '').toUpperCase();
        var dps = num(pay.dividenPerSaham), lbr = Math.round(num(pay.jumlahLembar)), pajakD = Math.round(num(pay.pajak));
        var brutoD = Math.round(dps * lbr), bersihD = brutoD - pajakD;
        if (!tickD || dps <= 0 || lbr <= 0 || pajakD < 0 || pajakD > brutoD || !pay.dompetTujuan) {
          return { ok: false, error: { code: 'VALIDATION', message: 'Data dividen tidak valid.' } };
        }
        var existingDiv = pay.id ? store.dividenSaham.find(function (x) { return x.ID === pay.id; }) : null;
        if (existingDiv && bersihD < num(existingDiv.DanaDireinvestasikan)) {
          return { ok: false, error: { code: 'VALIDATION', message: 'Dividen bersih tidak boleh lebih kecil dari dana yang sudah direinvestasikan.' } };
        }
        var idDiv = existingDiv ? existingDiv.ID : ('DIV-' + Date.now());
        var cfId = (existingDiv && existingDiv.LinkedArusKasID) || ('CF-DIV-' + Date.now());
        var cfEntry = {
          ID: cfId, Tanggal: pay.tanggal || now.slice(0, 10), Tipe: 'Pemasukan',
          Kategori: 'Pendapatan Investasi - Dividen Saham', SifatPengeluaran: '', Nominal: bersihD,
          SumberDana: pay.dompetTujuan, DompetTujuan: '', Pelaku: pay.pelaku || profilAktif,
          Catatan: 'Dividen ' + tickD + ' [' + idDiv + ']', LinkBukti: '', CreatedAt: now
        };
        var cfIdx = store.arusKas.findIndex(function (x) { return x.ID === cfId; });
        if (cfIdx > -1) store.arusKas[cfIdx] = cfEntry; else store.arusKas.unshift(cfEntry);
        var reinvAmt = existingDiv ? num(existingDiv.DanaDireinvestasikan) : 0;
        var sisaAmt = bersihD - reinvAmt;
        var divRow = {
          ID: idDiv, Tanggal: pay.tanggal || now.slice(0, 10), Ticker: tickD, NamaSaham: pay.namaSaham || tickD,
          DividenPerSaham: dps, JumlahLembar: lbr, DividenBruto: brutoD, Pajak: pajakD, DividenBersih: bersihD,
          DanaDireinvestasikan: reinvAmt, SisaDana: sisaAmt,
          Status: reinvAmt <= 0 ? 'Diterima' : (sisaAmt === 0 ? 'Sudah Direinvestasikan' : 'Sebagian Direinvestasikan'),
          DompetTujuan: pay.dompetTujuan, LinkedArusKasID: cfId, LinkedDCAIDs: (existingDiv && existingDiv.LinkedDCAIDs) || [],
          Pelaku: pay.pelaku || profilAktif, Catatan: pay.catatan || '', CreatedAt: now, UpdatedAt: now
        };
        var divIdx = store.dividenSaham.findIndex(function (x) { return x.ID === idDiv; });
        if (divIdx > -1) store.dividenSaham[divIdx] = divRow; else store.dividenSaham.unshift(divRow);
        saveDemoStore(store);
        return { ok: true, data: { id: idDiv, row: divRow, pesan: 'Dividen saham disimpan (Mode Demo).' } };
      }
      if (act === 'dividen.reinvest') {
        store.dividenSaham = store.dividenSaham || [];
        var srcDiv = store.dividenSaham.find(function (x) { return x.ID === pay.dividenId; });
        if (!srcDiv) return { ok: false, error: { code: 'NOT_FOUND', message: 'Sumber dividen tidak ditemukan.' } };
        var lotR = num(pay.jumlahLot), hrgR = num(pay.hargaSatuan), feeR = num(pay.biayaAdmin);
        var costR = hitungNominalDCA('Saham', 'Beli', lotR, hrgR, feeR);
        if (costR > num(srcDiv.SisaDana)) {
          return { ok: false, error: { code: 'VALIDATION', message: 'Biaya reinvestasi melebihi sisa dana dividen.' } };
        }
        var dcaIdR = 'DCA-REINV-' + Date.now();
        var destT = String(pay.ticker || srcDiv.Ticker).toUpperCase();
        store.portofolioDCA.push({
          ID: dcaIdR, Tanggal: pay.tanggal || now.slice(0, 10), Aset: 'Saham', Ticker: destT, Aksi: 'Beli',
          JumlahUnit: round4(lotR), HargaSatuan: hrgR, BiayaAdmin: feeR, TotalNominal: costR,
          Pelaku: pay.pelaku || profilAktif, Catatan: 'Reinvest Dividen ' + srcDiv.Ticker + ' [' + srcDiv.ID + ']', CreatedAt: now
        });
        store.arusKas.unshift({
          ID: 'CF-REINV-' + Date.now(), Tanggal: pay.tanggal || now.slice(0, 10), Tipe: 'Transfer',
          Kategori: 'Transfer Antar Dompet', SifatPengeluaran: '', Nominal: costR,
          SumberDana: srcDiv.DompetTujuan, DompetTujuan: 'Investasi DCA', Pelaku: pay.pelaku || profilAktif,
          Catatan: 'Reinvest Dividen [' + dcaIdR + ']', LinkBukti: '', CreatedAt: now
        });
        srcDiv.DanaDireinvestasikan = num(srcDiv.DanaDireinvestasikan) + costR;
        srcDiv.SisaDana = num(srcDiv.DividenBersih) - srcDiv.DanaDireinvestasikan;
        srcDiv.Status = srcDiv.SisaDana === 0 ? 'Sudah Direinvestasikan' : 'Sebagian Direinvestasikan';
        srcDiv.LinkedDCAIDs = (srcDiv.LinkedDCAIDs || []).concat([dcaIdR]);
        saveDemoStore(store);
        return { ok: true, data: { id: dcaIdR, sisaDividen: srcDiv.SisaDana, pesan: 'Reinvestasi dividen berhasil (Mode Demo).' } };
      }
      if (act === 'dividen.hapus') {
        store.dividenSaham = store.dividenSaham || [];
        var delDiv = store.dividenSaham.find(function (x) { return x.ID === pay.id; });
        if (!delDiv) return { ok: false, error: { code: 'NOT_FOUND', message: 'Dividen tidak ditemukan.' } };
        if (delDiv.LinkedDCAIDs && delDiv.LinkedDCAIDs.length && !pay.hapusTerkait) {
          return { ok: false, error: { code: 'VALIDATION', message: 'Dividen memiliki transaksi reinvestasi terkait. Konfirmasi diperlukan.' } };
        }
        (delDiv.LinkedDCAIDs || []).forEach(function (did) {
          store.portofolioDCA = store.portofolioDCA.filter(function (x) { return x.ID !== did; });
          store.arusKas = store.arusKas.filter(function (x) { return String(x.Catatan || '').indexOf('[' + did + ']') === -1; });
        });
        if (delDiv.LinkedArusKasID) store.arusKas = store.arusKas.filter(function (x) { return x.ID !== delDiv.LinkedArusKasID; });
        store.dividenSaham = store.dividenSaham.filter(function (x) { return x.ID !== pay.id; });
        saveDemoStore(store);
        return { ok: true, data: { terhapus: true, pesan: 'Dividen dihapus (Mode Demo).' } };
      }
      if (act === 'sistem.backupJson') {
        return { ok: true, data: { app: 'Couple Finance', version: '1.1.0', exportedAt: now, exportedBy: profilAktif, tables: { ArusKas: store.arusKas, DanaDarurat: store.danaDarurat, PortofolioDCA: store.portofolioDCA, DividenSaham: store.dividenSaham || [], HargaPasar: store.hargaPasar, Pengaturan: store.pengaturan, AuditLog: store.auditLog || [] } } };
      }
      return { ok: false, error: { code: 'NOT_FOUND', message: 'Aksi tidak dikenal: ' + act } };
    }

    if (action === 'batch') {
      return { ok: true, ms: 12, v: '1.1.0', data: (p.calls || []).map(function (c) { return execSingle(c.action, c.payload || {}, req.token); }) };
    }
    var sesudahList = p._sesudah;
    var mainRes = execSingle(action, p, req.token);
    mainRes.ms = 14; mainRes.v = '1.1.0';
    if (mainRes.ok && Array.isArray(sesudahList)) {
      var tokNow = mainRes.tokenBaru || (mainRes.data && mainRes.data.token) || req.token;
      mainRes.sesudah = sesudahList.map(function (s) { return execSingle(s[0], s[1] || {}, tokNow); });
    }
    return mainRes;
  }

  function hitungDashboardV2(bundle, rangeKey) {
    bundle = bundle || {};
    var periodes = daftarPeriode(bundle.arusKas);
    var ymLatest = (periodes[0] && periodes[0].ym) || '';
    var ymPrev = (periodes[1] && periodes[1].ym) || '';
    var targetRange = rangeKey || 'this_month';

    // Hitung ringkasan global dasar tanpa mengubah rumus asli
    var ymFocus = targetRange === 'last_month' && ymPrev ? ymPrev : ymLatest;
    var base = hitungRingkasanGlobal(bundle, ymFocus);
    var cfPrev = ymPrev ? hitungArusKas(bundle.arusKas, { ym: ymPrev }) : null;

    // Jika range 3_months atau 1_year, agregasikan periode arus kas secara murni (tetap mengecualikan Transfer & Reimburse!)
    var cfPeriode = base.cf;
    if (targetRange === '3_months' || targetRange === '1_year') {
      var nBulan = targetRange === '3_months' ? 3 : 12;
      var ymSet = {};
      periodes.slice(0, nBulan).forEach(function (p) { ymSet[p.ym] = 1; });
      var filteredRows = (bundle.arusKas || []).filter(function (r) {
        return !!ymSet[String(r.Tanggal || '').slice(0, 7)];
      });
      cfPeriode = hitungArusKas(filteredRows, { ym: 'ALL' });
      // Pertahankan tren 6 bulan penuh dari bundle asli
      cfPeriode.tren6Bulan = base.cf.tren6Bulan;
    }

    function pctDelta(cur, prev) {
      if (!prev || prev <= 0) return null;
      return ((cur - prev) / prev) * 100;
    }

    var deltaMasuk = (targetRange === 'this_month' && cfPrev) ? pctDelta(cfPeriode.pemasukan, cfPrev.pemasukan) : null;
    var deltaKeluar = (targetRange === 'this_month' && cfPrev) ? pctDelta(cfPeriode.pengeluaran, cfPrev.pengeluaran) : null;

    // Hitung kontribusi berdua (Suami vs Istri) dari transaksi riil + 50% transaksi Bersama
    var suamiNet = 0, istriNet = 0, suamiIn = 0, istriIn = 0;
    (bundle.arusKas || []).forEach(function (r) {
      var nom = num(r.Nominal);
      if (r.Tipe !== 'Pemasukan' && r.Tipe !== 'Pengeluaran') return;
      var sign = r.Tipe === 'Pemasukan' ? nom : -nom;
      if (r.Pelaku === 'Suami') { suamiNet += sign; if (r.Tipe === 'Pemasukan') suamiIn += nom; }
      else if (r.Pelaku === 'Istri') { istriNet += sign; if (r.Tipe === 'Pemasukan') istriIn += nom; }
      else { suamiNet += sign * 0.5; istriNet += sign * 0.5; if (r.Tipe === 'Pemasukan') { suamiIn += nom * 0.5; istriIn += nom * 0.5; } }
    });
    (bundle.danaDarurat || []).forEach(function (r) {
      var nom = num(r.Nominal);
      var sign = r.Tipe === 'Setor' ? nom : -nom;
      if (r.Pelaku === 'Suami') suamiNet += sign;
      else if (r.Pelaku === 'Istri') istriNet += sign;
      else { suamiNet += sign * 0.5; istriNet += sign * 0.5; }
    });
    var totalIn = suamiIn + istriIn;
    var suamiShare = totalIn > 0 ? Math.round((suamiIn / totalIn) * 100) : 50;
    var istriShare = 100 - suamiShare;

    // Estimasi berapa bulan pengeluaran yang tercakup Dana Darurat
    var rataPeng = base.dd.rataBulananDipakai || cfPeriode.pengeluaran || 1;
    var bulanTercakup = rataPeng > 0 ? (base.dd.saldoTerkumpul / rataPeng) : 0;

    return {
      rangeKey: targetRange,
      ymFocus: ymFocus,
      totalKekayaan: base.totalKekayaan,
      kasKumulatif: base.kasKumulatif,
      dompet: base.dompet,
      statusSehat: base.statusSehat,
      health: base.health,
      cf: cfPeriode,
      dd: base.dd,
      dca: base.dca,
      auditLog: base.auditLog,
      aktivitasTerbaru: base.aktivitasTerbaru,
      deltaMasuk: deltaMasuk,
      deltaKeluar: deltaKeluar,
      bulanTercakup: bulanTercakup,
      pasanganStats: {
        suami: { nama: (bundle.pengaturan && bundle.pengaturan.NamaSuami) || 'Suami', share: suamiShare, net: Math.round(suamiNet) },
        istri: { nama: (bundle.pengaturan && bundle.pengaturan.NamaIstri) || 'Istri', share: istriShare, net: Math.round(istriNet) }
      }
    };
  }

  global.CFLogic = {
    formatIDR: formatIDR,
    formatPct: formatPct,
    formatUnit: formatUnit,
    unitEfektif: unitEfektif,
    hitungNominalDCA: hitungNominalDCA,
    labelBulan: labelBulan,
    daftarPeriode: daftarPeriode,
    hitungArusKas: hitungArusKas,
    hitungDanaDarurat: hitungDanaDarurat,
    hitungPortofolioDCA: hitungPortofolioDCA,
    hitungSaldoDompet: hitungSaldoDompet,
    hitungFinancialHealth: hitungFinancialHealth,
    hitungDividenSaham: hitungDividenSaham,
    hitungRingkasanGlobal: hitungRingkasanGlobal,
    hitungDashboardV2: hitungDashboardV2,
    isDemoMode: isDemoMode,
    setDemoMode: setDemoMode,
    demoHandle: demoHandle
  };
})(window);

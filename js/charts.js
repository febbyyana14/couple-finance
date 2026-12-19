/**
 * ============================================================================
 * Couple Finance v1.1.0 — charts.js
 * Generator Grafik SVG Murni Tanpa CDN (Bar Tren, Donut, Progress Ring, Guardrail)
 * ============================================================================
 */
(function (global) {
  'use strict';

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtRingkas(n) {
    var v = Math.abs(Number(n) || 0);
    if (v >= 1e9) return (v / 1e9).toFixed(1) + 'M';
    if (v >= 1e6) return (v / 1e6).toFixed(1) + 'jt';
    if (v >= 1e3) return Math.round(v / 1e3) + 'rb';
    return String(Math.round(v));
  }

  function barTrenBulanan(tren6Bulan) {
    var list = tren6Bulan || [];
    if (!list.length) return '<div class="empty-chart">Belum ada data arus kas.</div>';
    var maxVal = 1;
    list.forEach(function (d) { maxVal = Math.max(maxVal, d.masuk || 0, d.keluar || 0); });

    var W = 540, H = 200, padL = 44, padR = 14, padT = 16, padB = 30;
    var plotW = W - padL - padR;
    var plotH = H - padT - padB;
    var groupW = plotW / list.length;
    var barW = Math.min(20, groupW * 0.28);

    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="svg-bar-chart" role="img" aria-label="Grafik Tren Arus Kas Bulanan">';
    // Grid horizontal
    [0, 0.25, 0.5, 0.75, 1].forEach(function (ratio) {
      var y = padT + plotH * (1 - ratio);
      svg += '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="currentColor" stroke-opacity="0.09" stroke-dasharray="3 3"/>';
      if (ratio > 0) {
        svg += '<text x="' + (padL - 6) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" font-size="10" fill="#64748B">' + esc(fmtRingkas(maxVal * ratio)) + '</text>';
      }
    });

    list.forEach(function (d, i) {
      var cx = padL + i * groupW + groupW / 2;
      var hIn = Math.max(3, ((d.masuk || 0) / maxVal) * plotH);
      var hOut = Math.max(3, ((d.keluar || 0) / maxVal) * plotH);
      var yIn = padT + plotH - hIn;
      var yOut = padT + plotH - hOut;

      svg += '<g class="bar-group">';
      svg += '<rect x="' + (cx - barW - 2).toFixed(1) + '" y="' + yIn.toFixed(1) + '" width="' + barW + '" height="' + hIn.toFixed(1) + '" rx="5" fill="#10B981"><title>' + esc(d.label) + ' Masuk: Rp ' + Math.round(d.masuk || 0).toLocaleString('id-ID') + '</title></rect>';
      svg += '<rect x="' + (cx + 2).toFixed(1) + '" y="' + yOut.toFixed(1) + '" width="' + barW + '" height="' + hOut.toFixed(1) + '" rx="5" fill="#0F172A" class="bar-expense-fill"><title>' + esc(d.label) + ' Keluar: Rp ' + Math.round(d.keluar || 0).toLocaleString('id-ID') + '</title></rect>';
      svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" font-weight="600" fill="#64748B">' + esc(d.label) + '</text>';
      svg += '</g>';
    });
    svg += '</svg>';
    return svg;
  }

  function donut(segments, centerTop, centerMain, centerSub, size) {
    var sz = size || 168;
    var r = sz * 0.37;
    var cx = sz / 2, cy = sz / 2;
    var circ = 2 * Math.PI * r;
    var strokeW = Math.max(14, Math.round(sz * 0.13));
    var total = 0;
    (segments || []).forEach(function (s) { total += Math.max(0, Number(s.value) || 0); });

    var svg = '<svg viewBox="0 0 ' + sz + ' ' + sz + '" width="' + sz + '" height="' + sz + '" class="svg-donut" role="img" aria-label="Grafik Donat">';
    svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="currentColor" stroke-opacity="0.09" stroke-width="' + strokeW + '"/>';

    if (total > 0) {
      var offset = 0;
      segments.forEach(function (s) {
        var val = Math.max(0, Number(s.value) || 0);
        if (val <= 0) return;
        var len = (val / total) * circ;
        svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + esc(s.color || '#059669') + '" stroke-width="' + strokeW + '" stroke-dasharray="' + len.toFixed(2) + ' ' + circ.toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')" class="donut-segment"><title>' + esc(s.label) + ': ' + (s.pct != null ? s.pct.toFixed(1) + '%' : '') + '</title></circle>';
        offset += len;
      });
    }

    svg += '<text x="' + cx + '" y="' + (cy - 12) + '" text-anchor="middle" font-size="11" fill="#64748B">' + esc(centerTop || '') + '</text>';
    svg += '<text x="' + cx + '" y="' + (cy + 8) + '" text-anchor="middle" font-size="16" font-weight="700" class="tabular-nums" fill="currentColor">' + esc(centerMain || '') + '</text>';
    if (centerSub) {
      svg += '<text x="' + cx + '" y="' + (cy + 24) + '" text-anchor="middle" font-size="10.5" fill="#64748B">' + esc(centerSub) + '</text>';
    }
    svg += '</svg>';
    return svg;
  }

  function ringProgress(pct, size, strokeWidth, labelSub) {
    var sz = size || 132;
    var sw = strokeWidth || 12;
    var r = (sz - sw) / 2;
    var cx = sz / 2, cy = sz / 2;
    var circ = 2 * Math.PI * r;
    var clamped = Math.max(0, Math.min(100, Number(pct) || 0));
    var dash = (clamped / 100) * circ;

    var svg = '<svg viewBox="0 0 ' + sz + ' ' + sz + '" width="' + sz + '" height="' + sz + '" class="svg-ring" role="img" aria-label="Progres ' + Math.round(clamped) + '%">';
    svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="currentColor" stroke-opacity="0.1" stroke-width="' + sw + '"/>';
    svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#059669" stroke-width="' + sw + '" stroke-linecap="round" stroke-dasharray="' + dash.toFixed(2) + ' ' + circ.toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>';
    svg += '<text x="' + cx + '" y="' + (labelSub ? cy + 2 : cy + 7) + '" text-anchor="middle" font-size="24" font-weight="800" class="tabular-nums" fill="currentColor">' + Math.round(clamped) + '%</text>';
    if (labelSub) {
      svg += '<text x="' + cx + '" y="' + (cy + 20) + '" text-anchor="middle" font-size="11" fill="#64748B">' + esc(labelSub) + '</text>';
    }
    svg += '</svg>';
    return svg;
  }

  function barGuardrail(item) {
    var aktual = Math.max(0, Math.min(100, Number(item.aktualPct) || 0));
    var target = Math.max(0, Math.min(100, Number(item.targetPct) || 0));
    var warna = item.overweight ? '#EF4444' : (item.warna || '#059669');
    return '<div class="guardrail-bar-wrap" aria-label="Target ' + target + '%, Aktual ' + aktual.toFixed(1) + '%">' +
      '<div class="progress-track" style="position:relative;overflow:visible;">' +
      '<div class="progress-fill" style="width:' + aktual.toFixed(1) + '%;background:' + esc(warna) + ';"></div>' +
      '<div title="Target ' + target + '%" style="position:absolute;top:-3px;bottom:-3px;left:' + target + '%;width:2.5px;background:#0F172A;border-radius:2px;"></div>' +
      '</div></div>';
  }

  global.CFCharts = {
    barTrenBulanan: barTrenBulanan,
    donut: donut,
    ringProgress: ringProgress,
    barGuardrail: barGuardrail
  };
})(window);

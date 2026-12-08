/**
 * Usaha GEN Z — Offline-First Native HTML5 Canvas Trend Chart
 * Zero external CDN dependencies so charts render crisply offline & inside Android WebView.
 */
(function (global) {
  'use strict';

  let lastState = null;
  let barHits = [];
  let activeIndex = -1;
  let boundCanvas = null;

  function drawTopRoundedBar(ctx, x, y, w, h, r) {
    if (h <= 0 || w <= 0) return;
    const radius = Math.min(r, w / 2, h);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  }

  function formatCompactRp(value) {
    const v = Number(value) || 0;
    if (v === 0) return 'Rp 0';
    if (v >= 1000000) {
      return 'Rp ' + (v / 1000000).toFixed(1).replace(/\.0$/, '') + 'Jt';
    }
    if (v >= 1000) {
      return 'Rp ' + Math.round(v / 1000) + 'Rb';
    }
    return 'Rp ' + v;
  }

  function drawChartInternal() {
    if (!lastState || !lastState.canvas) return;
    const canvas = lastState.canvas;
    const parent = canvas.parentElement;
    if (!parent) return;

    const cssWidth = Math.max(280, parent.clientWidth || 320);
    const cssHeight = Math.max(190, parent.clientHeight || 220);
    const dpr = Math.min(global.devicePixelRatio || 1, 2);

    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const textColor = isDark ? '#8EA89B' : '#64746E';
    const strongText = isDark ? '#EDF4F0' : '#18221E';
    const gridColor = isDark ? 'rgba(237, 244, 240, 0.08)' : 'rgba(24, 34, 30, 0.07)';
    const barFill = isDark ? 'rgba(78, 168, 133, 0.30)' : 'rgba(47, 107, 85, 0.22)';
    const barBorder = isDark ? '#4EA885' : '#2F6B55';
    const lineColor = isDark ? '#F28B80' : '#F08074';

    const items = lastState.series || [];
    if (!items.length) {
      ctx.fillStyle = textColor;
      ctx.font = '600 13px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Belum ada data tren bulanan.', cssWidth / 2, cssHeight / 2);
      barHits = [];
      return;
    }

    // Legend at top center
    ctx.font = '600 12px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    const legendY = 14;
    const midX = cssWidth / 2;

    ctx.fillStyle = barFill;
    ctx.strokeStyle = barBorder;
    ctx.lineWidth = 1.5;
    ctx.fillRect(midX - 118, legendY - 7, 12, 10);
    ctx.strokeRect(midX - 118, legendY - 7, 12, 10);
    ctx.fillStyle = textColor;
    ctx.textAlign = 'left';
    ctx.fillText('Modal Pokok', midX - 101, legendY + 2);

    ctx.fillStyle = lineColor;
    ctx.beginPath();
    ctx.arc(midX + 12, legendY - 2, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = textColor;
    ctx.fillText('Jasa (15%)', midX + 22, legendY + 2);

    const padLeft = 58;
    const padRight = 18;
    const padTop = 34;
    const padBottom = 32;
    const plotW = Math.max(80, cssWidth - padLeft - padRight);
    const plotH = Math.max(80, cssHeight - padTop - padBottom);

    const maxValRaw = Math.max(
      100000,
      ...items.map(d => Math.max(d.modal, d.fee15))
    );
    const maxVal = maxValRaw * 1.15;

    // Horizontal gridlines + Y-axis labels
    const ticks = 4;
    ctx.font = '600 11px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    for (let t = 0; t <= ticks; t++) {
      const ratio = t / ticks;
      const yPos = padTop + plotH - (ratio * plotH);
      const val = maxVal * ratio;

      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padLeft, yPos);
      ctx.lineTo(padLeft + plotW, yPos);
      ctx.stroke();

      ctx.fillStyle = textColor;
      ctx.textAlign = 'right';
      ctx.fillText(formatCompactRp(val), padLeft - 8, yPos + 4);
    }

    const slotW = plotW / items.length;
    const barW = Math.min(46, Math.max(18, slotW * 0.48));
    barHits = [];
    const linePoints = [];

    items.forEach((d, idx) => {
      const centerX = padLeft + slotW * idx + slotW / 2;
      const barH = Math.max(2, (d.modal / maxVal) * plotH);
      const barX = centerX - barW / 2;
      const barY = padTop + plotH - barH;

      const isActive = idx === activeIndex;
      ctx.fillStyle = isActive ? 'rgba(16, 185, 129, 0.42)' : barFill;
      ctx.strokeStyle = barBorder;
      ctx.lineWidth = isActive ? 2 : 1.25;
      drawTopRoundedBar(ctx, barX, barY, barW, barH, 6);
      ctx.fill();
      ctx.stroke();

      const feeY = padTop + plotH - ((d.fee15 / maxVal) * plotH);
      linePoints.push({ x: centerX, y: feeY, data: d });

      // X-axis label
      ctx.fillStyle = isActive ? strongText : textColor;
      ctx.font = isActive ? '700 11px "Plus Jakarta Sans", sans-serif' : '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      const labelText = String(d.bulan).length > 10 ? String(d.bulan).slice(0, 9) + '…' : String(d.bulan);
      ctx.fillText(labelText, centerX, padTop + plotH + 18);

      barHits.push({
        index: idx,
        xMin: padLeft + slotW * idx,
        xMax: padLeft + slotW * (idx + 1),
        centerX,
        barY,
        data: d
      });
    });

    // Draw smooth line for Jasa (15%)
    if (linePoints.length > 0) {
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      linePoints.forEach((pt, idx) => {
        if (idx === 0) {
          ctx.moveTo(pt.x, pt.y);
        } else {
          const prev = linePoints[idx - 1];
          const cx = (prev.x + pt.x) / 2;
          ctx.bezierCurveTo(cx, prev.y, cx, pt.y, pt.x, pt.y);
        }
      });
      ctx.stroke();

      linePoints.forEach((pt, idx) => {
        const isActive = idx === activeIndex;
        ctx.fillStyle = isDark ? '#09130e' : '#ffffff';
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, isActive ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }

    // Active tooltip
    if (activeIndex >= 0 && barHits[activeIndex]) {
      const hit = barHits[activeIndex];
      const F = global.GZFinance;
      const line1 = hit.data.bulan;
      const line2 = `Pokok: Rp ${F ? F.formatRupiah(hit.data.modal) : hit.data.modal}`;
      const line3 = `Jasa 15%: Rp ${F ? F.formatRupiah(hit.data.fee15) : hit.data.fee15}`;

      ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
      const boxW = Math.max(152, ctx.measureText(line2).width + 24, ctx.measureText(line3).width + 24);
      const boxH = 58;
      let boxX = hit.centerX - boxW / 2;
      boxX = Math.max(8, Math.min(cssWidth - boxW - 8, boxX));
      const boxY = Math.max(24, hit.barY - boxH - 10);

      ctx.fillStyle = isDark ? 'rgba(7, 15, 11, 0.96)' : 'rgba(16, 35, 27, 0.95)';
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(boxX, boxY, boxW, boxH, 9);
      } else {
        ctx.rect(boxX, boxY, boxW, boxH);
      }
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#34d399';
      ctx.font = '800 11.5px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(line1, boxX + 10, boxY + 17);

      ctx.fillStyle = '#f2f8f5';
      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(line2, boxX + 10, boxY + 34);
      ctx.fillText(line3, boxX + 10, boxY + 49);
    }
  }

  function handlePointer(clientX) {
    if (!boundCanvas || !barHits.length) return;
    const rect = boundCanvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const hit = barHits.find(b => x >= b.xMin && x <= b.xMax);
    const nextIdx = hit ? hit.index : -1;
    if (nextIdx !== activeIndex) {
      activeIndex = nextIdx;
      drawChartInternal();
    }
  }

  function attachEvents(canvas) {
    if (boundCanvas === canvas) return;
    boundCanvas = canvas;
    canvas.addEventListener('mousemove', e => handlePointer(e.clientX));
    canvas.addEventListener('mouseleave', () => {
      if (activeIndex !== -1) {
        activeIndex = -1;
        drawChartInternal();
      }
    });
    canvas.addEventListener('click', e => handlePointer(e.clientX));
    canvas.addEventListener('touchstart', e => {
      if (e.touches && e.touches[0]) handlePointer(e.touches[0].clientX);
    }, { passive: true });
  }

  function renderTrendChart(canvas, loans, orderedMonths) {
    if (!canvas || !global.GZFinance) return;
    const series = global.GZFinance.computeMonthlyBreakdown(loans, orderedMonths);
    lastState = { canvas, series };
    activeIndex = -1;
    attachEvents(canvas);
    drawChartInternal();
  }

  function redraw() {
    drawChartInternal();
  }

  global.addEventListener('resize', () => {
    if (lastState) drawChartInternal();
  });

  global.GZChart = Object.freeze({
    renderTrendChart,
    redraw
  });
})(window);

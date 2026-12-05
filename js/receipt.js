/**
 * Usaha GEN Z — High-Resolution PNG Receipt Generator & Share Bridge
 * Supports standard browser download, Android Web Share API, and Median.co / GoNative native bridges.
 */
(function (global) {
  'use strict';

  const DEFAULT_SIGNATURE_SVG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 80'><path d='M40 65 C60 60, 80 20, 100 45 C110 58, 120 40, 150 42 M70 45 C50 42, 35 50, 45 55 C55 60, 65 30, 95 15' stroke='%23065f46' stroke-width='4' fill='none' stroke-linecap='round'/></svg>";

  let latestReceiptBlob = null;
  let latestReceiptFileName = 'Kuitansi.png';
  let latestReceiptDataUrl = '';
  let currentReceiptMeta = null;

  function drawRoundedRect(ctx, x, y, width, height, radius) {
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, radius);
      return;
    }
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function fitText(ctx, text, maxWidth) {
    const str = String(text || '-');
    if (ctx.measureText(str).width <= maxWidth) return str;
    let trimmed = str;
    while (trimmed.length > 3 && ctx.measureText(trimmed + '…').width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    return trimmed + '…';
  }

  function drawCanvasMonogram(ctx, x, y, text) {
    ctx.fillStyle = '#10231b';
    drawRoundedRect(ctx, x, y, 64, 64, 14);
    ctx.fill();
    ctx.fillStyle = '#34d399';
    ctx.font = '800 24px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(text || 'GZ').slice(0, 5), x + 32, y + 40);
    ctx.textAlign = 'left';
  }

  function renderReceiptToCanvas(receiptMeta, settings, onReady) {
    const F = global.GZFinance;
    const canvas = document.createElement('canvas');
    const scale = 2;
    canvas.width = 1100 * scale;
    canvas.height = 1320 * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    const margin = 60;
    const innerX = margin + 45;
    const innerW = 1100 - (margin * 2) - 90;

    ctx.fillStyle = '#e4efe7';
    ctx.fillRect(0, 0, 1100, 1320);

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#c5dccb';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, margin, margin, 1100 - margin * 2, 1320 - margin * 2, 24);
    ctx.fill();
    ctx.stroke();

    const logoImage = settings.logoImage || '';
    const logoText = settings.logoText || 'GZ';
    const brandTitle = settings.brandTitle || 'USAHA GEN Z';
    const adminName = settings.adminName || 'Imam Mohammed';
    const sigSource = settings.adminSignature || DEFAULT_SIGNATURE_SVG;
    const yStart = margin + 50;

    const drawBody = () => {
      let y = yStart;
      ctx.fillStyle = '#112218';
      ctx.font = '800 28px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(brandTitle, innerX + 82, y + 28);

      ctx.fillStyle = '#047857';
      ctx.font = '700 14px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText('BUKTI TRANSAKSI RESMI', innerX + 82, y + 52);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#547160';
      ctx.font = '700 16px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(receiptMeta.noRef, innerX + innerW, y + 28);
      ctx.font = '500 13px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(receiptMeta.printTime, innerX + innerW, y + 50);
      ctx.textAlign = 'left';

      y += 95;
      ctx.fillStyle = '#e8f8f0';
      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, innerX, y, innerW, 46, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#047857';
      ctx.font = '700 15px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KUITANSI BUKTI PINJAMAN & JASA LAYANAN (15%)', innerX + innerW / 2, y + 28);
      ctx.textAlign = 'left';

      y += 70;
      const rows = [
        ['Nama Peminjam', receiptMeta.nama],
        ['Bulan Periode', receiptMeta.bulan],
        ['Tanggal Transaksi', receiptMeta.tgl],
        ['Status Transaksi', receiptMeta.statusLabel],
        ['Catatan', receiptMeta.catatan || '-']
      ];

      rows.forEach(([lbl, val]) => {
        ctx.fillStyle = '#edf5ef';
        drawRoundedRect(ctx, innerX, y, innerW, 46, 11);
        ctx.fill();

        ctx.fillStyle = '#547160';
        ctx.font = '600 15px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.fillText(lbl, innerX + 18, y + 29);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#112218';
        ctx.font = '700 15px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.fillText(fitText(ctx, val, innerW - 220), innerX + innerW - 18, y + 29);
        ctx.textAlign = 'left';
        y += 55;
      });

      y += 10;
      ctx.fillStyle = '#10231b';
      drawRoundedRect(ctx, innerX, y, innerW, 178, 18);
      ctx.fill();

      let iy = y + 38;
      ctx.fillStyle = '#96b3a3';
      ctx.font = '600 16px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText('Pokok Pinjaman', innerX + 26, iy);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 19px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(`Rp ${F.formatRupiah(receiptMeta.pinjaman)}`, innerX + innerW - 26, iy);

      iy += 40;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#96b3a3';
      ctx.font = '600 16px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText('Estimasi Jasa (15%)', innerX + 26, iy);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#34d399';
      ctx.font = '700 19px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(`Rp ${F.formatRupiah(receiptMeta.fee15)}`, innerX + innerW - 26, iy);

      iy += 24;
      ctx.strokeStyle = '#284d3d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(innerX + 26, iy);
      ctx.lineTo(innerX + innerW - 26, iy);
      ctx.stroke();

      iy += 42;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f2f8f5';
      ctx.font = '700 15px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText('TOTAL KEWAJIBAN', innerX + 26, iy);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 26px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(`Rp ${F.formatRupiah(receiptMeta.total)}`, innerX + innerW - 26, iy);

      y += 206;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#547160';
      ctx.font = '600 14px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText('Verifikasi Sistem Lokal:', innerX, y);
      ctx.fillStyle = '#047857';
      ctx.font = '700 15px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText('● Tervalidasi Lokal & Aman', innerX, y + 24);

      const boxW = 215;
      const boxX = innerX + innerW - boxW;
      const boxY = y - 16;

      ctx.fillStyle = '#edf5ef';
      ctx.strokeStyle = '#c5dccb';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, boxX, boxY, boxW, 112, 14);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#547160';
      ctx.font = '600 13px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText('Disetujui Oleh,', boxX + boxW / 2, boxY + 20);

      const finishDraw = () => {
        ctx.strokeStyle = '#a3c4ad';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(boxX + 18, boxY + 79);
        ctx.lineTo(boxX + boxW - 18, boxY + 79);
        ctx.stroke();

        ctx.fillStyle = '#112218';
        ctx.font = '700 14px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(fitText(ctx, adminName, boxW - 24), boxX + boxW / 2, boxY + 98);

        latestReceiptFileName = `Kuitansi_${String(receiptMeta.nama || 'Peminjam').replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
        latestReceiptDataUrl = canvas.toDataURL('image/png');
        canvas.toBlob(blob => {
          latestReceiptBlob = blob;
          onReady({
            fileName: latestReceiptFileName,
            dataUrl: latestReceiptDataUrl,
            blob
          });
        }, 'image/png');
      };

      const sigImg = new Image();
      sigImg.onload = () => {
        ctx.drawImage(sigImg, boxX + 27, boxY + 25, 160, 50);
        finishDraw();
      };
      sigImg.onerror = () => {
        console.warn('[GZReceipt] Tanda tangan gagal dimuat pada canvas, melanjutkan tanpa gambar.');
        finishDraw();
      };
      sigImg.src = sigSource;
    };

    if (logoImage) {
      const logoImg = new Image();
      logoImg.onload = () => {
        ctx.save();
        drawRoundedRect(ctx, innerX, yStart, 64, 64, 14);
        ctx.clip();
        ctx.drawImage(logoImg, innerX, yStart, 64, 64);
        ctx.restore();
        drawBody();
      };
      logoImg.onerror = () => {
        drawCanvasMonogram(ctx, innerX, yStart, logoText);
        drawBody();
      };
      logoImg.src = logoImage;
    } else {
      drawCanvasMonogram(ctx, innerX, yStart, logoText);
      drawBody();
    }
  }

  function prepareReceiptData(item, settings) {
    const F = global.GZFinance;
    const c = F.classifyLoanItem(item);
    currentReceiptMeta = {
      id: item.id,
      nama: item.nama,
      bulan: item.bulan,
      tgl: item.tgl,
      statusLabel: item.sisa,
      catatan: item.catatan || '-',
      pinjaman: c.pinjaman,
      fee15: c.fee15,
      total: c.total,
      noRef: `REF: #${String(item.no).padStart(3, '0')}/${String(item.bulan).substring(0, 3).toUpperCase()}`,
      printTime: 'Dicetak: ' + new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
    };
    return { meta: currentReceiptMeta, settings };
  }

  function generatePNG(item, settings, onReady) {
    const prepared = prepareReceiptData(item, settings);
    renderReceiptToCanvas(prepared.meta, prepared.settings, onReady);
  }

  function triggerDownload(e) {
    if (!latestReceiptDataUrl) return;
    if (global.median && global.median.share && global.median.share.downloadFile) {
      if (e) e.preventDefault();
      global.median.share.downloadFile({ url: latestReceiptDataUrl, filename: latestReceiptFileName });
      return true;
    }
    if (global.gonative && global.gonative.share && global.gonative.share.downloadFile) {
      if (e) e.preventDefault();
      global.gonative.share.downloadFile({ url: latestReceiptDataUrl, filename: latestReceiptFileName });
      return true;
    }
    return false;
  }

  async function shareReceiptFile(onNotify) {
    if (!latestReceiptBlob) {
      if (onNotify) onNotify('Info', 'Gambar kuitansi belum siap.');
      return;
    }
    try {
      const file = new File([latestReceiptBlob], latestReceiptFileName, { type: 'image/png' });
      if (global.navigator && global.navigator.canShare && global.navigator.canShare({ files: [file] })) {
        await global.navigator.share({ files: [file], title: latestReceiptFileName });
      } else if (onNotify) {
        onNotify('Info', 'Gunakan tombol Unduh Kuitansi PNG untuk menyimpan gambar ke perangkat.');
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      console.warn('[GZReceipt] Web Share gagal:', err.message);
      if (onNotify) onNotify('Info', 'Berbagi file tidak tersedia di browser ini. Gunakan tombol Unduh Kuitansi PNG.');
    }
  }

  global.GZReceipt = Object.freeze({
    DEFAULT_SIGNATURE_SVG,
    prepareReceiptData,
    generatePNG,
    triggerDownload,
    shareReceiptFile,
    getLatestDataUrl: () => latestReceiptDataUrl,
    getLatestFileName: () => latestReceiptFileName
  });
})(window);

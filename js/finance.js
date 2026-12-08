/**
 * Usaha GEN Z — Core Finance & Domain Logic
 * Pure client-side business calculations migrated from kode.gs & Index.html.
 */
(function (global) {
  'use strict';

  const MONTHS_ID = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']);
  const MONTH_MAP = Object.freeze({
    Jan: '01', Feb: '02', Mar: '03', Apr: '04', Mei: '05', Jun: '06',
    Jul: '07', Agu: '08', Sep: '09', Okt: '10', Nov: '11', Des: '12'
  });
  const TENOR_DAYS = 30;
  const FEE_RATE_TOTAL = 0.15;
  const FEE_RATE_PENGELOLA = 0.10;
  const FEE_RATE_SEDEKAH = 0.03;
  const FEE_RATE_DARURAT = 0.02;

  function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRupiah(num) {
    return new Intl.NumberFormat('id-ID').format(Math.round(Number(num) || 0));
  }

  function getInitials(name) {
    const clean = String(name || '?').trim();
    if (!clean) return '?';
    const parts = clean.split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function toLocalMidnight(dateObj) {
    return new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  }

  /**
   * Parses ISO (YYYY-MM-DD), ID display (DD-MMM-YYYY), or Date into local midnight Date.
   */
  function parseDateInput(input) {
    if (!input) return null;
    if (input instanceof Date && !Number.isNaN(input.getTime())) {
      return toLocalMidnight(input);
    }
    const str = String(input).trim();
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
    if (isoMatch) {
      const y = Number(isoMatch[1]);
      const m = Number(isoMatch[2]) - 1;
      const d = Number(isoMatch[3]);
      const dt = new Date(y, m, d);
      return Number.isNaN(dt.getTime()) ? null : toLocalMidnight(dt);
    }

    const idMatch = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(str);
    if (idMatch) {
      const day = Number(idMatch[1]);
      const monKey = idMatch[2].charAt(0).toUpperCase() + idMatch[2].slice(1).toLowerCase();
      const monStr = MONTH_MAP[monKey];
      const year = Number(idMatch[3]);
      if (monStr) {
        const dt = new Date(year, Number(monStr) - 1, day);
        return Number.isNaN(dt.getTime()) ? null : toLocalMidnight(dt);
      }
    }

    const parsed = new Date(str);
    return Number.isNaN(parsed.getTime()) ? null : toLocalMidnight(parsed);
  }

  function toIsoDate(input) {
    const dt = parseDateInput(input) || toLocalMidnight(new Date());
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatDateID(input) {
    const dt = parseDateInput(input);
    if (!dt) return input ? String(input) : '';
    const day = String(dt.getDate()).padStart(2, '0');
    return `${day}-${MONTHS_ID[dt.getMonth()]}-${dt.getFullYear()}`;
  }

  function computeDueMeta(tglInput, isPaid, referenceDate) {
    const pinjamDate = parseDateInput(tglInput) || toLocalMidnight(new Date());
    const tempoDate = new Date(pinjamDate.getTime());
    tempoDate.setDate(tempoDate.getDate() + TENOR_DAYS);

    const today = referenceDate ? toLocalMidnight(referenceDate) : toLocalMidnight(new Date());
    const diffDays = Math.ceil((tempoDate.getTime() - today.getTime()) / 86400000);

    let sisa = '';
    let statusKind = 'active';
    let riskLevel = 'Rendah';

    if (isPaid) {
      sisa = 'Lunas';
      statusKind = 'paid';
      riskLevel = 'Selesai';
    } else if (diffDays <= 0) {
      sisa = 'Jatuh Tempo';
      statusKind = 'overdue';
      riskLevel = 'Tinggi';
    } else {
      sisa = `${diffDays} Hari`;
      statusKind = 'active';
      riskLevel = 'Rendah';
    }

    return {
      tglIso: toIsoDate(pinjamDate),
      tglDisplay: formatDateID(pinjamDate),
      tempoIso: toIsoDate(tempoDate),
      tempoDisplay: formatDateID(tempoDate),
      diffDays,
      sisa,
      statusKind,
      riskLevel,
      isPaid: Boolean(isPaid),
      isOverdue: statusKind === 'overdue'
    };
  }

  function calculateFeeBreakdown(pinjaman) {
    const principal = Math.max(0, Math.round(Number(pinjaman) || 0));
    const fee15 = Math.round(principal * FEE_RATE_TOTAL);
    const pengelola = Math.round(principal * FEE_RATE_PENGELOLA);
    const sedekah = Math.round(principal * FEE_RATE_SEDEKAH);
    const darurat = Math.round(principal * FEE_RATE_DARURAT);
    return {
      pinjaman: principal,
      fee15,
      pengelola,
      sedekah,
      darurat,
      total: principal + fee15
    };
  }

  function isSafeWebUrl(url) {
    const s = String(url || '').trim();
    return Boolean(s && /^https?:\/\//i.test(s));
  }

  function isSafeImageSrc(src) {
    const s = String(src || '').trim();
    return Boolean(s && (/^https?:\/\//i.test(s) || /^data:image\/(png|jpeg|jpg|webp|svg\+xml);/i.test(s)));
  }

  function extractLinks(input) {
    if (Array.isArray(input)) {
      const cleaned = [];
      input.forEach(item => {
        extractLinks(item).forEach(u => {
          if (!cleaned.includes(u)) cleaned.push(u);
        });
      });
      return cleaned;
    }
    const matches = String(input || '').match(/(https?:\/\/[^\s"'<>]+)/gi) || [];
    return [...new Set(matches.map(s => s.trim()).filter(Boolean))];
  }

  function normalizeMonthLabel(rawName) {
    const clean = String(rawName || '').trim().replace(/\s+/g, ' ');
    if (!clean) return '';
    return clean
      .split(' ')
      .map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(' ');
  }

  function generateId(prefix) {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return `${prefix || 'loan'}_${global.crypto.randomUUID()}`;
    }
    return `${prefix || 'loan'}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function normalizeLoanRecord(raw, fallbackNo, referenceDate) {
    const safeRaw = raw && typeof raw === 'object' ? raw : {};
    const fees = calculateFeeBreakdown(safeRaw.pinjaman);
    const paidFlag = typeof safeRaw.isPaid === 'boolean'
      ? safeRaw.isPaid
      : String(safeRaw.sisa || '').toLowerCase().includes('lunas');
    const due = computeDueMeta(safeRaw.tglIso || safeRaw.tgl, paidFlag, referenceDate);

    return {
      id: safeRaw.id ? String(safeRaw.id) : generateId('ln'),
      bulan: normalizeMonthLabel(safeRaw.bulan) || `${MONTHS_ID[new Date().getMonth()]} ${new Date().getFullYear()}`,
      no: Number(safeRaw.no) > 0 ? Number(safeRaw.no) : (Number(fallbackNo) || 1),
      tglIso: due.tglIso,
      tgl: due.tglDisplay,
      tempoIso: due.tempoIso,
      tempo: due.tempoDisplay,
      sisa: due.sisa,
      isPaid: due.isPaid,
      nama: String(safeRaw.nama || '').trim(),
      pinjaman: fees.pinjaman,
      fee15: fees.fee15,
      pengelola: fees.pengelola,
      sedekah: fees.sedekah,
      darurat: fees.darurat,
      evidence: extractLinks(safeRaw.evidence),
      catatan: String(safeRaw.catatan || '').trim(),
      paidAt: safeRaw.paidAt || null,
      createdAt: safeRaw.createdAt || new Date().toISOString(),
      updatedAt: safeRaw.updatedAt || new Date().toISOString()
    };
  }

  function classifyLoanItem(item) {
    const pinjaman = Math.max(0, Number(item && item.pinjaman) || 0);
    const fee15 = Math.max(0, Number(item && item.fee15) || Math.round(pinjaman * FEE_RATE_TOTAL));
    const total = pinjaman + fee15;
    const isPaid = Boolean(item && item.isPaid) || String(item && item.sisa || '').toLowerCase().includes('lunas');
    const isOverdue = !isPaid && String(item && item.sisa || '').toLowerCase().includes('jatuh tempo');
    return { pinjaman, fee15, total, isPaid, isOverdue };
  }

  function computeLoanMetrics(items) {
    const list = Array.isArray(items) ? items : [];
    let modal = 0;
    let fee = 0;
    let kembali = 0;
    let piutang = 0;
    let overdueNominal = 0;
    let feeLunas = 0;
    let countLunas = 0;
    let countAman = 0;
    let countTempo = 0;
    const overdueItems = [];

    list.forEach(item => {
      const c = classifyLoanItem(item);
      modal += c.pinjaman;
      fee += c.fee15;
      if (c.isPaid) {
        kembali += c.total;
        feeLunas += c.fee15;
        countLunas++;
      } else {
        piutang += c.total;
        if (c.isOverdue) {
          countTempo++;
          overdueNominal += c.total;
          overdueItems.push(item);
        } else {
          countAman++;
        }
      }
    });

    const omzet = modal + fee;
    const returnPct = omzet > 0 ? Math.min(100, Math.round((kembali / omzet) * 100)) : 0;
    const pengelola = Math.round(fee * (10 / 15));
    const sedekah = Math.round(fee * (3 / 15));
    const darurat = Math.round(fee * (2 / 15));
    const sedekahRealized = Math.round(feeLunas * (3 / 15));
    const sedekahPct = sedekah > 0 ? Math.min(100, Math.round((sedekahRealized / sedekah) * 100)) : 0;

    let liquidityScore = 0;
    let healthLabel = 'Kosong';
    if (list.length > 0) {
      const lunasRatio = omzet > 0 ? (kembali / omzet) : 0;
      liquidityScore = Math.max(
        0,
        Math.min(100, Math.round((lunasRatio * 85) + 15 - ((countTempo / list.length) * 35)))
      );
      healthLabel = liquidityScore >= 75 ? 'Sangat Sehat' : (liquidityScore >= 45 ? 'Pantau' : 'Risiko Tinggi');
    }

    return {
      modal,
      fee,
      kembali,
      piutang,
      omzet,
      returnPct,
      overdueNominal,
      overdueItems,
      countLunas,
      countAman,
      countTempo,
      feeLunas,
      pengelola,
      sedekah,
      darurat,
      sedekahRealized,
      sedekahPct,
      liquidityScore,
      healthLabel
    };
  }

  function formatMonthLabelFromDate(input) {
    const dt = parseDateInput(input) || toLocalMidnight(new Date());
    return `${MONTHS_ID[dt.getMonth()]} ${dt.getFullYear()}`;
  }

  function getMonthSortKey(label) {
    const norm = normalizeMonthLabel(label);
    const alias = {
      jan: 0, januari: 0, january: 0,
      feb: 1, februari: 1, february: 1,
      mar: 2, maret: 2, march: 2,
      apr: 3, april: 3,
      mei: 4, may: 4,
      jun: 5, juni: 5, june: 5,
      jul: 6, juli: 6, july: 6,
      agu: 7, agustus: 7, aug: 7, august: 7,
      sep: 8, sept: 8, september: 8,
      okt: 9, oktober: 9, oct: 9, october: 9,
      nov: 10, november: 10,
      des: 11, desember: 11, dec: 11, december: 11
    };
    const m = norm.match(/^([A-Za-z]+)\s+(\d{2,4})$/);
    if (m) {
      const mIdx = alias[m[1].toLowerCase()];
      let yr = Number(m[2]);
      if (yr < 100) yr += 2000;
      if (mIdx !== undefined && Number.isFinite(yr)) {
        return yr * 12 + mIdx;
      }
    }
    return Number.MAX_SAFE_INTEGER;
  }

  function sortMonths(months) {
    const unique = [];
    (months || []).forEach(m => {
      const norm = normalizeMonthLabel(m);
      if (norm && !unique.includes(norm)) unique.push(norm);
    });
    return unique.sort((a, b) => {
      const ka = getMonthSortKey(a);
      const kb = getMonthSortKey(b);
      if (ka !== kb) return ka - kb;
      return a.localeCompare(b, 'id');
    });
  }

  function computeMonthlyBreakdown(loans, orderedMonths) {
    const safeLoans = Array.isArray(loans) ? loans : [];
    const seen = [];
    if (Array.isArray(orderedMonths)) {
      orderedMonths.forEach(m => {
        if (m && !seen.includes(m)) seen.push(m);
      });
    }
    safeLoans.forEach(item => {
      if (item.bulan && !seen.includes(item.bulan)) seen.push(item.bulan);
    });

    return sortMonths(seen)
      .map(bulan => {
        const subset = safeLoans.filter(i => i.bulan === bulan);
        if (!subset.length) return null;
        const m = computeLoanMetrics(subset);
        return {
          bulan,
          count: subset.length,
          modal: m.modal,
          fee15: m.fee,
          pengelola: m.pengelola,
          sedekah: m.sedekah,
          darurat: m.darurat,
          kembali: m.kembali,
          piutang: m.piutang,
          countTempo: m.countTempo,
          overdueNominal: m.overdueNominal
        };
      })
      .filter(Boolean);
  }

  function buildWAMessage(item, brandTitle) {
    const brand = String(brandTitle || 'USAHA GEN Z').trim();
    const c = classifyLoanItem(item);
    return `Halo Kak ${item.nama}, izin menginformasikan dari ${brand} terkait pinjaman periode ${item.bulan} (Tgl ${item.tgl}) sebesar Rp ${formatRupiah(c.pinjaman)} + jasa Rp ${formatRupiah(c.fee15)} (Total Rp ${formatRupiah(c.total)}) telah memasuki masa jatuh tempo. Mohon konfirmasinya jika sudah melakukan pembayaran. Terima kasih.`;
  }

  function buildWhatsAppUrl(message) {
    return `https://wa.me/?text=${encodeURIComponent(String(message || ''))}`;
  }

  global.GZFinance = Object.freeze({
    MONTHS_ID,
    MONTH_MAP,
    TENOR_DAYS,
    escapeHTML,
    formatRupiah,
    getInitials,
    parseDateInput,
    toIsoDate,
    formatDateID,
    computeDueMeta,
    calculateFeeBreakdown,
    isSafeWebUrl,
    isSafeImageSrc,
    extractLinks,
    normalizeMonthLabel,
    formatMonthLabelFromDate,
    getMonthSortKey,
    sortMonths,
    generateId,
    normalizeLoanRecord,
    classifyLoanItem,
    computeLoanMetrics,
    computeMonthlyBreakdown,
    buildWAMessage,
    buildWhatsAppUrl
  });
})(window);

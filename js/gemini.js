/**
 * Usaha GEN Z — Client-side Gemini AI Finance Analyst + Offline Fallback
 * Replaces UrlFetchApp & PropertiesService in kode.gs with direct browser fetch & local analyzer.
 */
(function (global) {
  'use strict';

  const DEFAULT_MODEL = 'gemini-3.8-flash';
  const ALLOWED_MODELS = Object.freeze(['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-4-hydrogen']);

  function getFinance() {
    return global.GZFinance;
  }

  function buildFinancialContextForGemini(loans) {
    const F = getFinance();
    const list = Array.isArray(loans) ? loans : [];
    const m = F.computeLoanMetrics(list);

    const aktif = list
      .filter(i => !F.classifyLoanItem(i).isPaid)
      .sort((a, b) => F.classifyLoanItem(b).total - F.classifyLoanItem(a).total)
      .map(d => {
        const c = F.classifyLoanItem(d);
        return {
          nama: d.nama,
          bulan: d.bulan,
          tgl: d.tgl,
          pokok: c.pinjaman,
          fee_15_persen: c.fee15,
          total_tagihan: c.total,
          status: d.sisa,
          catatan: d.catatan || ''
        };
      });

    const lunas = list
      .filter(i => F.classifyLoanItem(i).isPaid)
      .slice(-15)
      .map(d => {
        const c = F.classifyLoanItem(d);
        return {
          nama: d.nama,
          bulan: d.bulan,
          tgl: d.tgl,
          pokok: c.pinjaman,
          total_dibayar: c.total
        };
      });

    const monthsInScope = [...new Set(list.map(i => i.bulan))];
    const rekapBulanan = monthsInScope.map(bln => {
      const sub = list.filter(i => i.bulan === bln);
      const sm = F.computeLoanMetrics(sub);
      return {
        bulan: bln,
        transaksi: sub.length,
        modal_keluar: sm.modal,
        jasa_15_persen: sm.fee,
        dana_kembali: sm.kembali,
        piutang_beredar: sm.piutang,
        jatuh_tempo_count: sm.countTempo,
        jatuh_tempo_nominal: sm.overdueNominal
      };
    });

    return {
      tanggal_hari_ini: new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
      ringkasan: {
        total_transaksi: list.length,
        total_modal_keluar: m.modal,
        total_jasa_15_persen: m.fee,
        total_omzet: m.omzet,
        dana_sudah_kembali: m.kembali,
        rasio_pengembalian_persen: m.returnPct,
        piutang_beredar_belum_lunas: m.piutang,
        jumlah_debitur_lunas: m.countLunas,
        jumlah_debitur_aktif_aman: m.countAman,
        jumlah_jatuh_tempo: m.countTempo,
        nominal_jatuh_tempo: m.overdueNominal
      },
      alokasi_jasa: {
        potensi_pengelola_10_persen: m.pengelola,
        potensi_sedekah_3_persen: m.sedekah,
        potensi_darurat_2_persen: m.darurat,
        realisasi_pengelola_dari_lunas: Math.round(m.feeLunas * (10 / 15)),
        realisasi_sedekah_dari_lunas: m.sedekahRealized,
        realisasi_darurat_dari_lunas: Math.round(m.feeLunas * (2 / 15))
      },
      rekap_per_bulan: rekapBulanan,
      debitur_aktif_belum_lunas: aktif,
      debitur_lunas_terbaru: lunas
    };
  }

  function buildLocalFallbackReply(question, periodLabel, loans) {
    const F = getFinance();
    const list = Array.isArray(loans) ? loans : [];
    const m = F.computeLoanMetrics(list);

    if (!list.length) {
      return `Belum ada transaksi pada periode <strong>${F.escapeHTML(periodLabel)}</strong>.`;
    }

    const q = String(question || '').toLowerCase();

    const matchedDebtor = list.find(d => {
      const nameLower = String(d.nama || '').toLowerCase().trim();
      return nameLower.length >= 3 && q.includes(nameLower);
    });
    if (matchedDebtor) {
      const c = F.classifyLoanItem(matchedDebtor);
      return `<strong>Detail Debitur ${F.escapeHTML(matchedDebtor.nama)} (${F.escapeHTML(matchedDebtor.bulan)}):</strong><br>• Status: <strong>${F.escapeHTML(matchedDebtor.sisa)}</strong> (Tgl Pinjam: ${F.escapeHTML(matchedDebtor.tgl)})<br>• Pokok Pinjaman: <strong>Rp ${F.formatRupiah(c.pinjaman)}</strong><br>• Jasa 15%: <strong>Rp ${F.formatRupiah(c.fee15)}</strong><br>• Total Kewajiban: <strong>Rp ${F.formatRupiah(c.total)}</strong>`;
    }

    if (q.includes('terbesar') || q.includes('konsentrasi')) {
      const top3 = list
        .filter(i => !F.classifyLoanItem(i).isPaid)
        .sort((a, b) => F.classifyLoanItem(b).total - F.classifyLoanItem(a).total)
        .slice(0, 3);
      if (!top3.length) {
        return `Seluruh pinjaman pada periode <strong>${F.escapeHTML(periodLabel)}</strong> sudah berstatus Lunas.`;
      }
      const lines = top3.map((d, idx) => `${idx + 1}. <strong>${F.escapeHTML(d.nama)}</strong> — Tagihan Rp ${F.formatRupiah(F.classifyLoanItem(d).total)} (${F.escapeHTML(d.sisa)})`);
      return `<strong>3 Debitur Aktif Terbesar (${F.escapeHTML(periodLabel)}):</strong><br>${lines.join('<br>')}`;
    }

    if (q.includes('bagi hasil') || q.includes('sedekah') || q.includes('pengelola') || q.includes('darurat')) {
      return `<strong>Proyeksi Alokasi Jasa 15% (${F.escapeHTML(periodLabel)}):</strong><br>• Total Jasa (15%): <strong>Rp ${F.formatRupiah(m.fee)}</strong><br>• Pengelola (10%): <strong>Rp ${F.formatRupiah(m.pengelola)}</strong><br>• Sedekah (3%): <strong>Rp ${F.formatRupiah(m.sedekah)}</strong><br>• Dana Darurat (2%): <strong>Rp ${F.formatRupiah(m.darurat)}</strong>`;
    }

    if (q.includes('plafon') || q.includes('batas') || q.includes('aman')) {
      const safeCap = Math.max(0, Math.round((m.kembali - m.overdueNominal) * 0.7));
      return `<strong>Estimasi Plafon Pinjaman Baru (${F.escapeHTML(periodLabel)}):</strong><br>• Dana Kembali (Lunas): <strong>Rp ${F.formatRupiah(m.kembali)}</strong><br>• Dana Tertahan Jatuh Tempo: <strong>Rp ${F.formatRupiah(m.overdueNominal)}</strong><br>• Batas Aman Penyaluran Baru (70% likuiditas bersih): <strong>Rp ${F.formatRupiah(safeCap)}</strong>`;
    }

    return `<strong>Audit Ringkas (${F.escapeHTML(periodLabel)}):</strong><br>• Total <strong>${list.length}</strong> transaksi dengan modal keluar <strong>Rp ${F.formatRupiah(m.modal)}</strong>.<br>• Dana kembali: <strong>Rp ${F.formatRupiah(m.kembali)}</strong> (${m.countLunas} lunas, rasio ${m.returnPct}%).<br>• Piutang beredar: <strong>Rp ${F.formatRupiah(m.piutang)}</strong> (${m.countAman} aman, ${m.countTempo} jatuh tempo senilai Rp ${F.formatRupiah(m.overdueNominal)}).`;
  }

  async function testConnection(apiKey, modelName) {
    const cleanKey = String(apiKey || '').trim();
    if (!cleanKey) {
      return { success: false, message: 'API Key belum tersimpan.' };
    }
    if (global.navigator && global.navigator.onLine === false) {
      return { success: false, message: 'Perangkat sedang offline. Sambungkan internet untuk menguji API Key.' };
    }

    const model = ALLOWED_MODELS.includes(modelName) ? modelName : DEFAULT_MODEL;
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}?key=${encodeURIComponent(cleanKey)}`;
      const res = await fetch(url, { method: 'GET' });
      const json = await res.json();
      if (res.ok && json && json.name) {
        return { success: true, message: `API Key valid dan terhubung ke ${model}.` };
      }
      const errMsg = json && json.error ? json.error.message : `Verifikasi API Key gagal (HTTP ${res.status}).`;
      return { success: false, message: errMsg };
    } catch (err) {
      return { success: false, message: err.message || 'Gagal menghubungi endpoint Gemini.' };
    }
  }

  async function askFinanceAI(question, periodLabel, loans, chatHistory, apiKey, modelName) {
    const cleanKey = String(apiKey || '').trim();
    if (!cleanKey) {
      return { success: false, code: 'NO_KEY', message: 'API Key Gemini belum diatur di Pengaturan Admin.' };
    }
    if (global.navigator && global.navigator.onLine === false) {
      return { success: false, code: 'OFFLINE', message: 'Perangkat offline — menggunakan analisis lokal.' };
    }

    const model = ALLOWED_MODELS.includes(modelName) ? modelName : DEFAULT_MODEL;
    const financialContext = buildFinancialContextForGemini(loans);

    const systemPrompt = [
      'Anda adalah analis keuangan mikro untuk aplikasi "Usaha GEN Z Enterprise Finance".',
      'Skema bisnis: jasa pinjaman 15% dari pokok pinjaman, dibagi menjadi 10% Pengelola (2/3 jasa), 3% Sedekah (1/5 jasa), dan 2% Dana Darurat (2/15 jasa). Tenor standar 30 hari.',
      'Aturan analisis wajib:',
      '1. Gunakan HANYA angka dari data JSON yang diberikan. Jangan mengarang nominal atau nama debitur.',
      '2. Jika menghitung saran plafon pinjaman baru yang aman, dasarkan pada dana yang sudah kembali, rasio likuiditas, serta kurangi risiko dari nominal jatuh tempo yang masih tertahan.',
      '3. Jika diminta membuat pesan penagihan WhatsApp, tulis pesan yang sopan, jelas, dan mencantumkan rincian pokok serta jasa.',
      '4. Jawab dalam bahasa Indonesia yang ringkas, terstruktur dengan poin-poin singkat, dan langsung pada inti analisis.'
    ].join('\n');

    const contents = [];
    const safeHistory = Array.isArray(chatHistory) ? chatHistory.slice(-6) : [];
    safeHistory.forEach(item => {
      if (item && item.text && (item.role === 'user' || item.role === 'model')) {
        contents.push({
          role: item.role,
          parts: [{ text: String(item.text) }]
        });
      }
    });

    const currentPrompt = [
      `Periode Aktif: ${periodLabel}`,
      'Data Keuangan Terkini (JSON):',
      JSON.stringify(financialContext),
      '',
      `Pertanyaan Pengguna: ${question}`
    ].join('\n');

    contents.push({
      role: 'user',
      parts: [{ text: currentPrompt }]
    });

    const payload = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 2048
      }
    };

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cleanKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const json = await res.json();
      if (res.ok) {
        const parts = json && json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts;
        const answer = parts ? parts.map(p => p.text || '').join('').trim() : '';
        if (!answer) {
          return { success: false, code: 'EMPTY', message: 'Model tidak mengembalikan teks jawaban.' };
        }
        return { success: true, answer };
      }

      const errMsg = json && json.error ? json.error.message : `Server Gemini merespons HTTP ${res.status}.`;
      return { success: false, code: res.status, message: errMsg };
    } catch (err) {
      return { success: false, code: 'NETWORK_ERROR', message: err.message || 'Gagal menghubungi server Gemini.' };
    }
  }

  function formatAIMarkdown(raw) {
    const F = getFinance();
    let html = F.escapeHTML(raw);
    html = html.replace(/^###\s+(.+)$/gm, '<div style="font-weight:800; font-size:14px; margin:8px 0 4px; color:var(--accent-text);">$1</div>');
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*([^*\n]+?)\*/g, '<em>$1</em>');
    html = html.replace(/^\s*[\*\-]\s+/gm, '• ');
    html = html.replace(/\n/g, '<br>');
    return html;
  }

  global.GZGemini = Object.freeze({
    DEFAULT_MODEL,
    ALLOWED_MODELS,
    buildFinancialContextForGemini,
    buildLocalFallbackReply,
    testConnection,
    askFinanceAI,
    formatAIMarkdown
  });
})(window);

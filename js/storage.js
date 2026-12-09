/**
 * Usaha GEN Z — Local Persistence Layer (IndexedDB + localStorage Fallback + JSON Backup/Restore)
 * Replaces all Google Spreadsheet / Apps Script PropertiesService / LockService dependencies.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'UsahaGenZDB';
  const DB_VERSION = 1;
  const STORE_COLLECTIONS = 'collections';
  const STORE_LOGS = 'logs';
  const FALLBACK_STORAGE_KEY = 'gz_standalone_db_v1';
  const APP_SCHEMA_ID = 'usaha-gen-z';
  const SCHEMA_VERSION = 1;

  const DEFAULT_SETTINGS = Object.freeze({
    brandTitle: 'USAHA GEN Z',
    logoText: 'GZ',
    adminName: 'Imam Mohammed',
    logoImage: '',
    adminSignature: '',
    pin: '200299',
    theme: 'light',
    sidebarCollapsed: false,
    geminiApiKey: '',
    geminiModel: 'gemini-3.8-flash',
    reminderIntervalMinutes: 0,
    notificationsEnabled: false,
    lastDailyCheckDate: ''
  });

  let dbInstance = null;
  let memoryCache = null;

  function cloneData(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function getFinance() {
    if (!global.GZFinance) {
      throw new Error('GZFinance module must be loaded before GZStorage.');
    }
    return global.GZFinance;
  }

  function offsetDateIso(daysDelta) {
    const dt = new Date();
    dt.setDate(dt.getDate() + daysDelta);
    return getFinance().toIsoDate(dt);
  }

  function formatMonthOffset(monthsOffset) {
    const F = getFinance();
    const dt = new Date();
    dt.setDate(1);
    dt.setMonth(dt.getMonth() + monthsOffset);
    return `${F.MONTHS_ID[dt.getMonth()]} ${dt.getFullYear()}`;
  }

  function createStarterDataset() {
    const F = getFinance();
    const mPrev2 = formatMonthOffset(-2);
    const mPrev1 = formatMonthOffset(-1);
    const mCurr = formatMonthOffset(0);
    const months = [...new Set([mPrev2, mPrev1, mCurr])];

    const rawStarterLoans = [
      {
        id: 'demo_loan_01',
        bulan: mPrev2,
        no: 1,
        tglIso: offsetDateIso(-55),
        isPaid: true,
        paidAt: new Date(Date.now() - 25 * 86400000).toISOString(),
        nama: 'Raka Pratama',
        pinjaman: 1500000,
        evidence: ['https://example.com/bukti-transfer-raka'],
        catatan: 'Modal usaha kopi keliling (Lunas tepat waktu)'
      },
      {
        id: 'demo_loan_02',
        bulan: mPrev1,
        no: 1,
        tglIso: offsetDateIso(-36),
        isPaid: false,
        nama: 'Nadia Safitri',
        pinjaman: 1000000,
        evidence: ['https://example.com/bukti-transfer-nadia'],
        catatan: 'Stok produk kecantikan — perlu follow up pelunasan'
      },
      {
        id: 'demo_loan_03',
        bulan: mPrev1,
        no: 2,
        tglIso: offsetDateIso(-32),
        isPaid: true,
        paidAt: new Date(Date.now() - 3 * 86400000).toISOString(),
        nama: 'Dimas Wijaya',
        pinjaman: 800000,
        evidence: ['https://example.com/bukti-transfer-dimas'],
        catatan: 'Pembelian perlengkapan desain'
      },
      {
        id: 'demo_loan_04',
        bulan: mCurr,
        no: 1,
        tglIso: offsetDateIso(-12),
        isPaid: false,
        nama: 'Siti Aisyah',
        pinjaman: 2000000,
        evidence: ['https://example.com/bukti-transfer-aisyah'],
        catatan: 'Ekspansi katering harian'
      },
      {
        id: 'demo_loan_05',
        bulan: mCurr,
        no: 2,
        tglIso: offsetDateIso(-5),
        isPaid: false,
        nama: 'Bima Ramadhan',
        pinjaman: 1200000,
        evidence: ['https://example.com/bukti-transfer-bima'],
        catatan: 'Tambahan modal aksesoris HP'
      }
    ];

    return {
      months,
      loans: rawStarterLoans.map((item, idx) => F.normalizeLoanRecord(item, idx + 1)),
      meta: {
        initialized: true,
        seededDemo: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    };
  }

  function readLegacySettings() {
    const legacy = {};
    try {
      const map = {
        adminName: 'gz_admin_name',
        logoImage: 'gz_logo_image',
        logoText: 'gz_logo_text',
        brandTitle: 'gz_brand_title',
        adminSignature: 'gz_admin_signature',
        pin: 'gz_pin',
        theme: 'theme'
      };
      Object.keys(map).forEach(prop => {
        const val = global.localStorage.getItem(map[prop]);
        if (val !== null && val !== '') legacy[prop] = val;
      });
      const collapsed = global.localStorage.getItem('gz_sidebar_collapsed');
      if (collapsed !== null) legacy.sidebarCollapsed = collapsed === '1';
    } catch (err) {
      console.warn('[GZStorage] Gagal membaca legacy localStorage:', err.message);
    }
    return legacy;
  }

  function openIndexedDB() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error('IndexedDB tidak didukung pada lingkungan ini.'));
        return;
      }
      try {
        const request = global.indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = event => {
          const db = event.target.result;
          if (!db.objectStoreNames.contains(STORE_COLLECTIONS)) {
            db.createObjectStore(STORE_COLLECTIONS, { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains(STORE_LOGS)) {
            db.createObjectStore(STORE_LOGS, { keyPath: 'id', autoIncrement: true });
          }
        };
        request.onsuccess = event => resolve(event.target.result);
        request.onerror = () => reject(request.error || new Error('Gagal membuka IndexedDB.'));
        request.onblocked = () => reject(new Error('Koneksi IndexedDB sedang diblokir tab lain.'));
      } catch (err) {
        reject(err);
      }
    });
  }

  function idbGetCollection(db, key) {
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction([STORE_COLLECTIONS], 'readonly');
        const store = tx.objectStore(STORE_COLLECTIONS);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result ? req.result.value : null);
        req.onerror = () => reject(req.error || new Error(`Gagal membaca ${key} dari IndexedDB.`));
      } catch (err) {
        reject(err);
      }
    });
  }

  function idbSetCollection(db, key, value) {
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction([STORE_COLLECTIONS], 'readwrite');
        const store = tx.objectStore(STORE_COLLECTIONS);
        const req = store.put({ key, value, updatedAt: new Date().toISOString() });
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error || new Error(`Gagal menyimpan ${key} ke IndexedDB.`));
      } catch (err) {
        reject(err);
      }
    });
  }

  function readFallbackSnapshot() {
    try {
      const raw = global.localStorage.getItem(FALLBACK_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) {
      console.warn('[GZStorage] Gagal membaca snapshot localStorage:', err.message);
      return null;
    }
  }

  function writeFallbackSnapshot(state) {
    try {
      global.localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.warn('[GZStorage] Gagal menulis mirror localStorage:', err.message);
      return false;
    }
  }

  async function persistAllState(state) {
    const F = getFinance();
    state.meta = Object.assign({}, state.meta || {}, {
      initialized: true,
      updatedAt: new Date().toISOString()
    });
    state.loans = (state.loans || []).map((loan, idx) => F.normalizeLoanRecord(loan, idx + 1));
    state.months = syncMonthsWithLoans(state.months || [], state.loans);
    memoryCache = cloneData(state);

    writeFallbackSnapshot(memoryCache);

    if (dbInstance) {
      await Promise.all([
        idbSetCollection(dbInstance, 'months', memoryCache.months),
        idbSetCollection(dbInstance, 'loans', memoryCache.loans),
        idbSetCollection(dbInstance, 'settings', memoryCache.settings),
        idbSetCollection(dbInstance, 'meta', memoryCache.meta),
        idbSetCollection(dbInstance, 'logs', memoryCache.logs || [])
      ]);
    }

    try {
      global.localStorage.setItem('theme', memoryCache.settings.theme || 'light');
      global.localStorage.removeItem('gz_pin');
      global.localStorage.setItem('gz_sidebar_collapsed', memoryCache.settings.sidebarCollapsed ? '1' : '0');
    } catch (err) {
      console.warn('[GZStorage] Sinkronisasi preferensi UI gagal:', err.message);
    }

    return cloneData(memoryCache);
  }

  function syncMonthsWithLoans(months, loans) {
    const list = [];
    (months || []).forEach(m => {
      const norm = getFinance().normalizeMonthLabel(m);
      if (norm && !list.includes(norm)) list.push(norm);
    });
    (loans || []).forEach(loan => {
      const norm = getFinance().normalizeMonthLabel(loan.bulan);
      if (norm && !list.includes(norm)) list.push(norm);
    });
    return getFinance().sortMonths(list);
  }

  function renumberMonthLoans(loans, targetMonth) {
    let counter = 0;
    return loans.map(item => {
      if (item.bulan !== targetMonth) return item;
      counter += 1;
      return Object.assign({}, item, { no: counter });
    });
  }

  async function hashPinSHA256(pin) {
    const clean = String(pin || '').trim();
    if (!clean) return '';
    if (global.crypto && global.crypto.subtle && global.TextEncoder) {
      const buf = new global.TextEncoder().encode('GZ_SALT_V1:' + clean);
      const digest = await global.crypto.subtle.digest('SHA-256', buf);
      return 'sha256:' + Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return 'plain:' + clean;
  }

  async function verifyPinAgainstSettings(entered, settings) {
    const clean = String(entered || '').trim();
    const s = settings || DEFAULT_SETTINGS;
    if (s.pinHash && String(s.pinHash).startsWith('sha256:')) {
      const hashed = await hashPinSHA256(clean);
      return hashed === s.pinHash;
    }
    const fallbackPin = s.pin || DEFAULT_SETTINGS.pin;
    return clean === fallbackPin;
  }

  async function applyCloudSnapshot(cloudData) {
    const F = getFinance();
    const state = await ensureState();
    const mergedSettings = Object.assign({}, DEFAULT_SETTINGS, state.settings, cloudData.settings || {}, {
      pin: state.settings.pin || DEFAULT_SETTINGS.pin,
      pinHash: state.settings.pinHash || '',
      geminiApiKey: state.settings.geminiApiKey || '',
      firebaseConfig: state.settings.firebaseConfig || null
    });
    state.loans = Array.isArray(cloudData.loans)
      ? cloudData.loans.map((l, idx) => F.normalizeLoanRecord(l, idx + 1))
      : state.loans;
    state.months = syncMonthsWithLoans(cloudData.months || state.months, state.loans);
    state.settings = mergedSettings;
    state.meta = Object.assign({}, state.meta, {
      pendingSync: false,
      lastCloudSyncAt: new Date().toISOString()
    });
    await persistAllState(state);
    return getAppData();
  }

  async function init() {
    const F = getFinance();
    let loaded = null;

    try {
      dbInstance = await openIndexedDB();
      const [months, loans, settings, meta, logs] = await Promise.all([
        idbGetCollection(dbInstance, 'months'),
        idbGetCollection(dbInstance, 'loans'),
        idbGetCollection(dbInstance, 'settings'),
        idbGetCollection(dbInstance, 'meta'),
        idbGetCollection(dbInstance, 'logs')
      ]);

      if (meta && meta.initialized) {
        loaded = {
          months: Array.isArray(months) ? months : [],
          loans: Array.isArray(loans) ? loans : [],
          settings: Object.assign({}, DEFAULT_SETTINGS, settings || {}),
          meta,
          logs: Array.isArray(logs) ? logs : []
        };
      }
    } catch (err) {
      console.warn('[GZStorage] IndexedDB fallback ke localStorage:', err.message);
      dbInstance = null;
    }

    if (!loaded) {
      const lsData = readFallbackSnapshot();
      if (lsData && lsData.meta && lsData.meta.initialized) {
        loaded = {
          months: Array.isArray(lsData.months) ? lsData.months : [],
          loans: Array.isArray(lsData.loans) ? lsData.loans : [],
          settings: Object.assign({}, DEFAULT_SETTINGS, lsData.settings || {}),
          meta: lsData.meta,
          logs: Array.isArray(lsData.logs) ? lsData.logs : []
        };
      }
    }

    if (!loaded) {
      const starter = createStarterDataset();
      const legacySettings = readLegacySettings();
      loaded = {
        months: starter.months,
        loans: starter.loans,
        settings: Object.assign({}, DEFAULT_SETTINGS, legacySettings, {
          lastDailyCheckDate: F.toIsoDate(new Date())
        }),
        meta: starter.meta,
        logs: [{
          id: F.generateId('log'),
          timestamp: new Date().toISOString(),
          action: 'INIT',
          detail: 'Database lokal diinisialisasi dengan data awal siap pakai.'
        }]
      };
    } else {
      loaded.loans = loaded.loans.map((loan, idx) => F.normalizeLoanRecord(loan, idx + 1));
      loaded.months = syncMonthsWithLoans(loaded.months, loaded.loans);
    }

    return persistAllState(loaded);
  }

  async function ensureState() {
    if (!memoryCache) {
      await init();
    }
    return memoryCache;
  }

  async function getAppData() {
    const state = await ensureState();
    const F = getFinance();
    // Recompute due metadata dynamically against current local date
    const refreshedLoans = state.loans.map((loan, idx) => F.normalizeLoanRecord(loan, idx + 1));
    state.loans = refreshedLoans;
    const months = syncMonthsWithLoans(state.months, refreshedLoans);
    return {
      loans: cloneData(refreshedLoans),
      monthNames: cloneData(months),
      settings: cloneData(state.settings),
      meta: cloneData(state.meta),
      logs: cloneData(state.logs || []),
      storageEngine: dbInstance ? 'IndexedDB + Mirror' : 'localStorage'
    };
  }

  async function addMonth(monthName) {
    const F = getFinance();
    const formatted = F.normalizeMonthLabel(monthName);
    if (!formatted) {
      throw new Error('Nama bulan tidak boleh kosong.');
    }
    const state = await ensureState();
    const exists = state.months.some(m => m.toLowerCase() === formatted.toLowerCase());
    if (!exists) {
      state.months.push(formatted);
      await persistAllState(state);
    }
    return { success: true, monthName: formatted, alreadyExists: exists };
  }

  async function addDebtor(formData) {
    const F = getFinance();
    const state = await ensureState();
    const bulan = F.normalizeMonthLabel(formData.bulan);
    const nama = String(formData.nama || '').trim();
    const pinjaman = Number(formData.pinjaman) || 0;
    const evidence = F.extractLinks(formData.evidence);

    if (!bulan) throw new Error('Periode bulan wajib dipilih.');
    if (!nama) throw new Error('Nama peminjam wajib diisi.');
    if (pinjaman <= 0) throw new Error('Nominal pinjaman harus lebih besar dari Rp 0.');
    if (!evidence.length) throw new Error('Minimal 1 link bukti transfer yang valid wajib diisi.');

    if (!state.months.includes(bulan)) {
      state.months.push(bulan);
    }

    const monthCount = state.loans.filter(l => l.bulan === bulan).length;
    const newRecord = F.normalizeLoanRecord({
      id: F.generateId('ln'),
      bulan,
      no: monthCount + 1,
      tglIso: F.toIsoDate(formData.tgl),
      isPaid: false,
      nama,
      pinjaman,
      evidence,
      catatan: String(formData.catatan || '').trim(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }, monthCount + 1);

    state.loans.push(newRecord);
    state.meta.seededDemo = false;
    await persistAllState(state);
    recordLocalAutoBackup(state, `Tambah: ${nama}`);
    return { success: true, record: cloneData(newRecord), message: 'Data peminjam berhasil ditambahkan.' };
  }

  async function editDebtor(formData) {
    const F = getFinance();
    const state = await ensureState();
    const idx = state.loans.findIndex(item =>
      (formData.id && item.id === formData.id) ||
      (item.bulan === formData.oldBulan && String(item.no) === String(formData.no))
    );

    if (idx === -1) {
      throw new Error('Data peminjam tidak ditemukan di penyimpanan lokal.');
    }

    const existing = state.loans[idx];
    const targetBulan = F.normalizeMonthLabel(formData.bulan) || existing.bulan;
    const nama = String(formData.nama || '').trim();
    const pinjaman = Number(formData.pinjaman) || 0;
    const evidence = F.extractLinks(formData.evidence);

    if (!nama) throw new Error('Nama peminjam wajib diisi.');
    if (pinjaman <= 0) throw new Error('Nominal pinjaman harus lebih besar dari Rp 0.');
    if (!evidence.length) throw new Error('Minimal 1 link bukti yang valid wajib diisi.');

    if (!state.months.includes(targetBulan)) {
      state.months.push(targetBulan);
    }

    const movedMonth = existing.bulan !== targetBulan;
    const nextNo = movedMonth
      ? state.loans.filter(l => l.bulan === targetBulan).length + 1
      : existing.no;

    const updated = F.normalizeLoanRecord(Object.assign({}, existing, {
      bulan: targetBulan,
      no: nextNo,
      tglIso: F.toIsoDate(formData.tgl),
      nama,
      pinjaman,
      catatan: String(formData.catatan || '').trim(),
      evidence,
      updatedAt: new Date().toISOString()
    }), nextNo);

    state.loans[idx] = updated;
    if (movedMonth) {
      state.loans = renumberMonthLoans(state.loans, existing.bulan);
    }
    state.meta.seededDemo = false;
    await persistAllState(state);

    return {
      success: true,
      record: cloneData(updated),
      message: movedMonth
        ? 'Data berhasil diperbarui dan dipindahkan ke bulan baru.'
        : 'Data peminjam berhasil diperbarui.'
    };
  }

  async function markAsPaid(loanId) {
    const state = await ensureState();
    const idx = state.loans.findIndex(item => item.id === loanId);
    if (idx === -1) {
      throw new Error('Data pinjaman tidak ditemukan.');
    }
    const F = getFinance();
    state.loans[idx] = F.normalizeLoanRecord(Object.assign({}, state.loans[idx], {
      isPaid: true,
      paidAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }), state.loans[idx].no);

    await persistAllState(state);
    recordLocalAutoBackup(state, `Lunas: ${state.loans[idx].nama}`);
    return { success: true, message: 'Status pinjaman berhasil diubah menjadi Lunas.' };
  }

  async function deleteDebtor(loanId) {
    const state = await ensureState();
    const target = state.loans.find(item => item.id === loanId);
    if (!target) {
      throw new Error('Data pinjaman tidak ditemukan.');
    }
    state.loans = state.loans.filter(item => item.id !== loanId);
    state.loans = renumberMonthLoans(state.loans, target.bulan);
    state.meta.seededDemo = false;
    await persistAllState(state);
    return { success: true, message: 'Data pinjaman berhasil dihapus permanen.' };
  }

  async function updateSettings(partial) {
    const state = await ensureState();
    state.settings = Object.assign({}, DEFAULT_SETTINGS, state.settings, partial || {});
    await persistAllState(state);
    return cloneData(state.settings);
  }

  async function addSecurityLog(action, detail) {
    const F = getFinance();
    const state = await ensureState();
    const logs = Array.isArray(state.logs) ? state.logs : [];
    logs.unshift({
      id: F.generateId('log'),
      timestamp: new Date().toISOString(),
      action: String(action || 'INFO'),
      detail: String(detail || '')
    });
    state.logs = logs.slice(0, 30);
    await persistAllState(state);
    return cloneData(state.logs);
  }

  const AUTO_BACKUP_KEY = 'gz_auto_backups_v1';
  const MAX_LOCAL_AUTO_BACKUPS = 10;

  function readLocalAutoBackups() {
    try {
      const raw = global.localStorage ? global.localStorage.getItem(AUTO_BACKUP_KEY) : null;
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function writeLocalAutoBackups(list) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(AUTO_BACKUP_KEY, JSON.stringify(list.slice(0, MAX_LOCAL_AUTO_BACKUPS)));
      }
    } catch (_) {}
  }

  function recordLocalAutoBackup(state, reason) {
    const snap = {
      id: 'loc_' + Date.now(),
      createdAt: new Date().toISOString(),
      reason: String(reason || 'Transaksi otomatis'),
      loansCount: Array.isArray(state.loans) ? state.loans.length : 0,
      monthsCount: Array.isArray(state.months) ? state.months.length : 0,
      months: cloneData(state.months || []),
      loans: cloneData(state.loans || [])
    };
    const list = readLocalAutoBackups();
    list.unshift(snap);
    writeLocalAutoBackups(list);
    return snap;
  }

  async function listLocalAutoBackups() {
    return readLocalAutoBackups().map(item => ({
      id: item.id,
      createdAt: item.createdAt,
      reason: item.reason,
      loansCount: item.loansCount,
      monthsCount: item.monthsCount
    }));
  }

  async function restoreLocalAutoBackup(snapshotId) {
    const F = getFinance();
    const list = readLocalAutoBackups();
    const target = list.find(s => s.id === snapshotId);
    if (!target) throw new Error('Snapshot cadangan tidak ditemukan.');
    const state = await ensureState();
    state.loans = (target.loans || []).map((item, idx) => F.normalizeLoanRecord(item, idx + 1));
    state.months = syncMonthsWithLoans(target.months || [], state.loans);
    await persistAllState(state);
    await addSecurityLog('RESTORE_SNAPSHOT', `Pulihkan snapshot otomatis (${state.loans.length} transaksi).`);
    return { loansCount: state.loans.length, monthsCount: state.months.length };
  }

  async function exportBackupPayload(options) {
    const opts = options || {};
    const state = await ensureState();
    const settingsCopy = cloneData(state.settings);
    if (!opts.includeApiKey) {
      settingsCopy.geminiApiKey = '';
    }
    const payload = {
      app: APP_SCHEMA_ID,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: {
        months: cloneData(state.months),
        loans: cloneData(state.loans),
        settings: settingsCopy,
        logs: cloneData(state.logs || [])
      }
    };
    await addSecurityLog('BACKUP', `Ekspor JSON (${state.loans.length} pinjaman, ${state.months.length} bulan).`);
    return payload;
  }

  async function importBackupPayload(jsonText) {
    const F = getFinance();
    let parsed;
    try {
      parsed = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
    } catch (err) {
      throw new Error('File JSON tidak valid atau rusak: ' + err.message);
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Struktur file backup tidak dikenali.');
    }
    if (parsed.app && parsed.app !== APP_SCHEMA_ID) {
      throw new Error(`File backup bukan milik aplikasi Usaha GEN Z (${parsed.app}).`);
    }

    const body = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
    if (!Array.isArray(body.loans)) {
      throw new Error('Data pinjaman (loans) tidak ditemukan dalam file backup.');
    }

    const state = await ensureState();
    const normalizedLoans = body.loans.map((item, idx) => F.normalizeLoanRecord(item, idx + 1));
    const importedMonths = Array.isArray(body.months)
      ? body.months.map(m => F.normalizeMonthLabel(m)).filter(Boolean)
      : [];

    const mergedSettings = Object.assign({}, DEFAULT_SETTINGS, state.settings, body.settings || {});
    if (!body.settings || !body.settings.geminiApiKey) {
      mergedSettings.geminiApiKey = state.settings.geminiApiKey || '';
    }

    state.loans = normalizedLoans;
    state.months = syncMonthsWithLoans(importedMonths, normalizedLoans);
    state.settings = mergedSettings;
    state.meta.seededDemo = false;

    const importedLogs = Array.isArray(body.logs) ? body.logs.slice(0, 25) : [];
    importedLogs.unshift({
      id: F.generateId('log'),
      timestamp: new Date().toISOString(),
      action: 'RESTORE',
      detail: `Pulihkan ${normalizedLoans.length} transaksi & ${state.months.length} bulan dari JSON.`
    });
    state.logs = importedLogs.slice(0, 30);

    await persistAllState(state);
    return {
      success: true,
      loansCount: state.loans.length,
      monthsCount: state.months.length
    };
  }

  async function clearLoansData() {
    const F = getFinance();
    const state = await ensureState();
    const currentMonth = formatMonthOffset(0);
    state.loans = [];
    state.months = [currentMonth];
    state.meta.seededDemo = false;
    state.logs = Array.isArray(state.logs) ? state.logs : [];
    state.logs.unshift({
      id: F.generateId('log'),
      timestamp: new Date().toISOString(),
      action: 'RESET_DATA',
      detail: 'Seluruh data transaksi pinjaman dikosongkan.'
    });
    state.logs = state.logs.slice(0, 30);
    await persistAllState(state);
    return { success: true, defaultMonth: currentMonth };
  }

  async function restoreDemoData() {
    const F = getFinance();
    const state = await ensureState();
    const starter = createStarterDataset();
    state.loans = starter.loans;
    state.months = starter.months;
    state.meta.seededDemo = true;
    state.logs = Array.isArray(state.logs) ? state.logs : [];
    state.logs.unshift({
      id: F.generateId('log'),
      timestamp: new Date().toISOString(),
      action: 'SEED_DEMO',
      detail: `Memuat ${starter.loans.length} transaksi contoh dengan tanggal dinamis.`
    });
    state.logs = state.logs.slice(0, 30);
    await persistAllState(state);
    return { success: true, loansCount: starter.loans.length };
  }

  global.GZStorage = Object.freeze({
    DEFAULT_SETTINGS,
    init,
    getAppData,
    applyCloudSnapshot,
    listLocalAutoBackups,
    restoreLocalAutoBackup,
    addMonth,
    addDebtor,
    editDebtor,
    markAsPaid,
    deleteDebtor,
    updateSettings,
    addSecurityLog,
    exportBackupPayload,
    importBackupPayload,
    clearLoansData,
    restoreDemoData
  });
})(window);

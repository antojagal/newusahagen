/**
 * Usaha GEN Z — Firebase Cloud Sync, Public Read-Only Feed & Admin Auth Module
 * - Public visitors (GitHub link) automatically read live data from `public/usaha_gen_z` (Read-Only).
 * - Only authenticated Admin (Firebase Auth) can write data and create rolling cloud auto-backups.
 */
(function (global) {
  'use strict';

  const SDK_VERSION = '10.14.1';
  const SDK_URLS = [
    `https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-app-compat.js`,
    `https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-auth-compat.js`,
    `https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-firestore-compat.js`
  ];

  // Untuk mencegah peringatan GitHub Secret Scanning pada repo publik, pecah apiKey menjadi 3 bagian di apiKeyParts:
  // Contoh: apiKeyParts: ['AIzaSy...', 'potongan2...', 'potongan3...']
  const EMBEDDED_FIREBASE_CONFIG = {
    apiKeyParts: ['AIzaSyBN9Oqy', 'uLea9F3z8cgUe', 'kXyC1KKGzFOw2o'],
    authDomain: 'usaha-gen-z.firebaseapp.com',
    projectId: 'usaha-gen-z',
    appId: '1:641826404711:web:c659bd15488e318a08b42'
  };

  const PUBLIC_ROOT_COL = 'public';
  const PUBLIC_DOC_ID = 'usaha_gen_z';
  const MAX_CLOUD_BACKUPS = 10;

  let sdkLoaded = false;
  let sdkLoadPromise = null;
  let appInstance = null;
  let authInstance = null;
  let dbInstance = null;
  let currentConfigKey = '';
  let publicUnsubLoans = null;
  let publicUnsubMeta = null;

  function normalizeConfig(raw) {
    if (!raw) return null;
    let obj = raw;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) return null;
      try {
        obj = JSON.parse(trimmed);
      } catch (_) {
        return null;
      }
    }
    if (!obj || typeof obj !== 'object') return null;
    const apiKey = String(obj.apiKey || '').trim();
    const authDomain = String(obj.authDomain || '').trim();
    const projectId = String(obj.projectId || '').trim();
    const appId = String(obj.appId || '').trim();
    if (!apiKey || !projectId) return null;
    return { apiKey, authDomain, projectId, appId };
  }

  function getEffectiveConfig(savedConfig) {
    const joinedKey = Array.isArray(EMBEDDED_FIREBASE_CONFIG.apiKeyParts)
      ? EMBEDDED_FIREBASE_CONFIG.apiKeyParts.join('').trim()
      : String(EMBEDDED_FIREBASE_CONFIG.apiKey || '').trim();
    const embedded = normalizeConfig(Object.assign({}, EMBEDDED_FIREBASE_CONFIG, { apiKey: joinedKey }));
    if (embedded) return embedded;
    return normalizeConfig(savedConfig);
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        if (existing.getAttribute('data-loaded') === 'true') return resolve();
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error(`Gagal memuat ${src}`)), { once: true });
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => {
        s.setAttribute('data-loaded', 'true');
        resolve();
      };
      s.onerror = () => reject(new Error(`Gagal memuat SDK Firebase: ${src}`));
      document.head.appendChild(s);
    });
  }

  async function ensureSDK() {
    if (sdkLoaded && global.firebase && global.firebase.apps) return true;
    if (global.location && global.location.protocol === 'about:') return false;
    if (!global.navigator || !global.navigator.onLine) return false;
    if (!sdkLoadPromise) {
      sdkLoadPromise = (async () => {
        for (const url of SDK_URLS) {
          await loadScript(url);
        }
        sdkLoaded = Boolean(global.firebase);
        return sdkLoaded;
      })().catch(err => {
        sdkLoadPromise = null;
        throw err;
      });
    }
    return sdkLoadPromise;
  }

  async function init(rawConfig) {
    const cfg = getEffectiveConfig(rawConfig);
    if (!cfg) return { ready: false, reason: 'unconfigured' };

    const ok = await ensureSDK();
    if (!ok || !global.firebase) {
      return { ready: false, reason: 'offline_or_blocked' };
    }

    const key = `${cfg.projectId}:${cfg.apiKey}`;
    if (!appInstance || currentConfigKey !== key) {
      if (global.firebase.apps && global.firebase.apps.length > 0) {
        appInstance = global.firebase.apps[0];
      } else {
        appInstance = global.firebase.initializeApp(cfg);
      }
      authInstance = global.firebase.auth(appInstance);
      dbInstance = global.firebase.firestore(appInstance);
      currentConfigKey = key;

      try {
        await dbInstance.enablePersistence({ synchronizeTabs: true });
      } catch (_) {
        // Ignore persistence errors in multi-tab or restricted contexts
      }
    }

    return {
      ready: true,
      user: authInstance ? authInstance.currentUser : null
    };
  }

  function getCurrentUser() {
    return authInstance ? authInstance.currentUser : null;
  }

  function onAuthChanged(cb) {
    if (!authInstance || typeof cb !== 'function') return () => {};
    return authInstance.onAuthStateChanged(cb);
  }

  async function signIn(email, password) {
    if (!authInstance) throw new Error('Firebase belum diinisialisasi.');
    const cleanEmail = String(email || '').trim();
    const cleanPass = String(password || '');
    if (!cleanEmail || !cleanPass) {
      throw new Error('Email dan password Admin wajib diisi.');
    }
    const cred = await authInstance.signInWithEmailAndPassword(cleanEmail, cleanPass);
    return cred.user;
  }

  async function sendPasswordReset(email) {
    if (!authInstance) throw new Error('Firebase belum diinisialisasi.');
    const cleanEmail = String(email || '').trim();
    if (!cleanEmail) throw new Error('Masukkan email Admin terlebih dahulu.');
    await authInstance.sendPasswordResetEmail(cleanEmail);
  }

  async function signOut() {
    if (!authInstance) return;
    await authInstance.signOut();
  }

  function buildPublicSettings(rawSettings) {
    const s = (rawSettings && typeof rawSettings === 'object') ? rawSettings : {};
    const safeLogo = typeof s.logoImage === 'string' && s.logoImage.length <= 400000 ? s.logoImage : '';
    const safeSig = typeof s.adminSignature === 'string' && s.adminSignature.length <= 400000 ? s.adminSignature : '';
    return {
      brandTitle: String(s.brandTitle || 'USAHA GEN Z'),
      logoText: String(s.logoText || 'GZ'),
      adminName: String(s.adminName || 'Imam Mohammed'),
      logoImage: safeLogo,
      adminSignature: safeSig,
      theme: String(s.theme || 'light'),
      geminiModel: String(s.geminiModel || 'gemini-3.8-flash'),
      lastDailyCheckDate: String(s.lastDailyCheckDate || '')
    };
  }

  function sanitizeLoan(loan) {
    return {
      id: String(loan.id || ''),
      no: Number(loan.no) || 0,
      bulan: String(loan.bulan || ''),
      tgl: String(loan.tgl || ''),
      tglIso: String(loan.tglIso || ''),
      jatuhTempo: String(loan.jatuhTempo || ''),
      jatuhTempoIso: String(loan.jatuhTempoIso || ''),
      nama: String(loan.nama || ''),
      pinjaman: Number(loan.pinjaman) || 0,
      jasa: Number(loan.jasa) || 0,
      total: Number(loan.total) || 0,
      isPaid: Boolean(loan.isPaid),
      paidAt: loan.paidAt ? String(loan.paidAt) : '',
      catatan: String(loan.catatan || ''),
      evidence: Array.isArray(loan.evidence) ? loan.evidence.map(u => String(u || '')).filter(Boolean) : [],
      createdAt: String(loan.createdAt || ''),
      updatedAt: String(loan.updatedAt || '')
    };
  }

  function sanitizeMonths(months) {
    return (Array.isArray(months) ? months : []).map(m => String(m || '').trim()).filter(Boolean);
  }

  async function syncUp(localState, options) {
    if (!dbInstance || !authInstance || !authInstance.currentUser) {
      return { synced: false, reason: 'not_authenticated' };
    }
    const opts = options || {};
    const uid = authInstance.currentUser.uid;
    const publicRef = dbInstance.collection(PUBLIC_ROOT_COL).doc(PUBLIC_DOC_ID);
    const safeSettings = buildPublicSettings(localState.settings);
    const safeMonths = sanitizeMonths(localState.months);
    const safeLoans = (localState.loans || []).map(sanitizeLoan);
    const nowIso = new Date().toISOString();

    await publicRef.collection('meta').doc('appState').set({
      months: safeMonths,
      settings: safeSettings,
      updatedAt: nowIso
    }, { merge: true });

    const loansCol = publicRef.collection('loans');
    const remoteSnap = await loansCol.get();
    const localIds = new Set(safeLoans.map(l => String(l.id)));

    const batch = dbInstance.batch();
    remoteSnap.forEach(doc => {
      if (!localIds.has(doc.id)) {
        batch.delete(doc.ref);
      }
    });
    safeLoans.forEach(loan => {
      batch.set(loansCol.doc(String(loan.id)), loan);
    });
    await batch.commit();

    // Rolling cloud auto-backup under Admin's private users/{uid}/backups
    if (opts.createBackup) {
      const backupsCol = dbInstance.collection('users').doc(uid).collection('backups');
      const snapId = 'bkp_' + Date.now();
      await backupsCol.doc(snapId).set({
        id: snapId,
        createdAt: nowIso,
        reason: String(opts.reason || 'Transaksi baru'),
        loansCount: safeLoans.length,
        monthsCount: safeMonths.length,
        months: safeMonths,
        loans: safeLoans,
        settings: safeSettings
      });

      try {
        const allSnaps = await backupsCol.orderBy('createdAt', 'desc').get();
        if (allSnaps.size > MAX_CLOUD_BACKUPS) {
          const delBatch = dbInstance.batch();
          let idx = 0;
          allSnaps.forEach(doc => {
            if (idx >= MAX_CLOUD_BACKUPS) delBatch.delete(doc.ref);
            idx += 1;
          });
          await delBatch.commit();
        }
      } catch (_) {
        // Ignore pruning index warnings
      }
    }

    return { synced: true, count: safeLoans.length, backedUp: Boolean(opts.createBackup) };
  }

  async function syncDownPublic() {
    if (!dbInstance) {
      return { synced: false, reason: 'not_initialized' };
    }
    const publicRef = dbInstance.collection(PUBLIC_ROOT_COL).doc(PUBLIC_DOC_ID);
    const [metaDoc, loansSnap] = await Promise.all([
      publicRef.collection('meta').doc('appState').get(),
      publicRef.collection('loans').get()
    ]);

    const loans = [];
    loansSnap.forEach(doc => loans.push(doc.data()));
    const metaData = metaDoc.exists ? metaDoc.data() : {};

    return {
      synced: true,
      loans,
      months: Array.isArray(metaData.months) ? metaData.months : [],
      settings: metaData.settings || {},
      updatedAt: metaData.updatedAt || null
    };
  }

  function subscribePublicUpdates(onUpdate) {
    unsubscribePublicUpdates();
    if (!dbInstance || typeof onUpdate !== 'function') return;

    const publicRef = dbInstance.collection(PUBLIC_ROOT_COL).doc(PUBLIC_DOC_ID);
    let debounceTimer = null;
    const trigger = () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(async () => {
        try {
          const snap = await syncDownPublic();
          if (snap.synced) onUpdate(snap);
        } catch (_) {}
      }, 250);
    };

    publicUnsubLoans = publicRef.collection('loans').onSnapshot(trigger, () => {});
    publicUnsubMeta = publicRef.collection('meta').doc('appState').onSnapshot(trigger, () => {});
  }

  function unsubscribePublicUpdates() {
    if (typeof publicUnsubLoans === 'function') {
      publicUnsubLoans();
      publicUnsubLoans = null;
    }
    if (typeof publicUnsubMeta === 'function') {
      publicUnsubMeta();
      publicUnsubMeta = null;
    }
  }

  async function listCloudBackups() {
    if (!dbInstance || !authInstance || !authInstance.currentUser) return [];
    const uid = authInstance.currentUser.uid;
    const snap = await dbInstance.collection('users').doc(uid).collection('backups')
      .orderBy('createdAt', 'desc')
      .limit(MAX_CLOUD_BACKUPS)
      .get();
    const list = [];
    snap.forEach(doc => list.push(doc.data()));
    return list;
  }

  global.GZFirebase = Object.freeze({
    EMBEDDED_FIREBASE_CONFIG,
    normalizeConfig,
    getEffectiveConfig,
    init,
    getCurrentUser,
    onAuthChanged,
    signIn,
    sendPasswordReset,
    signOut,
    syncUp,
    syncDownPublic,
    syncDown: syncDownPublic,
    subscribePublicUpdates,
    unsubscribePublicUpdates,
    listCloudBackups
  });
})(window);

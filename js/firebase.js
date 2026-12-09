/**
 * Usaha GEN Z — Firebase Cloud Sync & Single-Admin Auth Module
 * Loads Firebase SDK lazily only when firebaseConfig is provided and online,
 * keeping 100% offline-first IndexedDB speed and zero startup blocking.
 */
(function (global) {
  'use strict';

  const SDK_VERSION = '10.14.1';
  const SDK_URLS = [
    `https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-app-compat.js`,
    `https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-auth-compat.js`,
    `https://www.gstatic.com/firebasejs/${SDK_VERSION}/firebase-firestore-compat.js`
  ];

  let sdkLoaded = false;
  let sdkLoadPromise = null;
  let appInstance = null;
  let authInstance = null;
  let dbInstance = null;
  let currentConfigKey = '';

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
    const cfg = normalizeConfig(rawConfig);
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
      } catch (err) {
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

  async function syncUp(localState) {
    if (!dbInstance || !authInstance || !authInstance.currentUser) {
      return { synced: false, reason: 'not_authenticated' };
    }
    const uid = authInstance.currentUser.uid;
    const userRef = dbInstance.collection('users').doc(uid);

    const rawSettings = (localState && localState.settings && typeof localState.settings === 'object') ? localState.settings : {};
    const safeLogo = typeof rawSettings.logoImage === 'string' && rawSettings.logoImage.length <= 400000 ? rawSettings.logoImage : '';
    const safeSig = typeof rawSettings.adminSignature === 'string' && rawSettings.adminSignature.length <= 400000 ? rawSettings.adminSignature : '';
    const safeSettings = {
      brandTitle: String(rawSettings.brandTitle || 'USAHA GEN Z'),
      logoText: String(rawSettings.logoText || 'GZ'),
      adminName: String(rawSettings.adminName || 'Imam Mohammed'),
      logoImage: safeLogo,
      adminSignature: safeSig,
      pin: typeof rawSettings.pin === 'string' ? rawSettings.pin : '',
      pinHash: typeof rawSettings.pinHash === 'string' ? rawSettings.pinHash : '',
      theme: String(rawSettings.theme || 'light'),
      sidebarCollapsed: Boolean(rawSettings.sidebarCollapsed),
      geminiModel: String(rawSettings.geminiModel || 'gemini-3.8-flash'),
      reminderIntervalMinutes: Number(rawSettings.reminderIntervalMinutes) || 0,
      notificationsEnabled: Boolean(rawSettings.notificationsEnabled),
      lastDailyCheckDate: String(rawSettings.lastDailyCheckDate || '')
    };

    const safeMonths = (Array.isArray(localState.months) ? localState.months : [])
      .map(m => String(m || '').trim())
      .filter(Boolean);

    await userRef.collection('meta').doc('appState').set({
      months: safeMonths,
      settings: safeSettings,
      updatedAt: new Date().toISOString()
    }, { merge: true });

    const sanitizeLoan = loan => ({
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
    });

    // Batch upsert loans & remove deleted ones
    const loansCol = userRef.collection('loans');
    const remoteSnap = await loansCol.get();
    const localIds = new Set((localState.loans || []).map(l => String(l.id)));

    const batch = dbInstance.batch();
    remoteSnap.forEach(doc => {
      if (!localIds.has(doc.id)) {
        batch.delete(doc.ref);
      }
    });
    (localState.loans || []).forEach(loan => {
      batch.set(loansCol.doc(String(loan.id)), sanitizeLoan(loan));
    });
    await batch.commit();

    return { synced: true, count: (localState.loans || []).length };
  }

  async function syncDown() {
    if (!dbInstance || !authInstance || !authInstance.currentUser) {
      return { synced: false, reason: 'not_authenticated' };
    }
    const uid = authInstance.currentUser.uid;
    const userRef = dbInstance.collection('users').doc(uid);
    const [metaDoc, loansSnap] = await Promise.all([
      userRef.collection('meta').doc('appState').get(),
      userRef.collection('loans').get()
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

  global.GZFirebase = Object.freeze({
    normalizeConfig,
    init,
    getCurrentUser,
    onAuthChanged,
    signIn,
    sendPasswordReset,
    signOut,
    syncUp,
    syncDown
  });
})(window);

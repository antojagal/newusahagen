/**
 * Usaha GEN Z — Main Standalone Application Controller
 * Binds UI views, PIN Cat Mascot Gate, CRUD, Charts, Receipts, Scheduler, AI, and JSON Backup/Restore.
 */
(function (global) {
  'use strict';

  const $ = id => document.getElementById(id);

  function safeLocalGet(key) {
    try { return global.localStorage.getItem(key); } catch (_) { return null; }
  }
  function safeLocalSet(key, val) {
    try { global.localStorage.setItem(key, val); } catch (_) {}
  }
  function safeLocalRemove(key) {
    try { global.localStorage.removeItem(key); } catch (_) {}
  }
  function safeSessionGet(key) {
    try { return global.sessionStorage.getItem(key); } catch (_) { return null; }
  }
  function safeSessionSet(key, val) {
    try { global.sessionStorage.setItem(key, val); } catch (_) {}
  }
  const F = global.GZFinance;
  const Storage = global.GZStorage;
  const Scheduler = global.GZScheduler;
  const Chart = global.GZChart;
  const Receipt = global.GZReceipt;
  const Gemini = global.GZGemini;
  const Firebase = global.GZFirebase;
  const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

  const state = {
    loans: [],
    months: [],
    settings: Object.assign({}, Storage.DEFAULT_SETTINGS),
    meta: {},
    logs: [],
    storageEngine: 'IndexedDB',
    currentMonthData: [],
    currentStatusFilter: 'ALL',
    isChartVisible: true,
    deleteTargetId: null,
    enteredPin: '',
    notifTimeout: null,
    aiHistory: [],
    isAIProcessing: false,
    activeReceiptItem: null,
    privacyMasked: false,
    isAdminMode: false,
    lastCloudUpdatedAt: ''
  };

  /* -------------------- NOTIFICATIONS & CLIPBOARD -------------------- */
  function showNotification(title, desc) {
    const toast = $('notification');
    if (!toast) return;
    $('notifTitle').textContent = title;
    $('notifDesc').textContent = desc;
    global.clearTimeout(state.notifTimeout);
    toast.classList.add('show');
    state.notifTimeout = global.setTimeout(() => {
      toast.classList.remove('show');
    }, 3400);
  }

  async function copyText(text, okTitle, okDesc) {
    const val = String(text || '');
    if (!val) return false;
    try {
      if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
        await global.navigator.clipboard.writeText(val);
        showNotification(okTitle || 'Disalin', okDesc || 'Teks disalin ke clipboard.');
        return true;
      }
    } catch (err) {
      console.warn('[GZApp] Clipboard API fallback ke execCommand:', err.message);
    }

    try {
      const ta = document.createElement('textarea');
      ta.value = val;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(ta);
      if (copied) {
        showNotification(okTitle || 'Disalin', okDesc || 'Teks disalin ke clipboard.');
        return true;
      }
    } catch (fallbackErr) {
      console.warn('[GZApp] Gagal fallback clipboard:', fallbackErr.message);
    }

    showNotification('Perhatian', 'Browser membatasi akses clipboard otomatis.');
    return false;
  }

  async function pasteIntoInput(inputEl) {
    if (!inputEl) return;
    try {
      if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.readText) {
        const txt = await global.navigator.clipboard.readText();
        if (txt && txt.trim()) {
          inputEl.value = txt.trim();
          inputEl.dispatchEvent(new Event('input', { bubbles: true }));
          showNotification('Ditempel', 'Tautan dari clipboard berhasil dimasukkan.');
          return;
        }
      }
    } catch (err) {
      console.warn('[GZApp] Clipboard readText dibatasi:', err.message);
    }
    inputEl.focus();
    showNotification('Info Tempel', 'Tekan & tahan kolom input lalu pilih Tempel.');
  }

  /* -------------------- THEME & SIDEBAR -------------------- */
  function applyThemeUI(theme) {
    const isDark = theme === 'dark';
    if (isDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#070f0b' : '#10231b');
    }
    if ($('iconSun')) $('iconSun').style.display = isDark ? 'block' : 'none';
    if ($('iconMoon')) $('iconMoon').style.display = isDark ? 'none' : 'block';
    if ($('btnThemeText')) $('btnThemeText').textContent = isDark ? 'Mode Terang' : 'Mode Gelap';
    if (state.loans.length) {
      Chart.renderTrendChart($('financeChart'), state.loans, state.months);
    }
  }

  async function toggleTheme() {
    const nextTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyThemeUI(nextTheme);
    state.settings = await Storage.updateSettings({ theme: nextTheme });
    showNotification('Tampilan Diubah', nextTheme === 'dark' ? 'Mode Gelap aktif.' : 'Mode Terang aktif.');
  }

  async function toggleSidebarCollapse() {
    document.body.classList.toggle('sidebar-collapsed');
    const collapsed = document.body.classList.contains('sidebar-collapsed');
    state.settings = await Storage.updateSettings({ sidebarCollapsed: collapsed });
    Chart.redraw();
  }

  function openMobileSidebar() {
    $('sidebar').classList.add('mobile-open');
    $('sidebarOverlay').classList.add('show');
  }

  function closeMobileSidebar() {
    $('sidebar').classList.remove('mobile-open');
    $('sidebarOverlay').classList.remove('show');
  }

  /* -------------------- ROLE ACCESS CONTROL (VIEWER VS ADMIN) -------------------- */
  function applyRoleAccessUI() {
    const isAdmin = Boolean(state.isAdminMode);
    if (document.body) {
      document.body.classList.toggle('read-only-mode', !isAdmin);
    }
    const pill = $('roleBadgePill');
    if (pill) {
      pill.textContent = isAdmin ? 'Admin Aktif' : 'Mode Lihat Saja';
      pill.classList.toggle('is-admin', isAdmin);
    }
    const loginBtn = $('btnAdminLoginModal');
    if (loginBtn) {
      loginBtn.textContent = isAdmin ? 'Keluar Admin' : 'Login Admin';
      loginBtn.classList.toggle('btn-primary', !isAdmin);
      loginBtn.classList.toggle('btn-ghost', isAdmin);
    }
    if (!isAdmin && $('section-admin') && $('section-admin').style.display !== 'none') {
      switchView('dashboard');
    }
  }

  function requireAdminAccess(actionLabel) {
    if (state.isAdminMode) return true;
    showNotification('Mode Lihat Saja', `${actionLabel || 'Aksi ini'} hanya untuk Admin. Silakan Login Admin.`);
    openAdminLoginModal();
    return false;
  }

  function switchView(view) {
    closeMobileSidebar();
    if (view === 'admin' && !state.isAdminMode) {
      openAdminLoginModal();
      return;
    }
    const views = {
      dashboard: ['Dashboard Pinjaman', 'Monitoring modal keluar, piutang beredar, dan jatuh tempo'],
      keuntungan: ['Keuntungan & Sedekah', 'Rincian alokasi jasa 15% (Pengelola 10%, Sedekah 3%, Darurat 2%)'],
      ai: ['Asisten AI Finansial', 'Audit likuiditas, konsultasi Gemini AI, dan pengingat jatuh tempo'],
      admin: ['Pengaturan Admin', 'Identitas aplikasi, API Key, PIN, Backup JSON, dan pengingat lokal']
    };
    Object.keys(views).forEach(v => {
      if ($(`section-${v}`)) $(`section-${v}`).style.display = v === view ? 'block' : 'none';
      if ($(`nav-${v}`)) $(`nav-${v}`).classList.toggle('active', v === view);
      if ($(`top-nav-${v}`)) $(`top-nav-${v}`).classList.toggle('active', v === view);
      if ($(`mb-nav-${v}`)) $(`mb-nav-${v}`).classList.toggle('active', v === view);
    });
    if (views[view]) {
      $('headerTitle').textContent = views[view][0];
      $('headerSubtitle').textContent = views[view][1];
    }
    if (view === 'dashboard') {
      Chart.renderTrendChart($('financeChart'), state.loans, state.months);
    }
    if (view === 'ai') {
      refreshAIInsights();
      updateGeminiStatusUI();
    }
    if (view === 'admin') {
      renderAdminPanelDetails();
    }
    global.requestAnimationFrame(observeScrollReveal);
  }

  /* -------------------- PIN GATE & CAT MASCOT -------------------- */
  function getCurrentPin() {
    return (state.settings && state.settings.pin) || Storage.DEFAULT_SETTINGS.pin;
  }

  function updateCatMascotState(catState, pinLength) {
    const catBox = $('catMascotBox');
    const catHead = $('cat-head');
    const catPupils = $('cat-pupils');
    const eyesOpen = $('cat-eyes-open');
    const eyesHappy = $('cat-eyes-happy');
    const browLeft = $('cat-brow-left');
    const browRight = $('cat-brow-right');
    const mouth = $('cat-mouth');
    const dotsContainer = $('pinDotsContainer');
    if (!catBox) return;

    catBox.classList.remove('cat-cover', 'cat-success', 'cat-error');
    dotsContainer.classList.remove('pin-dots-error');

    if (catState === 'typing') {
      catBox.classList.add('cat-cover');
      eyesOpen.style.display = 'block';
      eyesHappy.style.display = 'none';
      catPupils.style.transform = `translate(${(pinLength - 3) * 1.4}px, 2px)`;
      catHead.style.transform = `rotate(${(pinLength - 3) * 1.5}deg)`;
      mouth.setAttribute('d', 'M 76 83 Q 80 88 84 83 Q 80 80 76 83');
    } else if (catState === 'success') {
      catBox.classList.add('cat-success');
      eyesOpen.style.display = 'none';
      eyesHappy.style.display = 'block';
      catHead.style.transform = 'rotate(0deg)';
      mouth.setAttribute('d', 'M 69 81 Q 80 95 91 81');
    } else if (catState === 'error') {
      catBox.classList.add('cat-error');
      dotsContainer.classList.add('pin-dots-error');
      eyesOpen.style.display = 'block';
      eyesHappy.style.display = 'none';
      catPupils.style.transform = 'translate(0px, 0px)';
      catHead.style.transform = 'rotate(0deg)';
      browLeft.setAttribute('d', 'M 52 45 L 70 52');
      browRight.setAttribute('d', 'M 108 45 L 90 52');
      mouth.setAttribute('d', 'M 71 87 Q 75.5 82 80 86 Q 84.5 82 89 87');
    } else {
      eyesOpen.style.display = 'block';
      eyesHappy.style.display = 'none';
      catPupils.style.transform = 'translate(0px, 0px)';
      catHead.style.transform = 'rotate(0deg)';
      browLeft.setAttribute('d', 'M 52 49 Q 62 46 70 49');
      browRight.setAttribute('d', 'M 90 49 Q 98 46 108 49');
      mouth.setAttribute('d', 'M 71 82 Q 75.5 87 80 82 Q 84.5 87 89 82');
    }
  }

  /* -------------------- SKELETON, SCROLL FADE-IN & DOWNLOAD ANIMATIONS -------------------- */
  let scrollObserver = null;

  function renderSkeletonState() {
    const tbody = $('loanTableBody');
    if (tbody) {
      tbody.innerHTML = Array.from({ length: 4 }).map(() => `
        <tr>
          <td class="col-center"><span class="skeleton-line sm" style="margin:auto;"></span></td>
          <td><span class="skeleton-line md"></span></td>
          <td><span class="skeleton-line md"></span></td>
          <td><span class="skeleton-line sm"></span></td>
          <td><span class="skeleton-line sm"></span></td>
          <td><span class="skeleton-line md"></span></td>
          <td><span class="skeleton-line md"></span></td>
          <td><span class="skeleton-line sm"></span></td>
          <td><span class="skeleton-line md"></span></td>
          <td><span class="skeleton-line sm"></span></td>
          <td><span class="skeleton-line md"></span></td>
        </tr>
      `).join('');
    }
    const mobileList = $('mobileLoanList');
    if (mobileList) {
      mobileList.innerHTML = Array.from({ length: 3 }).map(() => `
        <div class="skeleton-card">
          <div style="display:flex; justify-content:space-between; gap:12px;">
            <span class="skeleton-line lg"></span>
            <span class="skeleton-line sm" style="width:24%;"></span>
          </div>
          <span class="skeleton-line md"></span>
          <span class="skeleton-line sm"></span>
        </div>
      `).join('');
    }
  }

  function observeScrollReveal() {
    const targets = document.querySelectorAll('.kpi-card, .panel, .m-loan-card');
    if (!targets.length) return;

    if (!('IntersectionObserver' in global)) {
      targets.forEach(el => el.classList.add('is-visible'));
      return;
    }

    if (!scrollObserver) {
      scrollObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            scrollObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.06, rootMargin: '0px 0px -20px 0px' });
    }

    targets.forEach((el, idx) => {
      if (!el.classList.contains('fade-in-scroll')) {
        el.classList.add('fade-in-scroll');
        const stagger = (idx % 4) + 1;
        el.classList.add(`stagger-${stagger}`);
      }
      if (!el.classList.contains('is-visible')) {
        scrollObserver.observe(el);
      }
    });
  }

  function animateDownloadButton(btn, doneLabel) {
    if (!btn) return;
    const origHTML = btn.innerHTML;
    btn.classList.add('btn-downloading');
    global.setTimeout(() => {
      btn.classList.remove('btn-downloading');
      btn.classList.add('btn-download-done');
      if (doneLabel) btn.textContent = doneLabel;
      global.setTimeout(() => {
        btn.classList.remove('btn-download-done');
        btn.innerHTML = origHTML;
      }, 1500);
    }, 450);
  }

  function updatePinDots(status) {
    for (let i = 0; i < 6; i++) {
      const dot = $(`dot-${i}`);
      if (!dot) continue;
      dot.className = 'pin-dot';
      if (status === 'error') dot.classList.add('error');
      else if (status === 'success') dot.classList.add('success');
      else if (i < state.enteredPin.length) dot.classList.add('active');
    }
    const directInput = $('pinDirectInput');
    if (directInput && directInput.value !== state.enteredPin) {
      directInput.value = state.enteredPin;
    }
  }

  /* -------------------- BIOMETRIC (WEBAUTHN FINGERPRINT / FACE) -------------------- */
  const BIO_STORAGE_KEY = 'gz_biometric_cred_id';

  function bufToBase64Url(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToBuf(str) {
    const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
    const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function isWebAuthnAvailable() {
    return Boolean(global.PublicKeyCredential && navigator.credentials && typeof navigator.credentials.create === 'function');
  }

  function updateBiometricUI() {
    const credId = safeLocalGet(BIO_STORAGE_KEY);
    const badge = $('biometricStatusBadge');
    const removeBtn = $('btnRemoveBiometric');
    const loginBtnText = $('btnBiometricLoginText');
    if (badge) {
      badge.textContent = credId ? 'Aktif di Perangkat Ini' : (isWebAuthnAvailable() ? 'Belum Diatur' : 'Butuh HTTPS / HP');
    }
    if (removeBtn) {
      removeBtn.style.display = credId ? 'inline-flex' : 'none';
    }
    if (loginBtnText) {
      loginBtnText.textContent = credId
        ? 'Masuk dengan Sidik Jari / Wajah'
        : 'Sidik Jari / Wajah (Aktifkan di Admin)';
    }
  }

  async function registerBiometric() {
    if (!isWebAuthnAvailable()) {
      showNotification('Tidak Didukung', 'Browser atau lingkungan ini belum mendukung WebAuthn (gunakan HTTPS / GitHub Pages).');
      return;
    }
    try {
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const userId = new Uint8Array(16);
      crypto.getRandomValues(userId);
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: (state.settings && state.settings.brandTitle) || 'Usaha GEN Z' },
          user: {
            id: userId,
            name: 'admin@usahagenz.local',
            displayName: (state.settings && state.settings.adminName) || 'Admin Usaha GEN Z'
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 }
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required'
          },
          timeout: 60000
        }
      });
      if (cred && cred.rawId) {
        safeLocalSet(BIO_STORAGE_KEY, bufToBase64Url(cred.rawId));
        updateBiometricUI();
        await Storage.addSecurityLog('BIOMETRIC_ENABLED', 'Sidik jari / verifikasi muka diaktifkan di perangkat ini.');
        showNotification('Biometrik Aktif', 'Sidik jari / verifikasi muka berhasil didaftarkan.');
      }
    } catch (err) {
      showNotification('Gagal Daftar Biometrik', 'Pastikan dibuka lewat HTTPS (GitHub Pages/APK) dan izinkan sensor perangkat.');
    }
  }

  async function verifyBiometricLogin() {
    const credId = safeLocalGet(BIO_STORAGE_KEY);
    if (!credId) {
      if ($('pinErrorMsg')) {
        $('pinErrorMsg').textContent = 'Biometrik belum diaktifkan. Masuk dengan PIN lalu aktifkan di menu Admin.';
      }
      return;
    }
    if (!isWebAuthnAvailable()) {
      if ($('pinErrorMsg')) {
        $('pinErrorMsg').textContent = 'Sensor biometrik hanya aktif di HTTPS (GitHub Pages / APK). Gunakan PIN.';
      }
      return;
    }
    try {
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [{ type: 'public-key', id: base64UrlToBuf(credId) }],
          userVerification: 'required',
          timeout: 60000
        }
      });
      if (assertion) {
        state.enteredPin = getCurrentPin();
        updatePinDots('success');
        updateCatMascotState('success', 6);
        $('pinErrorMsg').textContent = '';
        global.setTimeout(() => {
          $('pinModal').classList.add('hidden');
          $('mainAppWrapper').classList.remove('locked');
          showNotification('Terverifikasi', 'Berhasil masuk dengan Sidik Jari / Verifikasi Muka.');
        }, 260);
      }
    } catch (err) {
      updateCatMascotState('error', 0);
      if ($('pinErrorMsg')) {
        $('pinErrorMsg').textContent = 'Verifikasi biometrik dibatalkan atau gagal. Silakan gunakan PIN.';
      }
    }
  }

  function removeBiometric() {
    safeLocalRemove(BIO_STORAGE_KEY);
    updateBiometricUI();
    showNotification('Biometrik Dihapus', 'Akses sidik jari / wajah pada perangkat ini dinonaktifkan.');
  }

  function pressPin(num) {
    if (state.enteredPin.length < 6) {
      state.enteredPin += String(num);
      updatePinDots('normal');
      updateCatMascotState('typing', state.enteredPin.length);
      if (state.enteredPin.length === 6) {
        global.setTimeout(verifyPin, 150);
      }
    }
  }

  function deletePin() {
    if (state.enteredPin.length > 0) {
      state.enteredPin = state.enteredPin.slice(0, -1);
      updatePinDots('normal');
      $('pinErrorMsg').textContent = '';
      updateCatMascotState(state.enteredPin.length === 0 ? 'idle' : 'typing', state.enteredPin.length);
    }
  }

  function clearPin() {
    state.enteredPin = '';
    updatePinDots('normal');
    $('pinErrorMsg').textContent = '';
    updateCatMascotState('idle', 0);
  }

  let isVerifyingPin = false;

  async function verifyPin() {
    if (isVerifyingPin) return;
    isVerifyingPin = true;
    try {
      let ok = false;
      if (Storage && typeof Storage.verifyPinAgainstSettings === 'function') {
        ok = await Storage.verifyPinAgainstSettings(state.enteredPin, state.settings);
      } else {
        ok = (state.enteredPin === getCurrentPin());
      }

      if (ok) {
        const enteredSnapshot = state.enteredPin;
        safeSessionSet('gz_authenticated', 'true');
        updatePinDots('success');
        updateCatMascotState('success', 6);
        if ($('pinDirectInput')) $('pinDirectInput').blur();

        global.setTimeout(() => {
          $('pinModal').classList.add('hidden');
          $('mainAppWrapper').classList.remove('locked');
          showNotification('Akses Diberikan', `Selamat datang di ${state.settings.brandTitle || 'Usaha GEN Z'}`);
          isVerifyingPin = false;
        }, 320);

        if (!state.settings.pinHash && Storage && typeof Storage.hashPinSHA256 === 'function') {
          Storage.hashPinSHA256(enteredSnapshot)
            .then(pinHash => Storage.updateSettings({ pinHash, pin: '' }))
            .then(updated => { if (updated) state.settings = updated; })
            .catch(() => {});
        }
      } else {
        $('pinErrorMsg').textContent = 'PIN Salah! Silakan ulangi';
        updatePinDots('error');
        updateCatMascotState('error', 0);
        global.setTimeout(() => {
          state.enteredPin = '';
          updatePinDots('normal');
          updateCatMascotState('idle', 0);
          $('pinErrorMsg').textContent = '';
          isVerifyingPin = false;
        }, 720);
      }
    } catch (err) {
      isVerifyingPin = false;
      if ($('pinErrorMsg')) $('pinErrorMsg').textContent = 'Terjadi kendala verifikasi. Silakan coba lagi.';
      console.error('[GZApp] verifyPin error:', err);
    }
  }

  function lockAppScreen() {
    closeMobileSidebar();
    try { global.sessionStorage.removeItem('gz_authenticated'); } catch (_) {};
    clearPin();
    $('mainAppWrapper').classList.add('locked');
    $('pinModal').classList.remove('hidden');
    showNotification('Terkunci', 'Aplikasi dikunci. Masukkan PIN untuk membuka kembali.');
  }

  /* -------------------- ADMIN CONFIG & BRANDING -------------------- */
  function updateBrowserIcons(logoImg, logoText, brandTitle) {
    if (brandTitle) {
      document.title = `${brandTitle} — Enterprise Finance`;
    }
    let iconHref = '';
    if (logoImg && F.isSafeImageSrc(logoImg)) {
      iconHref = logoImg;
    } else {
      iconHref = './assets/icon-192.png';
    }
    document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').forEach(link => {
      link.setAttribute('href', iconHref);
    });
  }

  function loadAdminConfigUI() {
    const s = state.settings || Storage.DEFAULT_SETTINGS;
    const adminName = s.adminName || Storage.DEFAULT_SETTINGS.adminName;
    const logoImage = F.isSafeImageSrc(s.logoImage) ? s.logoImage : '';
    const logoText = s.logoText || Storage.DEFAULT_SETTINGS.logoText;
    const brandTitle = s.brandTitle || Storage.DEFAULT_SETTINGS.brandTitle;
    const adminSig = F.isSafeImageSrc(s.adminSignature) ? s.adminSignature : Receipt.DEFAULT_SIGNATURE_SVG;

    $('adminNameDisplay').textContent = adminName;
    $('sidebarAppName').textContent = brandTitle;
    $('footerBrandName').textContent = brandTitle;
    $('printReportBrand').textContent = brandTitle;
    $('adminNameInput').value = adminName;
    $('logoTextInput').value = logoText;
    $('brandTitleInput').value = brandTitle;
    if ($('catCollarText')) $('catCollarText').textContent = logoText;

    const logoHTML = logoImage ? `<img src="${logoImage}" alt="Logo">` : F.escapeHTML(logoText);
    $('sidebarBrandMark').innerHTML = logoHTML;
    updateBrowserIcons(logoImage, logoText, brandTitle);
    $('adminLogoPreview').innerHTML = logoHTML;
    if ($('adminSignaturePreview')) {
      $('adminSignaturePreview').innerHTML = `<img src="${adminSig}" alt="Preview Tanda Tangan">`;
    }
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('File tidak ditemukan.'));
      if (file.size > MAX_UPLOAD_BYTES) {
        return reject(new Error('Ukuran gambar melebihi batas maksimal 2 MB.'));
      }
      const reader = new FileReader();
      reader.onload = e => resolve(e.target.result);
      reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}`));
      reader.readAsDataURL(file);
    });
  }

  function readFileAsText(file) {
    if (!file) return Promise.reject(new Error('File tidak ditemukan.'));
    if (typeof file.text === 'function') return file.text();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => resolve(String(e.target.result || ''));
      reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}`));
      reader.readAsText(file);
    });
  }

  async function saveAdminConfig(event) {
    event.preventDefault();
    if (!requireAdminAccess('Ubah pengaturan Admin')) return;
    const updates = {
      adminName: $('adminNameInput').value.trim() || Storage.DEFAULT_SETTINGS.adminName,
      logoText: $('logoTextInput').value.trim().slice(0, 5) || Storage.DEFAULT_SETTINGS.logoText,
      brandTitle: $('brandTitleInput').value.trim() || Storage.DEFAULT_SETTINGS.brandTitle
    };

    try {
      if ($('logoImageInput').files[0]) {
        updates.logoImage = await readFileAsDataUrl($('logoImageInput').files[0]);
      }
      if ($('adminSignatureInput').files[0]) {
        updates.adminSignature = await readFileAsDataUrl($('adminSignatureInput').files[0]);
      }
      state.settings = await Storage.updateSettings(updates);
      $('logoImageInput').value = '';
      $('adminSignatureInput').value = '';
      loadAdminConfigUI();
      await pushLocalToFirebase(true, 'Update Identitas Admin');
      showNotification('Tersimpan', 'Identitas aplikasi berhasil diperbarui di perangkat.');
    } catch (err) {
      showNotification('Gagal', err.message);
    }
  }

  async function clearAdminAsset(fieldKey) {
    if (!requireAdminAccess('Reset aset Admin')) return;
    const updates = {};
    updates[fieldKey] = '';
    state.settings = await Storage.updateSettings(updates);
    loadAdminConfigUI();
    showNotification('Direset', 'Pengaturan gambar dikembalikan ke bawaan.');
  }

  async function changePinAction() {
    if (!requireAdminAccess('Ubah PIN')) return;
    const oldPin = $('oldPinInput').value.trim();
    const newPin = $('newPinInput').value.trim();
    const validOld = await Storage.verifyPinAgainstSettings(oldPin, state.settings);
    if (!validOld) {
      showNotification('Gagal', 'PIN Lama tidak sesuai.');
      return;
    }
    if (!/^\d{6}$/.test(newPin)) {
      showNotification('Format Salah', 'PIN Baru harus tepat 6 digit angka.');
      return;
    }
    const pinHash = await Storage.hashPinSHA256(newPin);
    state.settings = await Storage.updateSettings({ pinHash, pin: '' });
    state.logs = await Storage.addSecurityLog('PIN_UPDATE', `PIN keamanan diperbarui oleh ${state.settings.adminName}.`);
    $('oldPinInput').value = '';
    $('newPinInput').value = '';
    renderAdminPanelDetails();
    showNotification('Berhasil', 'PIN keamanan diperbarui di penyimpanan lokal.');
    if (state.settings.notificationsEnabled) {
      Scheduler.dispatchDeviceNotification('Keamanan Usaha GEN Z', 'PIN keamanan aplikasi baru saja diperbarui.');
    }
  }

  function renderAdminPanelDetails() {
    if ($('storageEngineBadge')) {
      $('storageEngineBadge').textContent = state.storageEngine;
    }
    if ($('dbStatsSummary')) {
      $('dbStatsSummary').textContent = `${state.loans.length} transaksi tersimpan di ${state.months.length} periode bulan.`;
    }
    if ($('geminiModelSelect')) {
      $('geminiModelSelect').value = state.settings.geminiModel || Gemini.DEFAULT_MODEL;
    }
    if ($('reminderIntervalSelect')) {
      $('reminderIntervalSelect').value = String(state.settings.reminderIntervalMinutes || 0);
    }
    if ($('notificationsToggle')) {
      $('notificationsToggle').checked = Boolean(state.settings.notificationsEnabled);
    }
    if ($('notifPermissionStatus')) {
      const perm = Scheduler.getNotificationPermission();
      const map = {
        granted: 'Izin Notifikasi: Diizinkan',
        denied: 'Izin Notifikasi: Diblokir Browser',
        default: 'Izin Notifikasi: Belum Diminta',
        unsupported: 'Notifikasi Sistem: Gunakan Toast In-App'
      };
      $('notifPermissionStatus').textContent = map[perm] || perm;
    }
    if ($('lastDailyCheckLabel')) {
      $('lastDailyCheckLabel').textContent = state.settings.lastDailyCheckDate
        ? `Cek harian terakhir: ${F.formatDateID(state.settings.lastDailyCheckDate)}`
        : 'Cek harian otomatis aktif';
    }
    renderSecurityLogs();
    updateGeminiStatusUI();
    renderAutoBackupList();
  }

  function renderSecurityLogs() {
    const box = $('securityLogList');
    if (!box) return;
    if (!state.logs || !state.logs.length) {
      box.innerHTML = '<div class="empty-msg" style="padding:12px;">Belum ada catatan aktivitas lokal.</div>';
      return;
    }
    box.innerHTML = state.logs.slice(0, 8).map(log => {
      const timeStr = new Date(log.timestamp).toLocaleString('id-ID', {
        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
      });
      return `
        <div class="log-item">
          <div>
            <span class="badge badge-sage" style="font-size:10px; padding:1px 6px; margin-right:6px;">${F.escapeHTML(log.action)}</span>
            <span>${F.escapeHTML(log.detail)}</span>
          </div>
          <span class="num-tab" style="color:var(--text-muted); white-space:nowrap;">${F.escapeHTML(timeStr)}</span>
        </div>
      `;
    }).join('');
  }

  /* -------------------- DATA REFRESH & DASHBOARD -------------------- */
  async function loadData(showFeedback) {
    $('syncIcon')?.classList.add('spin-icon', 'is-syncing');
    if (showFeedback) {
      renderSkeletonState();
      await new Promise(r => global.setTimeout(r, 240));
    }
    try {
      const data = await Storage.getAppData();
      state.loans = data.loans || [];
      state.months = data.monthNames || [];
      state.settings = data.settings || Object.assign({}, Storage.DEFAULT_SETTINGS);
      state.meta = data.meta || {};
      state.logs = data.logs || [];
      state.storageEngine = data.storageEngine || 'IndexedDB';

      $('syncStatusText').textContent = `${state.loans.length} Transaksi • Lokal Aktif`;
      applyThemeUI(state.settings.theme || 'light');
      if (state.settings.sidebarCollapsed) {
        document.body.classList.add('sidebar-collapsed');
      } else {
        document.body.classList.remove('sidebar-collapsed');
      }
      loadAdminConfigUI();
      populateMonthDropdowns();
      Chart.renderTrendChart($('financeChart'), state.loans, state.months);
      updateDashboard();
      renderKSTable();
      updateSedekahWidget();
      refreshAIInsights();
      renderAdminPanelDetails();

      if (showFeedback) {
        showNotification('Sinkronisasi Selesai', `${state.loans.length} transaksi & status jatuh tempo diperbarui.`);
      }
    } catch (err) {
      console.error('[GZApp] Gagal memuat data lokal:', err);
      $('syncStatusText').textContent = 'Gagal membaca penyimpanan lokal';
      showNotification('Error Penyimpanan', err.message);
    } finally {
      $('syncIcon')?.classList.remove('spin-icon', 'is-syncing');
      observeScrollReveal();
    }
  }

  function populateMonthDropdowns() {
    const filterSelect = $('monthFilter');
    const prevSelected = filterSelect.value || 'ALL';
    const inputSelect = $('inputBulan');
    const editSelect = $('editBulan');

    filterSelect.innerHTML = '<option value="ALL">Semua Bulan</option>';
    inputSelect.innerHTML = '';
    if (editSelect) editSelect.innerHTML = '';

    state.months.forEach(bulan => {
      const opt = `<option value="${F.escapeHTML(bulan)}">${F.escapeHTML(bulan)}</option>`;
      filterSelect.insertAdjacentHTML('beforeend', opt);
      inputSelect.insertAdjacentHTML('beforeend', opt);
      if (editSelect) editSelect.insertAdjacentHTML('beforeend', opt);
    });

    if (prevSelected !== 'ALL' && state.months.includes(prevSelected)) {
      filterSelect.value = prevSelected;
    }
    if (state.months.length > 0) {
      inputSelect.value = state.months[state.months.length - 1];
    }
  }

  function onMonthChange() {
    const selected = $('monthFilter').value;
    showNotification('Periode Diubah', selected === 'ALL' ? 'Menampilkan semua bulan' : `Periode: Bulan ${selected}`);
    updateDashboard();
    refreshAIInsights();
  }

  const PRIVACY_KEY = 'gz_privacy_mask';

  function formatKpiMoney(amount) {
    return state.privacyMasked ? 'Rp ••••••••' : `Rp ${F.formatRupiah(amount)}`;
  }

  function updatePrivacyEyeUI() {
    const openIco = $('heroEyeOpen');
    const closedIco = $('heroEyeClosed');
    if (openIco) openIco.style.display = state.privacyMasked ? 'none' : 'block';
    if (closedIco) closedIco.style.display = state.privacyMasked ? 'block' : 'none';
  }

  function togglePrivacyMask(e) {
    if (e) e.stopPropagation();
    state.privacyMasked = !state.privacyMasked;
    safeLocalSet(PRIVACY_KEY, state.privacyMasked ? '1' : '0');
    updatePrivacyEyeUI();
    updateDashboard();
  }

  function updateDashboard() {
    const selectedMonth = $('monthFilter').value;
    state.currentMonthData = selectedMonth === 'ALL'
      ? state.loans
      : state.loans.filter(i => i.bulan === selectedMonth);

    $('printMonthLabel').textContent = `Periode Laporan: ${selectedMonth === 'ALL' ? 'Semua Bulan' : 'Bulan ' + selectedMonth}`;
    $('printDate').textContent = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    const m = F.computeLoanMetrics(state.currentMonthData);

    $('grandTotal').textContent = formatKpiMoney(m.omzet);
    $('heroReturnPct').textContent = `${m.returnPct}% Kembali`;
    $('heroReturnBar').style.width = `${m.returnPct}%`;

    $('totalPinjaman').textContent = formatKpiMoney(m.modal);
    $('totalKembali').textContent = formatKpiMoney(m.kembali);
    $('totalPiutang').textContent = formatKpiMoney(m.piutang);
    $('riskHighVal').textContent = `${m.countTempo} Debitur`;
    $('riskHighNominal').textContent = formatKpiMoney(m.overdueNominal);
    $('riskLowSummary').textContent = `Aman: ${m.countAman} Debitur`;

    $('pillCountLunas').textContent = `Lunas: ${m.countLunas}`;
    $('pillCountAman').textContent = `Aman: ${m.countAman}`;
    $('pillCountTempo').textContent = `Jatuh Tempo: ${m.countTempo}`;
    $('pillCountTotal').textContent = `Total: ${state.currentMonthData.length}`;

    if ($('printFeeTotal')) $('printFeeTotal').textContent = formatKpiMoney(m.fee);
    if ($('printFeePengelola')) $('printFeePengelola').textContent = formatKpiMoney(m.pengelola);
    if ($('printFeeSedekah')) $('printFeeSedekah').textContent = formatKpiMoney(m.sedekah);
    if ($('printFeeDarurat')) $('printFeeDarurat').textContent = formatKpiMoney(m.darurat);
    if ($('printSummaryCount')) {
      $('printSummaryCount').textContent = `${state.currentMonthData.length} transaksi terdata pada periode ${selectedMonth === 'ALL' ? 'Semua Bulan' : 'Bulan ' + selectedMonth}.`;
    }
    if ($('printAdminNameFooter')) {
      $('printAdminNameFooter').textContent = (state.settings && state.settings.adminName) || Storage.DEFAULT_SETTINGS.adminName;
    }
    if ($('printAdminSigBox')) {
      const sig = F.isSafeImageSrc(state.settings && state.settings.adminSignature) ? state.settings.adminSignature : Receipt.DEFAULT_SIGNATURE_SVG;
      $('printAdminSigBox').innerHTML = `<img src="${sig}" alt="Tanda Tangan" style="max-height:30pt; max-width:110pt; object-fit:contain;">`;
    }

    renderUrgentOverdueBanner(m.overdueItems);

    $('searchInput').value = '';
    state.currentStatusFilter = 'ALL';
    updateFilterPillsUI();
    renderLoansView(state.currentMonthData);
  }

  function renderUrgentOverdueBanner(overdueItems) {
    const banner = $('urgentOverdueBanner');
    const listEl = $('urgentOverdueList');
    if (!banner || !listEl) return;

    if (!overdueItems || !overdueItems.length) {
      banner.classList.remove('show');
      listEl.innerHTML = '';
      return;
    }

    banner.classList.add('show');
    $('urgentBadgeCount').textContent = `${overdueItems.length} Debitur`;

    listEl.innerHTML = overdueItems.map(item => {
      const c = F.classifyLoanItem(item);
      const waMsg = F.buildWAMessage(item, state.settings.brandTitle);
      const waUrl = F.buildWhatsAppUrl(waMsg);
      return `
        <div class="urgent-chip-card">
          <div style="min-width:0;">
            <div style="font-size:13px; font-weight:800; color:var(--text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:130px;">${F.escapeHTML(item.nama)}</div>
            <div class="num-tab" style="font-size:11.5px; font-weight:700; color:var(--sakit-text);">Rp ${F.formatRupiah(c.total)}</div>
          </div>
          <div class="admin-only-action" style="display:flex; gap:5px;">
            <button type="button" class="btn btn-ghost btn-xs" style="padding:0 8px;" data-action="copy-wa" data-id="${F.escapeHTML(item.id)}">WA</button>
            <a href="${F.escapeHTML(waUrl)}" target="_blank" rel="noopener" class="btn btn-ghost btn-xs" style="padding:0 8px; text-decoration:none;" title="Buka WhatsApp">Kirim</a>
            <button type="button" class="btn btn-primary btn-xs" style="padding:0 9px;" data-action="paid" data-id="${F.escapeHTML(item.id)}">Lunas</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function filterStatus(status) {
    state.currentStatusFilter = status;
    updateFilterPillsUI();
    applyFilters();
  }

  function updateFilterPillsUI() {
    ['ALL', 'Jatuh Tempo', 'Aman', 'Lunas'].forEach(s => {
      if ($(`pill-${s}`)) $(`pill-${s}`).classList.toggle('active', state.currentStatusFilter === s);
    });
  }

  function applyFilters() {
    const query = ($('searchInput').value || '').toLowerCase().trim();
    const filtered = state.currentMonthData.filter(item => {
      const matchQuery = !query ||
        item.nama.toLowerCase().includes(query) ||
        String(item.catatan || '').toLowerCase().includes(query) ||
        item.bulan.toLowerCase().includes(query);
      const c = F.classifyLoanItem(item);
      if (state.currentStatusFilter === 'Jatuh Tempo') return matchQuery && c.isOverdue;
      if (state.currentStatusFilter === 'Aman') return matchQuery && !c.isOverdue && !c.isPaid;
      if (state.currentStatusFilter === 'Lunas') return matchQuery && c.isPaid;
      return matchQuery;
    });
    renderLoansView(filtered);
  }

  function renderLoansView(dataArray) {
    const tbody = $('loanTableBody');
    const tfoot = $('loanTableFoot');
    const mobileList = $('mobileLoanList');
    tbody.innerHTML = '';
    tfoot.innerHTML = '';
    if (mobileList) mobileList.innerHTML = '';

    if (!dataArray || !dataArray.length) {
      tbody.innerHTML = '<tr><td colspan="11" class="empty-msg">Tidak ada data peminjam yang sesuai filter.</td></tr>';
      if (mobileList) mobileList.innerHTML = '<div class="empty-msg">Tidak ada data peminjam yang sesuai filter.</div>';
      return;
    }

    let sumPinjaman = 0;
    let sumFee = 0;

    dataArray.forEach((item, idx) => {
      const c = F.classifyLoanItem(item);
      sumPinjaman += c.pinjaman;
      sumFee += c.fee15;

      const safeId = F.escapeHTML(item.id);
      const safeNama = F.escapeHTML(item.nama);
      const safeCatatan = F.escapeHTML(item.catatan);
      const statusBadge = c.isPaid
        ? '<span class="badge badge-hadir"><span class="st-dot"></span>Lunas</span>'
        : (c.isOverdue
          ? '<span class="badge badge-sakit"><span class="st-dot"></span>Jatuh Tempo</span>'
          : `<span class="badge badge-izin"><span class="st-dot"></span>${F.escapeHTML(item.sisa)}</span>`);

      const riskBadge = c.isOverdue
        ? '<span class="badge badge-sakit">Tinggi</span>'
        : (c.isPaid ? '<span class="badge badge-off">Selesai</span>' : '<span class="badge badge-cuti">Rendah</span>');

      const hasEvidence = item.evidence && item.evidence.length > 0;
      const evBtn = hasEvidence
        ? `<button type="button" class="btn-act" data-action="evidence" data-id="${safeId}">Bukti (${item.evidence.length})</button>`
        : '<span style="color:var(--text-muted);">—</span>';

      const waBtn = c.isOverdue ? `<button type="button" class="btn-act act-wa" data-action="wa" data-id="${safeId}" title="Tagih via WhatsApp">Tagih WA</button>` : '';
      const paidBtn = c.isPaid ? '' : `<button type="button" class="btn-act act-in" data-action="paid" data-id="${safeId}">Lunas</button>`;
      const rcptBtn = `<button type="button" class="btn-act" data-action="receipt" data-id="${safeId}">Kuitansi</button>`;
      const editBtn = `<button type="button" class="btn-act" data-action="edit" data-id="${safeId}">Ubah</button>`;
      const delBtn = `<button type="button" class="btn-act act-del" data-action="delete" data-id="${safeId}">Hapus</button>`;

      tbody.insertAdjacentHTML('beforeend', `
        <tr class="${c.isOverdue ? 'row-late' : ''}">
          <td class="col-center num-tab" style="color:var(--text-muted);">${idx + 1}</td>
          <td class="col-center"><span class="badge badge-sage">${F.escapeHTML(item.bulan)}</span></td>
          <td class="num-tab">${F.escapeHTML(item.tgl)}</td>
          <td class="col-center">${statusBadge}</td>
          <td class="col-center">${riskBadge}</td>
          <td>
            <div class="member-cell">
              <span class="avatar" data-action="detail" data-id="${safeId}">${F.escapeHTML(F.getInitials(item.nama))}</span>
              <button type="button" class="member-link" data-action="detail" data-id="${safeId}">${safeNama}</button>
            </div>
          </td>
          <td class="col-right num-tab">Rp ${F.formatRupiah(c.pinjaman)}</td>
          <td class="col-right num-tab" style="font-weight:700; color:var(--accent-text);">Rp ${F.formatRupiah(c.fee15)}</td>
          <td style="color:var(--text-secondary); max-width:190px; overflow:hidden; text-overflow:ellipsis;">${safeCatatan || '<span style="color:var(--text-muted);">—</span>'}</td>
          <td class="col-center no-print">${evBtn}</td>
          <td style="text-align:right;" class="no-print">${waBtn}${paidBtn}${rcptBtn}${editBtn}${delBtn}</td>
        </tr>
      `);

      if (mobileList) {
        mobileList.insertAdjacentHTML('beforeend', `
          <div class="m-loan-card ${c.isOverdue ? 'is-late' : ''}">
            <div class="m-loan-top">
              <div class="m-loan-identity" data-action="detail" data-id="${safeId}">
                <span class="avatar">${F.escapeHTML(F.getInitials(item.nama))}</span>
                <div style="min-width:0;">
                  <div class="m-loan-name">${safeNama}</div>
                  <div class="m-loan-meta">${F.escapeHTML(item.bulan)} • ${F.escapeHTML(item.tgl)}</div>
                </div>
              </div>
              <div>${statusBadge}</div>
            </div>
            <div class="m-loan-amounts" data-action="detail" data-id="${safeId}">
              <div><div class="m-amt-label">Pokok Pinjaman</div><div class="m-amt-val">Rp ${F.formatRupiah(c.pinjaman)}</div></div>
              <div style="text-align:right;"><div class="m-amt-label">Jasa (15%)</div><div class="m-amt-val" style="color:var(--accent-text);">Rp ${F.formatRupiah(c.fee15)}</div></div>
            </div>
            ${safeCatatan ? `<div class="m-loan-note">Catatan: ${safeCatatan}</div>` : ''}
            <div class="m-loan-actions">${waBtn}${paidBtn}${rcptBtn}${hasEvidence ? evBtn : ''}${editBtn}${delBtn}</div>
          </div>
        `);
      }
    });

    if (mobileList) {
      mobileList.insertAdjacentHTML('beforeend', `
        <div class="m-loan-summary-bar">
          <span style="color:var(--text-muted);">Total (${dataArray.length} Data)</span>
          <span class="num-tab" style="color:var(--accent-text);">Rp ${F.formatRupiah(sumPinjaman + sumFee)}</span>
        </div>
      `);
    }

    tfoot.innerHTML = `
      <tr>
        <td colspan="6" class="col-right" style="font-size:11.5px; text-transform:uppercase; color:var(--text-muted);">Total Ditampilkan (${dataArray.length} Data):</td>
        <td class="col-right num-tab">Rp ${F.formatRupiah(sumPinjaman)}</td>
        <td class="col-right num-tab" style="color:var(--accent-text);">Rp ${F.formatRupiah(sumFee)}</td>
        <td colspan="3" class="no-print"></td>
      </tr>
    `;
    global.requestAnimationFrame(observeScrollReveal);
  }

  /* -------------------- KEUNTUNGAN & SEDEKAH -------------------- */
  function updateSedekahWidget() {
    const m = F.computeLoanMetrics(state.loans);
    $('ksCardTotalFee').textContent = `Rp ${F.formatRupiah(m.fee)}`;
    $('ksCardPengelola').textContent = `Rp ${F.formatRupiah(m.pengelola)}`;
    $('targetSedekahNominal').textContent = `Rp ${F.formatRupiah(m.sedekah)}`;
    $('ksCardDarurat').textContent = `Rp ${F.formatRupiah(m.darurat)}`;
    $('progressSedekahPercent').textContent = `${m.sedekahPct}% Terkumpul`;
    $('sedekahProgressBar').style.width = `${m.sedekahPct}%`;
  }

  function renderKSTable() {
    const tbody = $('ksTableBody');
    const tfoot = $('ksTableFoot');
    tbody.innerHTML = '';
    tfoot.innerHTML = '';

    const breakdown = F.computeMonthlyBreakdown(state.loans, state.months);
    if (!breakdown.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-msg">Belum ada data pembagian jasa.</td></tr>';
      return;
    }

    let sP = 0, sF = 0, s10 = 0, s3 = 0, s2 = 0;
    breakdown.forEach((row, idx) => {
      sP += row.modal;
      sF += row.fee15;
      s10 += row.pengelola;
      s3 += row.sedekah;
      s2 += row.darurat;

      tbody.insertAdjacentHTML('beforeend', `
        <tr>
          <td class="col-center num-tab" style="color:var(--text-muted);">${idx + 1}</td>
          <td class="col-center"><span class="badge badge-sage">${F.escapeHTML(row.bulan)}</span></td>
          <td class="col-right num-tab">Rp ${F.formatRupiah(row.modal)}</td>
          <td class="col-right num-tab" style="font-weight:700; color:var(--accent-text);">Rp ${F.formatRupiah(row.fee15)}</td>
          <td class="col-right num-tab">Rp ${F.formatRupiah(row.pengelola)}</td>
          <td class="col-right num-tab" style="color:var(--cuti-text); font-weight:600;">Rp ${F.formatRupiah(row.sedekah)}</td>
          <td class="col-right num-tab" style="color:var(--izin-text); font-weight:600;">Rp ${F.formatRupiah(row.darurat)}</td>
        </tr>
      `);
    });

    tfoot.innerHTML = `
      <tr>
        <td colspan="2" class="col-right" style="font-size:11.5px; text-transform:uppercase; color:var(--text-muted);">Akumulasi Total:</td>
        <td class="col-right num-tab">Rp ${F.formatRupiah(sP)}</td>
        <td class="col-right num-tab" style="color:var(--accent-text);">Rp ${F.formatRupiah(sF)}</td>
        <td class="col-right num-tab">Rp ${F.formatRupiah(s10)}</td>
        <td class="col-right num-tab" style="color:var(--cuti-text);">Rp ${F.formatRupiah(s3)}</td>
        <td class="col-right num-tab" style="color:var(--izin-text);">Rp ${F.formatRupiah(s2)}</td>
      </tr>
    `;
  }

  /* -------------------- MODALS & CRUD -------------------- */
  function openModalById(id) {
    const el = $(id);
    if (!el) return;
    el.classList.add('open');
    el.classList.add('show');
  }

  function closeModalById(id) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('open');
    el.classList.remove('show');
  }

  function findLoanById(id) {
    return state.loans.find(l => l.id === id) || null;
  }

  function createEvidenceInputRow(containerId, val) {
    const container = $(containerId);
    if (!container) return;
    const div = document.createElement('div');
    div.className = 'evidence-row';
    div.innerHTML = `
      <input type="url" value="${F.escapeHTML(val || '')}" required placeholder="https://drive.google.com/..." class="field" style="flex:1;">
      <button type="button" class="btn btn-ghost btn-xs" data-ev-paste>Tempel</button>
      <button type="button" class="btn btn-danger-ghost btn-xs" data-ev-remove>Hapus</button>
    `;
    div.querySelector('[data-ev-paste]').addEventListener('click', () => {
      pasteIntoInput(div.querySelector('input[type="url"]'));
    });
    div.querySelector('[data-ev-remove]').addEventListener('click', () => {
      if (container.querySelectorAll('.evidence-row').length <= 1) {
        showNotification('Perhatian', 'Minimal 1 link bukti transaksi diperlukan.');
        return;
      }
      div.remove();
    });
    container.appendChild(div);
  }

  function openAddModal() {
    if (!requireAdminAccess('Tambah peminjam')) return;
    closeMobileSidebar();
    $('debtorForm').reset();
    const todayIso = F.toIsoDate(new Date());
    $('inputTgl').value = todayIso;
    const todayMonth = F.formatMonthLabelFromDate(todayIso);
    if (state.months.includes(todayMonth)) {
      $('inputBulan').value = todayMonth;
    } else if (state.months.length > 0) {
      $('inputBulan').value = state.months[state.months.length - 1];
    }
    const container = $('addEvidenceContainer');
    container.innerHTML = '';
    createEvidenceInputRow('addEvidenceContainer', '');
    openModalById('addDebtorModal');
  }

  async function submitNewMonth() {
    if (!requireAdminAccess('Tambah periode bulan')) return;
    const val = $('newMonthInput').value.trim();
    if (!val) {
      showNotification('Perhatian', 'Masukkan nama periode bulan terlebih dahulu.');
      return;
    }
    try {
      const res = await Storage.addMonth(val);
      $('newMonthInput').value = '';
      closeModalById('newMonthModal');
      await loadData(false);
      $('inputBulan').value = res.monthName;
      showNotification('Berhasil', `Tab bulan ${res.monthName} siap digunakan.`);
    } catch (err) {
      showNotification('Gagal', err.message);
    }
  }

  async function submitDebtorForm(e) {
    e.preventDefault();
    if (!requireAdminAccess('Simpan data peminjam')) return;
    const links = [...$('addEvidenceContainer').querySelectorAll('input[type="url"]')]
      .map(inp => inp.value.trim())
      .filter(Boolean);

    if (!links.length) {
      showNotification('Perhatian', 'Minimal 1 link bukti transfer wajib diisi.');
      return;
    }

    const btn = $('submitBtn');
    btn.textContent = 'Menyimpan...';
    btn.disabled = true;

    try {
      await Storage.addDebtor({
        bulan: $('inputBulan').value,
        tgl: $('inputTgl').value,
        nama: $('inputNama').value,
        pinjaman: $('inputPinjaman').value,
        catatan: $('inputCatatan').value,
        evidence: links
      });
      closeModalById('addDebtorModal');
      showNotification('Tersimpan', 'Data peminjam baru berhasil disimpan ke perangkat.');
      const namaBaru = $('inputNama').value.trim();
      await loadData(false);
      await pushLocalToFirebase(true, `Tambah: ${namaBaru}`);
    } catch (err) {
      showNotification('Gagal', err.message);
    } finally {
      btn.textContent = 'Simpan Data';
      btn.disabled = false;
    }
  }

  function openEditModal(loanId) {
    if (!requireAdminAccess('Ubah data peminjam')) return;
    const item = findLoanById(loanId);
    if (!item) return;
    $('editLoanId').value = item.id;
    $('editOldBulan').value = item.bulan;
    $('editNo').value = item.no;
    $('editBulan').value = item.bulan;
    $('editTgl').value = item.tglIso || F.toIsoDate(item.tgl);
    $('editNama').value = item.nama;
    $('editPinjaman').value = item.pinjaman;
    $('editCatatan').value = item.catatan || '';

    const container = $('editEvidenceContainer');
    container.innerHTML = '';
    if (item.evidence && item.evidence.length) {
      item.evidence.forEach(url => createEvidenceInputRow('editEvidenceContainer', url));
    } else {
      createEvidenceInputRow('editEvidenceContainer', '');
    }
    openModalById('editDebtorModal');
  }

  async function submitEditForm(e) {
    e.preventDefault();
    if (!requireAdminAccess('Simpan perubahan')) return;
    const links = [...$('editEvidenceContainer').querySelectorAll('input[type="url"]')]
      .map(inp => inp.value.trim())
      .filter(Boolean);

    if (!links.length) {
      showNotification('Perhatian', 'Minimal 1 link bukti wajib diisi.');
      return;
    }

    const btn = $('editSubmitBtn');
    btn.textContent = 'Menyimpan...';
    btn.disabled = true;

    try {
      const res = await Storage.editDebtor({
        id: $('editLoanId').value,
        oldBulan: $('editOldBulan').value,
        bulan: $('editBulan').value,
        no: $('editNo').value,
        tgl: $('editTgl').value,
        nama: $('editNama').value,
        pinjaman: $('editPinjaman').value,
        catatan: $('editCatatan').value,
        evidence: links
      });
      closeModalById('editDebtorModal');
      const namaEdit = $('editNama').value.trim();
      showNotification('Diperbarui', res.message);
      await loadData(false);
      await pushLocalToFirebase(true, `Ubah: ${namaEdit}`);
    } catch (err) {
      showNotification('Gagal', err.message);
    } finally {
      btn.textContent = 'Simpan Perubahan';
      btn.disabled = false;
    }
  }

  async function markPaid(loanId) {
    if (!requireAdminAccess('Tandai lunas')) return;
    const item = findLoanById(loanId);
    try {
      await Storage.markAsPaid(loanId);
      showNotification('Lunas', 'Status pinjaman diubah menjadi Lunas.');
      await loadData(false);
      await pushLocalToFirebase(true, `Lunas: ${item ? item.nama : loanId}`);
    } catch (err) {
      showNotification('Gagal', err.message);
    }
  }

  function openDeleteModal(loanId) {
    if (!requireAdminAccess('Hapus data')) return;
    const item = findLoanById(loanId);
    if (!item) return;
    state.deleteTargetId = item.id;
    $('delName').textContent = item.nama;
    openModalById('deleteModal');
  }

  async function confirmDeleteLoan() {
    if (!requireAdminAccess('Hapus data')) return;
    if (!state.deleteTargetId) return;
    const btn = $('confirmDeleteBtn');
    btn.textContent = 'Menghapus...';
    btn.disabled = true;
    try {
      const targetItem = findLoanById(state.deleteTargetId);
      await Storage.deleteDebtor(state.deleteTargetId);
      state.deleteTargetId = null;
      closeModalById('deleteModal');
      showNotification('Dihapus', 'Data pinjaman berhasil dihapus permanen.');
      await loadData(false);
      await pushLocalToFirebase(true, `Hapus: ${targetItem ? targetItem.nama : 'Debitur'}`);
    } catch (err) {
      showNotification('Gagal', err.message);
    } finally {
      btn.textContent = 'Hapus Permanen';
      btn.disabled = false;
    }
  }

  function openBorrowerDetail(loanId) {
    const item = findLoanById(loanId);
    if (!item) return;
    const c = F.classifyLoanItem(item);
    const safeId = F.escapeHTML(item.id);

    $('borrowerDetailBody').innerHTML = `
      <div class="detail-hero">
        <div class="detail-avatar-lg">${F.escapeHTML(F.getInitials(item.nama))}</div>
        <div style="min-width:0; flex:1;">
          <div style="font-size:16px; font-weight:700;">${F.escapeHTML(item.nama)}</div>
          <div style="font-size:12.5px; color:var(--text-muted);">Periode ${F.escapeHTML(item.bulan)} • No. #${F.escapeHTML(String(item.no))}</div>
        </div>
      </div>
      <div>
        <div class="info-line"><span style="color:var(--text-muted);">Tanggal Pinjam</span><strong class="num-tab">${F.escapeHTML(item.tgl)}</strong></div>
        <div class="info-line"><span style="color:var(--text-muted);">Jatuh Tempo (30 Hari)</span><strong class="num-tab">${F.escapeHTML(item.tempo)}</strong></div>
        <div class="info-line"><span style="color:var(--text-muted);">Status Pinjaman</span><strong>${F.escapeHTML(item.sisa)}</strong></div>
        <div class="info-line"><span style="color:var(--text-muted);">Pokok Pinjaman</span><strong class="num-tab">Rp ${F.formatRupiah(c.pinjaman)}</strong></div>
        <div class="info-line"><span style="color:var(--text-muted);">Jasa Layanan (15%)</span><strong class="num-tab" style="color:var(--accent-text);">Rp ${F.formatRupiah(c.fee15)}</strong></div>
        <div class="info-line"><span style="color:var(--text-muted);">Total Kewajiban</span><strong class="num-tab" style="font-size:15.5px;">Rp ${F.formatRupiah(c.total)}</strong></div>
        <div class="info-line"><span style="color:var(--text-muted);">Catatan</span><span>${F.escapeHTML(item.catatan) || '—'}</span></div>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:8px; padding-top:4px;">
        <button type="button" class="btn btn-primary btn-xs" style="flex:1;" data-detail-action="receipt" data-id="${safeId}">Buka Kuitansi</button>
        <button type="button" class="btn btn-ghost btn-xs admin-only-action" style="flex:1;" data-detail-action="edit" data-id="${safeId}">Ubah Data</button>
        ${!c.isPaid ? `<button type="button" class="btn btn-sage btn-xs admin-only-action" style="flex:1;" data-detail-action="paid" data-id="${safeId}">Tandai Lunas</button>` : ''}
      </div>
    `;
    openModalById('borrowerDetailModal');
  }

  function openEvidenceModal(loanId) {
    const item = findLoanById(loanId);
    if (!item) return;
    const box = $('modalLinksContainer');
    box.innerHTML = `<div style="font-size:13px; color:var(--text-muted);">Bukti transaksi milik <strong>${F.escapeHTML(item.nama)}</strong>:</div>`;
    (item.evidence || []).forEach((url, i) => {
      const safeUrl = F.escapeHTML(url);
      box.insertAdjacentHTML('beforeend', `
        <div class="info-line">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:600;">Lampiran Bukti #${i + 1}</div>
            <div style="font-size:11.5px; color:var(--text-muted); overflow:hidden; text-overflow:ellipsis;">${safeUrl}</div>
          </div>
          <div style="display:flex; gap:6px; flex-shrink:0;">
            <button type="button" class="btn btn-ghost btn-xs" data-copy-url="${safeUrl}">Salin</button>
            <a href="${safeUrl}" target="_blank" rel="noopener" class="btn btn-primary btn-xs" style="text-decoration:none;">Buka &nearr;</a>
          </div>
        </div>
      `);
    });
    openModalById('evidenceModal');
  }

  function showCardDetails(type, title) {
    const filtered = state.currentMonthData.filter(item => {
      const c = F.classifyLoanItem(item);
      if (type === 'LUNAS') return c.isPaid;
      if (type === 'PIUTANG') return !c.isPaid;
      if (type === 'AMAN') return !c.isOverdue && !c.isPaid;
      if (type === 'JATUH_TEMPO') return c.isOverdue;
      return true;
    });

    const nominalLabel = type === 'MODAL' ? 'Pokok Pinjaman' : 'Total (Pokok + Jasa)';
    const tbody = $('detailModalBody');
    tbody.innerHTML = '';
    let total = 0;

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-msg">Tidak ada rincian data untuk kategori ini.</td></tr>';
    } else {
      filtered.forEach((item, i) => {
        const c = F.classifyLoanItem(item);
        const val = type === 'MODAL' ? c.pinjaman : c.total;
        total += val;
        const bCls = c.isPaid ? 'badge-hadir' : (c.isOverdue ? 'badge-sakit' : 'badge-izin');
        tbody.insertAdjacentHTML('beforeend', `
          <tr>
            <td class="col-center num-tab" style="color:var(--text-muted);">${i + 1}</td>
            <td><strong>${F.escapeHTML(item.nama)}</strong></td>
            <td class="col-center"><span class="badge badge-sage">${F.escapeHTML(item.bulan)}</span></td>
            <td class="col-center"><span class="badge ${bCls}">${F.escapeHTML(item.sisa)}</span></td>
            <td class="col-right num-tab">Rp ${F.formatRupiah(val)}</td>
          </tr>
        `);
      });
    }

    $('detailModalFoot').innerHTML = `
      <tr>
        <td colspan="4" class="col-right" style="font-size:11.5px; text-transform:uppercase; color:var(--text-muted);">Total ${nominalLabel}:</td>
        <td class="col-right num-tab" style="color:var(--accent-text);">Rp ${F.formatRupiah(total)}</td>
      </tr>
    `;
    $('detailModalTitle').textContent = title;
    $('detailModalSubtitle').textContent = `${filtered.length} transaksi ditemukan`;
    openModalById('detailCardModal');
  }

  /* -------------------- RECEIPT & PNG EXPORT -------------------- */
  function openReceipt(loanId) {
    const item = findLoanById(loanId);
    if (!item) return;
    state.activeReceiptItem = item;
    const prepared = Receipt.prepareReceiptData(item, state.settings);
    const meta = prepared.meta;
    const s = state.settings;

    $('receiptPreviewView').style.display = 'flex';
    $('receiptExportState').style.display = 'none';
    $('receiptExportState').innerHTML = '';
    $('receiptDownloadFooter').style.display = 'flex';

    const logoHTML = s.logoImage ? `<img src="${s.logoImage}" alt="Logo">` : F.escapeHTML(s.logoText || 'GZ');
    $('receiptLogoBox').innerHTML = logoHTML;
    $('receiptBrandTitle').textContent = s.brandTitle || 'USAHA GEN Z';
    $('rcptNama').textContent = meta.nama;
    $('rcptBulan').textContent = meta.bulan;
    $('rcptTgl').textContent = meta.tgl;
    $('rcptCatatan').textContent = meta.catatan;
    $('rcptNominalPinjaman').textContent = 'Rp ' + F.formatRupiah(meta.pinjaman);
    $('rcptFee').textContent = 'Rp ' + F.formatRupiah(meta.fee15);
    $('rcptTotalTagihan').textContent = 'Rp ' + F.formatRupiah(meta.total);
    $('rcptNoRef').textContent = meta.noRef;
    $('rcptPrintTime').textContent = meta.printTime;
    $('rcptAdminName').textContent = s.adminName || Storage.DEFAULT_SETTINGS.adminName;
    $('rcptSignatureContainer').innerHTML = `<img src="${s.adminSignature || Receipt.DEFAULT_SIGNATURE_SVG}" alt="Tanda Tangan" style="max-height:46px; max-width:140px; object-fit:contain;">`;

    openModalById('receiptModal');
  }

  function downloadReceiptPNG() {
    if (!state.activeReceiptItem) return;
    const btn = $('btnDownloadReceiptPNG');
    btn.textContent = 'Membuat PNG...';
    btn.classList.add('btn-downloading');
    btn.disabled = true;

    Receipt.generatePNG(state.activeReceiptItem, state.settings, result => {
      btn.textContent = 'Unduh PNG';
      btn.classList.remove('btn-downloading');
      btn.disabled = false;
      const canShareFiles = Boolean(global.navigator && global.navigator.canShare && global.navigator.share);

      $('receiptPreviewView').style.display = 'none';
      $('receiptDownloadFooter').style.display = 'none';
      $('receiptExportState').style.display = 'flex';
      $('receiptExportState').innerHTML = `
        <span class="badge badge-hadir" style="padding:6px 14px; font-size:12.5px;">Kuitansi PNG HD Siap</span>
        <img src="${result.dataUrl}" alt="Pratinjau Kuitansi" class="receipt-preview-img">
        <p style="font-size:12.5px; color:var(--text-secondary);">Simpan bukti transaksi ke perangkat atau bagikan langsung.</p>
        <a id="receiptDirectDownloadLink" href="${result.dataUrl}" download="${F.escapeHTML(result.fileName)}" class="btn btn-primary" style="width:100%; max-width:280px; text-decoration:none;">Unduh Kuitansi PNG</a>
        ${canShareFiles ? '<button type="button" id="btnShareReceiptFile" class="btn btn-sage" style="width:100%; max-width:280px;">Bagikan ke WhatsApp / Galeri</button>' : ''}
        <button type="button" id="btnBackToReceiptPreview" class="btn btn-ghost btn-xs">Lihat Detail Kuitansi</button>
      `;

      $('receiptDirectDownloadLink').addEventListener('click', e => {
        Receipt.triggerDownload(e);
      });
      if ($('btnShareReceiptFile')) {
        $('btnShareReceiptFile').addEventListener('click', () => {
          Receipt.shareReceiptFile(showNotification);
        });
      }
      if ($('receiptDirectDownloadLink')) {
        $('receiptDirectDownloadLink').addEventListener('click', () => animateDownloadButton($('receiptDirectDownloadLink'), '✓ PNG Terunduh'));
      }
      $('btnBackToReceiptPreview').addEventListener('click', () => {
        $('receiptExportState').style.display = 'none';
        $('receiptPreviewView').style.display = 'flex';
        $('receiptDownloadFooter').style.display = 'flex';
      });
      showNotification('PNG Siap', 'Kuitansi resolusi tinggi berhasil dibuat.');
    });
  }

  /* -------------------- GEMINI AI -------------------- */
  function updateGeminiStatusUI() {
    const hasKey = Boolean(state.settings.geminiApiKey && state.settings.geminiApiKey.trim().length > 10);
    if ($('geminiEngineBadge')) {
      $('geminiEngineBadge').textContent = hasKey ? `${state.settings.geminiModel || Gemini.DEFAULT_MODEL} Siap` : 'Mode Lokal (Offline Ready)';
    }
    if ($('adminGeminiStatusText')) {
      $('adminGeminiStatusText').textContent = hasKey ? 'Tersimpan Lokal' : 'Belum diatur';
    }
  }

  async function saveGeminiKeyAction() {
    const keyVal = $('geminiApiKeyInput').value.trim();
    if (!keyVal) {
      showNotification('Perhatian', 'Masukkan API Key Gemini terlebih dahulu.');
      return;
    }
    const modelVal = $('geminiModelSelect') ? $('geminiModelSelect').value : Gemini.DEFAULT_MODEL;
    state.settings = await Storage.updateSettings({ geminiApiKey: keyVal, geminiModel: modelVal });
    $('geminiApiKeyInput').value = '';
    updateGeminiStatusUI();
    showNotification('Tersimpan', 'API Key Gemini disimpan aman di perangkat Anda.');
  }

  async function clearGeminiKeyAction() {
    state.settings = await Storage.updateSettings({ geminiApiKey: '' });
    $('geminiApiKeyInput').value = '';
    updateGeminiStatusUI();
    showNotification('Dihapus', 'API Key Gemini dihapus dari perangkat.');
  }

  async function testGeminiKeyAction() {
    const btn = $('testGeminiKeyBtn');
    const pendingKey = $('geminiApiKeyInput').value.trim() || state.settings.geminiApiKey;
    const modelVal = $('geminiModelSelect') ? $('geminiModelSelect').value : state.settings.geminiModel;

    btn.textContent = 'Menguji...';
    btn.disabled = true;
    try {
      const res = await Gemini.testConnection(pendingKey, modelVal);
      if (res.success) {
        if ($('adminGeminiStatusText')) $('adminGeminiStatusText').textContent = 'Terverifikasi Aktif';
        showNotification('Terhubung', res.message);
      } else {
        if ($('adminGeminiStatusText')) $('adminGeminiStatusText').textContent = 'Kunci Bermasalah';
        showNotification('Verifikasi Gagal', res.message);
      }
    } finally {
      btn.textContent = 'Tes Koneksi';
      btn.disabled = false;
    }
  }

  function refreshAIInsights() {
    const data = state.currentMonthData;
    const remBox = $('aiReminderList');
    const selected = $('monthFilter') ? $('monthFilter').value : 'ALL';
    if ($('aiActivePeriodPill')) {
      $('aiActivePeriodPill').textContent = selected === 'ALL' ? 'Semua Bulan' : `Bulan ${selected}`;
    }

    if (!data || !data.length) {
      $('aiHealthScore').textContent = '0 / 100';
      $('aiHealthLabel').textContent = 'Kosong';
      $('aiHealthBar').style.width = '0%';
      $('aiOverdueCount').textContent = '0 Debitur';
      $('aiOverdueTotal').textContent = 'Potensi Dana Tertahan: Rp 0';
      $('aiNetProfit').textContent = 'Rp 0';
      $('aiTopDebtor').textContent = 'Pinjaman Terbesar: -';
      remBox.innerHTML = '<div class="empty-msg">Belum ada transaksi pada periode ini.</div>';
      return;
    }

    const m = F.computeLoanMetrics(data);
    const topItem = [...data].sort((a, b) => (Number(b.pinjaman) || 0) - (Number(a.pinjaman) || 0))[0];

    $('aiHealthScore').textContent = `${m.liquidityScore} / 100`;
    $('aiHealthLabel').textContent = m.healthLabel;
    $('aiHealthBar').style.width = `${m.liquidityScore}%`;
    $('aiOverdueCount').textContent = `${m.countTempo} Debitur`;
    $('aiOverdueTotal').textContent = `Potensi Dana Tertahan: Rp ${F.formatRupiah(m.overdueNominal)}`;
    $('aiNetProfit').textContent = `Rp ${F.formatRupiah(m.pengelola)}`;
    $('aiTopDebtor').textContent = `Terbesar: ${topItem.nama} (Rp ${F.formatRupiah(topItem.pinjaman)})`;

    if (!m.overdueItems.length) {
      remBox.innerHTML = '<div class="empty-msg">Tidak ada pinjaman jatuh tempo pada periode ini.</div>';
    } else {
      const sorted = [...m.overdueItems].sort((a, b) => F.classifyLoanItem(b).total - F.classifyLoanItem(a).total);
      remBox.innerHTML = sorted.map((item, idx) => {
        const c = F.classifyLoanItem(item);
        const waUrl = F.buildWhatsAppUrl(F.buildWAMessage(item, state.settings.brandTitle));
        return `
          <div class="reminder-item">
            <div style="min-width:0;">
              <div style="font-size:13.5px; font-weight:700;">${idx + 1}. ${F.escapeHTML(item.nama)}</div>
              <div class="num-tab" style="font-size:12px; color:var(--sakit-text); font-weight:600;">Total: Rp ${F.formatRupiah(c.total)} (${F.escapeHTML(item.bulan)})</div>
            </div>
            <div class="admin-only-action" style="display:flex; gap:6px; flex-shrink:0;">
              <button type="button" class="btn btn-primary btn-xs" data-action="copy-wa" data-id="${F.escapeHTML(item.id)}">Salin WA</button>
              <a href="${F.escapeHTML(waUrl)}" target="_blank" rel="noopener" class="btn btn-ghost btn-xs" style="text-decoration:none;">Buka WA</a>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  function setAILoadingState(loading) {
    state.isAIProcessing = loading;
    const btn = $('aiSubmitBtn');
    const input = $('aiPromptInput');
    if (btn) {
      btn.disabled = loading;
      btn.textContent = loading ? 'Proses...' : 'Analisis';
    }
    if (input) input.disabled = loading;
    document.querySelectorAll('.ai-chip').forEach(chip => {
      chip.disabled = loading;
      chip.style.opacity = loading ? '0.6' : '1';
    });
  }

  async function generateAIResponse(question) {
    const historyBox = $('aiChatHistory');
    const selected = $('monthFilter').value;
    const periodLabel = selected === 'ALL' ? 'Semua Bulan' : `Bulan ${selected}`;
    const loadId = 'ai-msg-' + Date.now();

    historyBox.insertAdjacentHTML('beforeend', `
      <div class="ai-msg user">${F.escapeHTML(question)}</div>
      <div id="${loadId}" class="ai-msg bot" style="color:var(--text-muted);">Menganalisis data keuangan (${F.escapeHTML(periodLabel)})...</div>
    `);
    historyBox.scrollTop = historyBox.scrollHeight;
    setAILoadingState(true);

    const historySnapshot = [...state.aiHistory];
    const res = await Gemini.askFinanceAI(
      question,
      periodLabel,
      state.currentMonthData,
      historySnapshot,
      state.settings.geminiApiKey,
      state.settings.geminiModel
    );

    setAILoadingState(false);
    const el = $(loadId);
    if (!el) return;
    el.style.color = 'var(--text-primary)';

    if (res && res.success && res.answer) {
      state.aiHistory.push({ role: 'user', text: question });
      state.aiHistory.push({ role: 'model', text: res.answer });
      if (state.aiHistory.length > 10) state.aiHistory = state.aiHistory.slice(-10);

      el.innerHTML = `${Gemini.formatAIMarkdown(res.answer)}<div style="margin-top:8px; display:flex; justify-content:flex-end;"><button type="button" class="btn btn-ghost btn-xs" style="height:26px; font-size:11px;" data-copy-ai>Salin Jawaban</button></div>`;
      el.querySelector('[data-copy-ai]').addEventListener('click', () => {
        copyText(res.answer, 'Disalin', 'Hasil analisis AI disalin ke clipboard.');
      });
    } else {
      const fallbackHtml = Gemini.buildLocalFallbackReply(question, periodLabel, state.currentMonthData);
      const reason = res && res.message ? res.message : 'Menggunakan analisis lokal offline.';
      el.innerHTML = `${fallbackHtml}<div style="margin-top:7px; padding-top:6px; border-top:1px solid var(--border); font-size:11.5px; color:var(--izin-text);">Info Sistem: ${F.escapeHTML(reason)}</div>`;
    }
    historyBox.scrollTop = historyBox.scrollHeight;
  }

  function resetAIChat() {
    state.aiHistory = [];
    $('aiChatHistory').innerHTML = '<div class="ai-msg bot">Riwayat percakapan dibersihkan. Silakan pilih topik analisis atau ajukan pertanyaan baru.</div>';
  }

  /* -------------------- BACKUP & RESTORE JSON -------------------- */
  async function exportBackupAction() {
    try {
      const includeApiKey = Boolean($('includeApiKeyBackup') && $('includeApiKeyBackup').checked);
      const payload = await Storage.exportBackupPayload({ includeApiKey });
      const jsonStr = JSON.stringify(payload, null, 2);
      const dateStamp = F.toIsoDate(new Date());
      const fileName = `usaha-gen-z-backup-${dateStamp}.json`;
      animateDownloadButton($('btnExportBackup'), '✓ Backup Terunduh');
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      if (global.median && global.median.share && global.median.share.downloadFile) {
        const reader = new FileReader();
        reader.onload = () => {
          global.median.share.downloadFile({ url: reader.result, filename: fileName });
        };
        reader.readAsDataURL(blob);
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }

      global.setTimeout(() => URL.revokeObjectURL(url), 4000);
      await loadData(false);
      showNotification('Backup Berhasil', `File ${fileName} siap disimpan.`);
    } catch (err) {
      showNotification('Backup Gagal', err.message);
    }
  }

  async function importBackupAction(file) {
    if (!requireAdminAccess('Pulihkan backup JSON')) return;
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      const res = await Storage.importBackupPayload(text);
      await loadData(false);
      await pushLocalToFirebase(true, 'Restore JSON');
      showNotification('Restore Berhasil', `${res.loansCount} transaksi & ${res.monthsCount} bulan dipulihkan.`);
    } catch (err) {
      showNotification('Restore Gagal', err.message);
    } finally {
      if ($('importBackupInput')) $('importBackupInput').value = '';
    }
  }

  async function confirmClearDatabase() {
    if (!requireAdminAccess('Kosongkan database')) return;
    try {
      await Storage.clearLoansData();
      closeModalById('confirmResetDbModal');
      await loadData(false);
      showNotification('Database Dikosongkan', 'Seluruh transaksi pinjaman telah dibersihkan.');
    } catch (err) {
      showNotification('Gagal', err.message);
    }
  }

  async function restoreDemoDatabase() {
    if (!requireAdminAccess('Muat data demo')) return;
    try {
      const res = await Storage.restoreDemoData();
      await loadData(false);
      showNotification('Data Demo Dimuat', `${res.loansCount} transaksi contoh berhasil dimuat ulang.`);
    } catch (err) {
      showNotification('Gagal', err.message);
    }
  }

  let cachedCloudBackups = [];

  async function renderAutoBackupList() {
    const listEl = $('autoBackupList');
    if (!listEl) return;

    const localList = (Storage && typeof Storage.listLocalAutoBackups === 'function')
      ? await Storage.listLocalAutoBackups()
      : [];

    let cloudList = [];
    if (Firebase && Firebase.getCurrentUser() && navigator.onLine && typeof Firebase.listCloudBackups === 'function') {
      try {
        cloudList = await Firebase.listCloudBackups();
      } catch (_) {
        cloudList = [];
      }
    }
    cachedCloudBackups = cloudList;

    if (!localList.length && !cloudList.length) {
      listEl.innerHTML = '<div class="empty-msg" style="padding:10px;">Belum ada snapshot otomatis. Snapshot otomatis dibuat setiap transaksi baru/perubahan data.</div>';
      return;
    }

    const fmt = iso => {
      try {
        return new Date(iso).toLocaleString('id-ID', {
          day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
        });
      } catch (_) {
        return String(iso || '');
      }
    };

    const rows = [];
    cloudList.forEach((snap, idx) => {
      rows.push(`
        <div class="auto-backup-item">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:700; color:var(--text-primary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${F.escapeHTML(snap.reason || 'Snapshot Cloud')}</div>
            <div style="font-size:11px; color:var(--text-muted);">${F.escapeHTML(fmt(snap.createdAt))} • ${Number(snap.loansCount) || 0} transaksi • <span style="color:var(--sage-text); font-weight:700;">Cloud</span></div>
          </div>
          <button type="button" class="btn btn-ghost btn-xs" data-restore-cloud="${idx}">Pulihkan</button>
        </div>
      `);
    });
    localList.forEach(snap => {
      rows.push(`
        <div class="auto-backup-item">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:700; color:var(--text-primary); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${F.escapeHTML(snap.reason || 'Snapshot Lokal')}</div>
            <div style="font-size:11px; color:var(--text-muted);">${F.escapeHTML(fmt(snap.createdAt))} • ${Number(snap.loansCount) || 0} transaksi • <span>Perangkat</span></div>
          </div>
          <button type="button" class="btn btn-ghost btn-xs" data-restore-local="${F.escapeHTML(snap.id)}">Pulihkan</button>
        </div>
      `);
    });
    listEl.innerHTML = rows.join('');
  }

  /* -------------------- SCHEDULER PREFERENCES -------------------- */
  async function saveReminderScheduleUI() {
    const mins = Number($('reminderIntervalSelect').value) || 0;
    const notifChecked = Boolean($('notificationsToggle').checked);

    if (notifChecked && Scheduler.getNotificationPermission() === 'default') {
      await Scheduler.requestNotificationPermission();
    }

    state.settings = await Storage.updateSettings({
      reminderIntervalMinutes: mins,
      notificationsEnabled: notifChecked
    });
    Scheduler.configureReminderInterval(mins);
    renderAdminPanelDetails();
    showNotification(
      'Pengingat Disimpan',
      mins > 0 ? `Pengingat jatuh tempo aktif setiap ${mins} menit.` : 'Pengingat interval otomatis dinonaktifkan.'
    );
  }

  /* -------------------- EVENT WIRING & INITIALIZATION -------------------- */
  function bindEvents() {
    // PIN keypad & keyboard
    document.querySelectorAll('[data-pin-key]').forEach(btn => {
      btn.addEventListener('click', () => pressPin(btn.getAttribute('data-pin-key')));
    });
    document.querySelectorAll('[data-pin-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-pin-action');
        if (act === 'clear') clearPin();
        if (act === 'backspace') deletePin();
      });
    });

    document.addEventListener('keydown', e => {
      const pinModal = $('pinModal');
      if (pinModal && !pinModal.classList.contains('hidden')) {
        if (e.key >= '0' && e.key <= '9') {
          e.preventDefault();
          pressPin(e.key);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          deletePin();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          clearPin();
        }
      }
    });

    // Navigation & Shell
    $('sidebarOverlay').addEventListener('click', closeMobileSidebar);
    $('btnMobileMenu').addEventListener('click', openMobileSidebar);
    $('btnCollapseSidebar').addEventListener('click', toggleSidebarCollapse);
    $('btnThemeToggle').addEventListener('click', toggleTheme);
    $('btnLockScreen').addEventListener('click', lockAppScreen);
    state.privacyMasked = safeLocalGet(PRIVACY_KEY) === '1';
    updatePrivacyEyeUI();
    if ($('btnPrivacyToggle')) $('btnPrivacyToggle').addEventListener('click', togglePrivacyMask);
    if ($('pinDirectInput')) {
      $('pinDirectInput').addEventListener('input', (e) => {
        const cleaned = String(e.target.value || '').replace(/\D/g, '').slice(0, 6);
        e.target.value = cleaned;
        state.enteredPin = cleaned;
        updatePinDots('normal');
        if ($('pinErrorMsg')) $('pinErrorMsg').textContent = '';
        updateCatMascotState(cleaned.length === 0 ? 'idle' : 'typing', cleaned.length);
        if (cleaned.length === 6) {
          global.setTimeout(verifyPin, 150);
        }
      });
    }
    if ($('btnTogglePinVis') && $('pinDirectInput')) {
      $('btnTogglePinVis').addEventListener('click', () => {
        const inp = $('pinDirectInput');
        inp.type = inp.type === 'password' ? 'text' : 'password';
      });
    }
    if ($('btnBiometricLogin')) $('btnBiometricLogin').addEventListener('click', verifyBiometricLogin);
    if ($('btnRegisterBiometric')) $('btnRegisterBiometric').addEventListener('click', registerBiometric);
    if ($('btnRemoveBiometric')) $('btnRemoveBiometric').addEventListener('click', removeBiometric);
    updateBiometricUI();
    if ($('btnLockNowAdmin')) $('btnLockNowAdmin').addEventListener('click', lockAppScreen);

    $('btnNewDebtorSidebar').addEventListener('click', openAddModal);
    $('mb-fab-add').addEventListener('click', openAddModal);
    if ($('mq-add')) $('mq-add').addEventListener('click', openAddModal);
    if ($('mq-print')) $('mq-print').addEventListener('click', () => $('btnPrintReport') && $('btnPrintReport').click());
    if ($('mq-sync')) $('mq-sync').addEventListener('click', () => $('btnSyncLocal') && $('btnSyncLocal').click());
    if ($('mq-admin')) $('mq-admin').addEventListener('click', () => state.isAdminMode ? switchView('admin') : openAdminLoginModal());

    // Mobile horizontal swipe between main tabs
    (function bindSwipeNav() {
      const ws = document.querySelector('.workspace-body');
      if (!ws) return;
      const order = state.isAdminMode ? ['dashboard', 'keuntungan', 'ai', 'admin'] : ['dashboard', 'keuntungan', 'ai'];
      let sx = 0, sy = 0;
      ws.addEventListener('touchstart', (e) => {
        if (window.innerWidth >= 768 || !e.touches || e.touches.length !== 1) return;
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
      }, { passive: true });
      ws.addEventListener('touchend', (e) => {
        if (window.innerWidth >= 768 || !e.changedTouches || e.changedTouches.length !== 1) return;
        if (e.target && e.target.closest && e.target.closest('.table-scroll, input, select, textarea, canvas')) return;
        const dx = e.changedTouches[0].clientX - sx;
        const dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) < 68 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
        const curIdx = order.findIndex(v => $(`section-${v}`) && $(`section-${v}`).style.display !== 'none');
        if (curIdx === -1) return;
        const nextIdx = dx < 0 ? Math.min(order.length - 1, curIdx + 1) : Math.max(0, curIdx - 1);
        if (nextIdx !== curIdx) switchView(order[nextIdx]);
      }, { passive: true });
    })();

    ['dashboard', 'keuntungan', 'ai', 'admin'].forEach(v => {
      if ($(`nav-${v}`)) $(`nav-${v}`).addEventListener('click', () => switchView(v));
      if ($(`top-nav-${v}`)) $(`top-nav-${v}`).addEventListener('click', () => switchView(v));
      if ($(`mb-nav-${v}`)) $(`mb-nav-${v}`).addEventListener('click', () => switchView(v));
    });

    // Header actions
    $('monthFilter').addEventListener('change', onMonthChange);
    $('btnSyncLocal').addEventListener('click', async () => {
      await pullFirebaseToLocal(true);
      await loadData(true);
    });
    $('btnPrintReport').addEventListener('click', () => {
      try {
        if ($('section-dashboard') && $('section-dashboard').style.display === 'none') {
          switchView('dashboard');
        }
        document.querySelectorAll('.fade-in-scroll').forEach(el => el.classList.add('is-visible'));
        if ($('printDate')) {
          $('printDate').textContent = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
        }
        global.print();
        if (global.self !== global.top) {
          showNotification('Info Cetak PDF', 'Preview iframe membatasi dialog cetak browser. Gunakan versi GitHub Pages/browser penuh untuk ekspor PDF.');
        }
      } catch (err) {
        showNotification('Gagal Cetak', err.message || 'Browser memblokir dialog cetak.');
      }
    });

    // KPI card details
    document.querySelectorAll('[data-card-detail]').forEach(el => {
      el.addEventListener('click', e => {
        if (el.classList.contains('m-pill')) e.stopPropagation();
        const type = el.getAttribute('data-card-detail');
        const title = el.getAttribute('data-card-title') || 'Rincian Data';
        showCardDetails(type, title);
      });
    });

    // Chart toggle
    $('btnToggleChart').addEventListener('click', () => {
      state.isChartVisible = !state.isChartVisible;
      $('chartBodyWrap').style.display = state.isChartVisible ? 'block' : 'none';
      $('btnToggleChart').textContent = state.isChartVisible ? 'Sembunyikan' : 'Tampilkan';
      if (state.isChartVisible) {
        Chart.renderTrendChart($('financeChart'), state.loans, state.months);
      }
    });

    // Filters & search
    ['ALL', 'Jatuh Tempo', 'Aman', 'Lunas'].forEach(status => {
      if ($(`pill-${status}`)) {
        $(`pill-${status}`).addEventListener('click', () => filterStatus(status));
      }
    });
    $('searchInput').addEventListener('input', applyFilters);

    // Event delegation for loan table, mobile list, urgent banner, and AI reminder list
    const handleLoanActionClick = e => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      const action = target.getAttribute('data-action');
      const id = target.getAttribute('data-id');
      if (!id) return;
      const item = findLoanById(id);

      if (action === 'detail') openBorrowerDetail(id);
      else if (action === 'receipt') openReceipt(id);
      else if (action === 'evidence') openEvidenceModal(id);
      else if (action === 'paid') markPaid(id);
      else if (action === 'edit') openEditModal(id);
      else if (action === 'delete') openDeleteModal(id);
      else if (action === 'wa' && item) {
        if (!requireAdminAccess('Kirim penagihan WhatsApp')) return;
        const msg = F.buildWAMessage(item, state.settings.brandTitle);
        global.open(F.buildWhatsAppUrl(msg), '_blank', 'noopener');
      } else if (action === 'copy-wa' && item) {
        if (!requireAdminAccess('Salin pesan penagihan')) return;
        const msg = F.buildWAMessage(item, state.settings.brandTitle);
        copyText(msg, 'Pesan Disalin', `Template penagihan ${item.nama} siap ditempel di WhatsApp.`);
      }
    };

    $('loanTableBody').addEventListener('click', handleLoanActionClick);
    $('mobileLoanList').addEventListener('click', handleLoanActionClick);
    $('urgentOverdueList').addEventListener('click', handleLoanActionClick);
    $('aiReminderList').addEventListener('click', handleLoanActionClick);

    // Borrower Detail quick action delegation
    $('borrowerDetailBody').addEventListener('click', e => {
      const btn = e.target.closest('[data-detail-action]');
      if (!btn) return;
      const act = btn.getAttribute('data-detail-action');
      const id = btn.getAttribute('data-id');
      closeModalById('borrowerDetailModal');
      if (act === 'receipt') openReceipt(id);
      else if (act === 'edit') openEditModal(id);
      else if (act === 'paid') markPaid(id);
    });

    // Evidence modal copy link delegation
    $('modalLinksContainer').addEventListener('click', e => {
      const btn = e.target.closest('[data-copy-url]');
      if (!btn) return;
      copyText(btn.getAttribute('data-copy-url'), 'Tautan Disalin', 'Link bukti transaksi disalin ke clipboard.');
    });

    // Modals close buttons & backdrop
    document.querySelectorAll('.backdrop').forEach(bd => {
      bd.addEventListener('click', e => {
        if (e.target === bd) closeModalById(bd.id);
      });
    });
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
      btn.addEventListener('click', () => closeModalById(btn.getAttribute('data-close-modal')));
    });

    // CRUD Forms
    $('btnOpenNewMonth').addEventListener('click', () => { if (requireAdminAccess('Tambah periode bulan')) openModalById('newMonthModal'); });
    $('btnSubmitNewMonth').addEventListener('click', submitNewMonth);
    $('btnAddNewEvidenceLink').addEventListener('click', () => createEvidenceInputRow('addEvidenceContainer', ''));
    $('btnAddEditLink').addEventListener('click', () => createEvidenceInputRow('editEvidenceContainer', ''));
    if ($('inputTgl')) {
      $('inputTgl').addEventListener('change', () => {
        const mLabel = F.formatMonthLabelFromDate($('inputTgl').value);
        if (mLabel && state.months.includes(mLabel)) {
          $('inputBulan').value = mLabel;
        }
      });
    }
    $('debtorForm').addEventListener('submit', submitDebtorForm);
    $('editDebtorForm').addEventListener('submit', submitEditForm);
    $('confirmDeleteBtn').addEventListener('click', confirmDeleteLoan);
    $('btnDownloadReceiptPNG').addEventListener('click', downloadReceiptPNG);

    // AI Tab
    $('geminiEngineBadge').addEventListener('click', () => { if (state.isAdminMode) switchView('admin'); else openAdminLoginModal(); });
    $('btnResetAIChat').addEventListener('click', resetAIChat);
    document.querySelectorAll('[data-ai-prompt]').forEach(chip => {
      chip.addEventListener('click', () => {
        if (!state.isAIProcessing) generateAIResponse(chip.getAttribute('data-ai-prompt'));
      });
    });
    $('aiPromptForm').addEventListener('submit', e => {
      e.preventDefault();
      if (state.isAIProcessing) return;
      const q = $('aiPromptInput').value.trim();
      if (!q) return;
      $('aiPromptInput').value = '';
      generateAIResponse(q);
    });

    // Admin Tab
    $('adminForm').addEventListener('submit', saveAdminConfig);
    $('btnUploadLogo').addEventListener('click', () => $('logoImageInput').click());
    if ($('logoImageInput')) {
      $('logoImageInput').addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const dataUrl = await readFileAsDataUrl(file);
          if (F.isSafeImageSrc(dataUrl) && $('adminLogoPreview')) {
            $('adminLogoPreview').innerHTML = `<img src="${dataUrl}" alt="Preview Logo">`;
          }
        } catch (err) {
          showNotification('Gagal', err.message);
          e.target.value = '';
        }
      });
    }
    $('btnResetLogo').addEventListener('click', () => clearAdminAsset('logoImage'));
    $('btnUploadSignature').addEventListener('click', () => $('adminSignatureInput').click());
    $('btnResetSignature').addEventListener('click', () => clearAdminAsset('adminSignature'));
    $('saveGeminiKeyBtn').addEventListener('click', saveGeminiKeyAction);
    $('testGeminiKeyBtn').addEventListener('click', testGeminiKeyAction);
    $('clearGeminiKeyBtn').addEventListener('click', clearGeminiKeyAction);
    $('geminiModelSelect').addEventListener('change', async () => {
      state.settings = await Storage.updateSettings({ geminiModel: $('geminiModelSelect').value });
      updateGeminiStatusUI();
    });
    $('btnChangePin').addEventListener('click', changePinAction);

    // Backup & Restore
    $('btnExportBackup').addEventListener('click', exportBackupAction);
    $('btnImportBackup').addEventListener('click', () => $('importBackupInput').click());
    $('importBackupInput').addEventListener('change', e => {
      if (e.target.files && e.target.files[0]) {
        importBackupAction(e.target.files[0]);
      }
    });
    $('btnSeedDemoData').addEventListener('click', restoreDemoDatabase);
    $('btnClearAllData').addEventListener('click', () => openModalById('confirmResetDbModal'));
    $('confirmResetDbBtn').addEventListener('click', confirmClearDatabase);
    if ($('btnRefreshAutoBackups')) {
      $('btnRefreshAutoBackups').addEventListener('click', renderAutoBackupList);
    }
    if ($('autoBackupList')) {
      $('autoBackupList').addEventListener('click', async e => {
        const localBtn = e.target.closest('[data-restore-local]');
        const cloudBtn = e.target.closest('[data-restore-cloud]');
        if (!localBtn && !cloudBtn) return;
        if (!requireAdminAccess('Pulihkan snapshot cadangan')) return;
        try {
          if (localBtn) {
            const snapId = localBtn.getAttribute('data-restore-local');
            const res = await Storage.restoreLocalAutoBackup(snapId);
            await loadData(false);
            await pushLocalToFirebase(true, 'Pulihkan Snapshot Lokal');
            showNotification('Snapshot Dipulihkan', `${res.loansCount} transaksi berhasil dipulihkan.`);
          } else if (cloudBtn) {
            const idx = Number(cloudBtn.getAttribute('data-restore-cloud'));
            const snap = cachedCloudBackups[idx];
            if (!snap) return;
            await Storage.applyCloudSnapshot(snap);
            await loadData(false);
            await pushLocalToFirebase(true, 'Pulihkan Snapshot Cloud');
            showNotification('Snapshot Cloud Dipulihkan', `${(snap.loans || []).length} transaksi berhasil dipulihkan.`);
          }
          renderAutoBackupList();
        } catch (err) {
          showNotification('Gagal Pulihkan', err.message);
        }
      });
    }

    // Scheduler & Reminders
    $('reminderIntervalSelect').addEventListener('change', saveReminderScheduleUI);
    $('notificationsToggle').addEventListener('change', saveReminderScheduleUI);
    $('btnCheckOverdueNow').addEventListener('click', () => Scheduler.runOverdueAlarmCheck(true));
    $('btnTestDeviceNotif').addEventListener('click', async () => {
      const perm = await Scheduler.requestNotificationPermission();
      renderAdminPanelDetails();
      if (perm.permission === 'granted') {
        await Scheduler.dispatchDeviceNotification('Tes Notifikasi — Usaha GEN Z', 'Notifikasi pengingat jatuh tempo berfungsi dengan baik.');
        showNotification('Notifikasi Terkirim', 'Cek bilah notifikasi perangkat Anda.');
      } else {
        showNotification('Notifikasi In-App Aktif', 'Pengingat akan tampil melalui banner & toast di aplikasi.');
      }
    });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in global.navigator)) return;
    if (global.location.protocol.indexOf('http') !== 0) return;

    global.navigator.serviceWorker.register('./sw.js')
      .then(reg => {
        if (reg && reg.active) {
          console.info('[GZApp] Service Worker aktif untuk mode offline.');
        }
      })
      .catch(err => {
        console.warn('[GZApp] Pendaftaran Service Worker dilewati:', err.message);
      });
  }

  /* -------------------- PWA AUTO-INSTALL & FIREBASE CLOUD SYNC -------------------- */
  let deferredInstallPrompt = null;

  function setupPWAInstallPrompt() {
    const banner = $('pwaInstallBanner');
    const btnInstall = $('btnInstallApp');
    const btnDismiss = $('btnDismissInstall');
    const sub = $('pwaInstallSub');
    if (!banner || !btnInstall) return;

    const isStandalone = (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches)
      || Boolean(global.navigator && global.navigator.standalone);
    if (isStandalone) return;

    global.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (safeSessionGet('gz_install_dismissed') !== '1') {
        banner.style.display = 'flex';
      }
    });

    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent || '') && !global.MSStream;
    if (isIOS && safeSessionGet('gz_install_dismissed') !== '1') {
      if (sub) sub.textContent = 'Di iPhone/iPad: tekan tombol Bagikan lalu pilih "Add to Home Screen".';
      btnInstall.style.display = 'none';
      banner.style.display = 'flex';
    }

    btnInstall.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try {
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          banner.style.display = 'none';
          showNotification('Terpasang', 'Usaha GEN Z sedang dipasang ke perangkat Anda.');
        }
      } catch (_) {}
      deferredInstallPrompt = null;
    });

    if (btnDismiss) {
      btnDismiss.addEventListener('click', () => {
        banner.style.display = 'none';
        safeSessionSet('gz_install_dismissed', '1');
      });
    }

    global.addEventListener('appinstalled', () => {
      banner.style.display = 'none';
      deferredInstallPrompt = null;
    });
  }

  function getEffectiveFirebaseConfig() {
    if (!Firebase) return null;
    if (typeof Firebase.getEffectiveConfig === 'function') {
      return Firebase.getEffectiveConfig(state.settings && state.settings.firebaseConfig);
    }
    return state.settings && state.settings.firebaseConfig;
  }

  function openAdminLoginModal() {
    const errEl = $('adminLoginModalErr');
    if (errEl) errEl.textContent = '';
    const cfgGroup = $('modalFirebaseConfigGroup');
    const cfgInput = $('modalFirebaseConfigInput');
    const effCfg = getEffectiveFirebaseConfig();
    if (cfgGroup) {
      cfgGroup.style.display = effCfg ? 'none' : 'flex';
    }
    if (cfgInput && state.settings && state.settings.firebaseConfig) {
      cfgInput.value = JSON.stringify(state.settings.firebaseConfig, null, 2);
    }
    openModalById('adminLoginModal');
  }

  function updateFirebaseStatusUI(user) {
    const badge = $('firebaseStatusBadge');
    const syncText = $('syncStatusText');
    const emailLabel = $('fbUserEmailLabel');
    const btnLogin = $('btnFirebaseLogin');
    const btnReset = $('btnFirebaseReset');
    const btnLogout = $('btnFirebaseLogout');
    const btnSyncNow = $('btnFirebaseSyncNow');
    const cfg = getEffectiveFirebaseConfig();

    if (!cfg) {
      if (badge) badge.textContent = 'Lokal Saja';
      if (syncText) syncText.textContent = `${state.loans.length} Transaksi • Lokal Aktif`;
      if (emailLabel) emailLabel.textContent = 'Isi apiKey / Firebase Config untuk mengaktifkan sync cloud';
      if (btnLogin) btnLogin.style.display = 'inline-flex';
      if (btnReset) btnReset.style.display = 'inline-flex';
      if (btnLogout) btnLogout.style.display = 'none';
      if (btnSyncNow) btnSyncNow.style.display = 'none';
      return;
    }

    const online = navigator.onLine;
    if (user) {
      if (badge) badge.textContent = online ? 'Admin Tersinkron' : 'Offline — Antre Sync';
      if (syncText) syncText.textContent = online ? `${state.loans.length} Transaksi • Cloud Admin` : `${state.loans.length} Transaksi • Mode Offline`;
      if (emailLabel) emailLabel.textContent = `Masuk sebagai Admin: ${user.email || 'Admin'}`;
      if (btnLogin) btnLogin.style.display = 'none';
      if (btnReset) btnReset.style.display = 'none';
      if (btnLogout) btnLogout.style.display = 'inline-flex';
      if (btnSyncNow) btnSyncNow.style.display = 'inline-flex';
    } else {
      if (badge) badge.textContent = online ? 'Siaran Publik Aktif' : 'Offline — Lokal';
      if (syncText) syncText.textContent = online ? `${state.loans.length} Transaksi • Live Sync` : `${state.loans.length} Transaksi • Mode Offline`;
      if (emailLabel) emailLabel.textContent = 'Mode Lihat Saja — data otomatis sinkron dari Cloud';
      if (btnLogin) btnLogin.style.display = 'inline-flex';
      if (btnReset) btnReset.style.display = 'inline-flex';
      if (btnLogout) btnLogout.style.display = 'none';
      if (btnSyncNow) btnSyncNow.style.display = 'none';
    }
  }

  async function pushLocalToFirebase(silent, backupReason) {
    const cfg = getEffectiveFirebaseConfig();
    if (!Firebase || !cfg) return;
    if (!navigator.onLine || !Firebase.getCurrentUser()) {
      updateFirebaseStatusUI(Firebase.getCurrentUser());
      return;
    }
    try {
      const res = await Firebase.syncUp(state, {
        createBackup: Boolean(backupReason),
        reason: backupReason || ''
      });
      if (res.synced) {
        updateFirebaseStatusUI(Firebase.getCurrentUser());
        if (res.backedUp) renderAutoBackupList();
        if (!silent) showNotification('Cloud Tersinkron', `${res.count} transaksi tersimpan ke Firestore.`);
      }
    } catch (err) {
      if (!silent) showNotification('Gagal Sync Cloud', err.message);
    }
  }

  async function applyRemotePublicSnapshot(remote, silent) {
    if (!remote || !remote.synced) return false;
    if (remote.updatedAt && remote.updatedAt === state.lastCloudUpdatedAt) return false;
    if ((remote.loans && remote.loans.length > 0) || (remote.months && remote.months.length > 0)) {
      state.lastCloudUpdatedAt = remote.updatedAt || String(Date.now());
      await Storage.applyCloudSnapshot(remote);
      await loadData(false);
      if (!silent) showNotification('Data Diperbarui', 'Snapshot terbaru dari Firestore dimuat.');
      return true;
    }
    return false;
  }

  async function pullFirebaseToLocal(silent) {
    const cfg = getEffectiveFirebaseConfig();
    if (!Firebase || !cfg || !navigator.onLine) return;
    try {
      const remote = await Firebase.syncDownPublic();
      const applied = await applyRemotePublicSnapshot(remote, silent);
      if (!applied && Firebase.getCurrentUser() && state.loans.length > 0) {
        await pushLocalToFirebase(true, 'Inisialisasi Cloud');
      }
      updateFirebaseStatusUI(Firebase.getCurrentUser());
    } catch (err) {
      if (!silent) showNotification('Gagal Muat Cloud', err.message);
    }
  }

  async function initFirebaseIntegration() {
    if (!Firebase) return;
    const cfgBox = $('firebaseConfigInput');
    if (cfgBox && state.settings.firebaseConfig) {
      cfgBox.value = JSON.stringify(state.settings.firebaseConfig, null, 2);
    }
    const effCfg = getEffectiveFirebaseConfig();
    updateFirebaseStatusUI(null);
    if (!effCfg) return;

    try {
      const initRes = await Firebase.init(effCfg);
      if (initRes.ready) {
        const curUser = Firebase.getCurrentUser();
        state.isAdminMode = Boolean(curUser);
        applyRoleAccessUI();
        updateFirebaseStatusUI(curUser);

        Firebase.onAuthChanged(async (user) => {
          state.isAdminMode = Boolean(user);
          applyRoleAccessUI();
          updateFirebaseStatusUI(user);
          if (user) {
            await pullFirebaseToLocal(true);
            renderAutoBackupList();
          }
        });

        await pullFirebaseToLocal(true);
        if (typeof Firebase.subscribePublicUpdates === 'function') {
          Firebase.subscribePublicUpdates(async (snap) => {
            await applyRemotePublicSnapshot(snap, true);
          });
        }
      }
    } catch (err) {
      console.warn('[GZApp] Init Firebase ditunda:', err.message);
    }
  }

  function bindFirebaseControls() {
    if (!Firebase) return;

    if ($('btnAdminLoginModal')) {
      $('btnAdminLoginModal').addEventListener('click', async () => {
        if (state.isAdminMode) {
          await Firebase.signOut();
          state.isAdminMode = false;
          applyRoleAccessUI();
          updateFirebaseStatusUI(null);
          showNotification('Keluar Admin', 'Anda kembali ke Mode Lihat Saja.');
        } else {
          openAdminLoginModal();
        }
      });
    }

    if ($('adminLoginModalForm')) {
      $('adminLoginModalForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = $('adminLoginModalErr');
        if (errEl) errEl.textContent = '';

        const cfgInput = $('modalFirebaseConfigInput');
        if (cfgInput && cfgInput.value.trim()) {
          const parsed = Firebase.normalizeConfig(cfgInput.value.trim());
          if (!parsed) {
            if (errEl) errEl.textContent = 'Format Firebase Config JSON tidak valid.';
            return;
          }
          state.settings = await Storage.updateSettings({ firebaseConfig: parsed });
        }

        const effCfg = getEffectiveFirebaseConfig();
        if (!effCfg) {
          if (errEl) errEl.textContent = 'Firebase Config (apiKey & projectId) belum diisi.';
          return;
        }

        const btn = $('btnModalAdminSubmit');
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Memproses...';
        }
        try {
          await Firebase.init(effCfg);
          const user = await Firebase.signIn($('modalAdminEmail').value, $('modalAdminPassword').value);
          $('modalAdminPassword').value = '';
          state.isAdminMode = true;
          applyRoleAccessUI();
          closeModalById('adminLoginModal');
          updateFirebaseStatusUI(user);
          await pullFirebaseToLocal(true);
          renderAutoBackupList();
          showNotification('Admin Aktif', `Masuk sebagai ${user.email}. Semua fitur pengeditan aktif.`);
        } catch (err) {
          if (errEl) errEl.textContent = err.message || 'Login Admin gagal.';
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = 'Masuk Admin';
          }
        }
      });
    }

    if ($('btnModalResetPassword')) {
      $('btnModalResetPassword').addEventListener('click', async () => {
        const errEl = $('adminLoginModalErr');
        if (errEl) errEl.textContent = '';
        try {
          const effCfg = getEffectiveFirebaseConfig();
          if (!effCfg) {
            if (errEl) errEl.textContent = 'Isi Firebase Config terlebih dahulu.';
            return;
          }
          await Firebase.init(effCfg);
          await Firebase.sendPasswordReset($('modalAdminEmail').value);
          showNotification('Email Terkirim', 'Link reset password telah dikirim ke email Admin.');
        } catch (err) {
          if (errEl) errEl.textContent = err.message;
        }
      });
    }

    if ($('btnSaveFirebaseConfig')) {
      $('btnSaveFirebaseConfig').addEventListener('click', async () => {
        if (!requireAdminAccess('Simpan Firebase Config')) return;
        const raw = $('firebaseConfigInput').value.trim();
        const cfg = raw ? Firebase.normalizeConfig(raw) : null;
        if (raw && !cfg) {
          showNotification('Format Salah', 'Pastikan Firebase Config berupa JSON valid dengan apiKey dan projectId.');
          return;
        }
        state.settings = await Storage.updateSettings({ firebaseConfig: cfg });
        await initFirebaseIntegration();
        showNotification('Tersimpan', cfg ? 'Konfigurasi Firebase disimpan.' : 'Konfigurasi Firebase dihapus (Mode Lokal).');
      });
    }
    if ($('btnFirebaseLogin')) {
      $('btnFirebaseLogin').addEventListener('click', async () => {
        try {
          const effCfg = getEffectiveFirebaseConfig();
          if (!effCfg) {
            showNotification('Perhatian', 'Simpan Firebase Config terlebih dahulu.');
            return;
          }
          await Firebase.init(effCfg);
          const user = await Firebase.signIn($('fbEmailInput').value, $('fbPasswordInput').value);
          $('fbPasswordInput').value = '';
          state.isAdminMode = true;
          applyRoleAccessUI();
          updateFirebaseStatusUI(user);
          await pullFirebaseToLocal(false);
          renderAutoBackupList();
          showNotification('Login Berhasil', `Terhubung ke Firestore sebagai ${user.email}.`);
        } catch (err) {
          showNotification('Login Gagal', err.message);
        }
      });
    }
    if ($('btnFirebaseReset')) {
      $('btnFirebaseReset').addEventListener('click', async () => {
        try {
          const effCfg = getEffectiveFirebaseConfig();
          if (!effCfg) {
            showNotification('Perhatian', 'Simpan Firebase Config terlebih dahulu.');
            return;
          }
          await Firebase.init(effCfg);
          await Firebase.sendPasswordReset($('fbEmailInput').value);
          showNotification('Email Terkirim', 'Link reset password telah dikirim ke email Admin (memiliki batas kedaluwarsa).');
        } catch (err) {
          showNotification('Gagal Reset', err.message);
        }
      });
    }
    if ($('btnFirebaseLogout')) {
      $('btnFirebaseLogout').addEventListener('click', async () => {
        await Firebase.signOut();
        state.isAdminMode = false;
        applyRoleAccessUI();
        updateFirebaseStatusUI(null);
        showNotification('Keluar', 'Sesi Firebase Admin ditutup. Anda kembali ke Mode Lihat Saja.');
      });
    }
    if ($('btnFirebaseSyncNow')) {
      $('btnFirebaseSyncNow').addEventListener('click', () => pushLocalToFirebase(false, 'Sinkron Manual Admin'));
    }
    global.addEventListener('online', () => {
      if (Firebase && Firebase.getCurrentUser()) {
        pushLocalToFirebase(true);
      } else {
        pullFirebaseToLocal(true);
      }
    });
    global.addEventListener('offline', () => {
      updateFirebaseStatusUI(Firebase ? Firebase.getCurrentUser() : null);
    });
  }

  async function bootstrap() {
    $('currentYearFooter').textContent = new Date().getFullYear();
    applyRoleAccessUI();
    bindEvents();

    if (safeSessionGet('gz_authenticated') === 'true') {
      $('pinModal').classList.add('hidden');
      $('mainAppWrapper').classList.remove('locked');
    }

    try {
      await Storage.init();
      await loadData(false);
    } catch (err) {
      console.error('[GZApp] Bootstrap storage warning:', err);
    }

    Scheduler.start({
      getLastDailyDate: () => state.settings.lastDailyCheckDate,
      areNotificationsEnabled: () => Boolean(state.settings.notificationsEnabled),
      getOverdueSummary: () => {
        const m = F.computeLoanMetrics(state.loans);
        return { count: m.countTempo, nominal: m.overdueNominal };
      },
      onToast: showNotification,
      onDailyRollover: async (todayIso, isNewDay) => {
        state.settings = await Storage.updateSettings({ lastDailyCheckDate: todayIso });
        if (isNewDay) {
          state.logs = await Storage.addSecurityLog('DAILY_RESET', `Cek status jatuh tempo harian otomatis (${todayIso}).`);
          await loadData(false);
          const m = F.computeLoanMetrics(state.loans);
          if (m.countTempo > 0) {
            showNotification('Cek Harian Otomatis', `${m.countTempo} debitur berstatus Jatuh Tempo hari ini.`);
          }
        } else {
          renderAdminPanelDetails();
        }
      }
    }, state.settings.reminderIntervalMinutes);

    setupPWAInstallPrompt();
    bindFirebaseControls();
    initFirebaseIntegration();
    registerServiceWorker();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);

  global.GZApp = Object.freeze({
    showNotification,
    switchView,
    loadData,
    lockAppScreen
  });
})(window);

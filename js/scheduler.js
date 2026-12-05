/**
 * Usaha GEN Z — Client-side Reminder & Daily Rollover Scheduler
 * Replaces Google Apps Script time-driven triggers and server notifications.
 */
(function (global) {
  'use strict';

  const LAST_REMINDER_TS_KEY = 'gz_last_reminder_ts';
  let dailyTimerId = null;
  let reminderTimerId = null;
  let currentCallbacks = null;
  let currentIntervalMinutes = 0;

  function supportsWebNotification() {
    return typeof global.Notification !== 'undefined';
  }

  function getNotificationPermission() {
    if (!supportsWebNotification()) return 'unsupported';
    return global.Notification.permission || 'default';
  }

  async function requestNotificationPermission() {
    if (!supportsWebNotification()) {
      return { supported: false, permission: 'unsupported' };
    }
    try {
      const permission = await global.Notification.requestPermission();
      return { supported: true, permission };
    } catch (err) {
      console.warn('[GZScheduler] Gagal meminta izin notifikasi:', err.message);
      return { supported: true, permission: getNotificationPermission(), error: err.message };
    }
  }

  async function dispatchDeviceNotification(title, body) {
    if (!supportsWebNotification() || global.Notification.permission !== 'granted') {
      return false;
    }
    const options = {
      body: String(body || ''),
      icon: './assets/icon-192.png',
      badge: './assets/icon-192.png',
      tag: 'usaha-gen-z-reminder'
    };
    try {
      if (global.navigator && global.navigator.serviceWorker && global.navigator.serviceWorker.ready) {
        const reg = await global.navigator.serviceWorker.ready;
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, options);
          return true;
        }
      }
      new global.Notification(title, options);
      return true;
    } catch (err) {
      console.warn('[GZScheduler] Fallback toast karena notifikasi perangkat dibatasi:', err.message);
      return false;
    }
  }

  function getLastReminderTimestamp() {
    try {
      return Number(global.localStorage.getItem(LAST_REMINDER_TS_KEY)) || 0;
    } catch (err) {
      console.warn('[GZScheduler] Tidak bisa membaca timestamp pengingat:', err.message);
      return 0;
    }
  }

  function setLastReminderTimestamp(ts) {
    try {
      global.localStorage.setItem(LAST_REMINDER_TS_KEY, String(ts));
    } catch (err) {
      console.warn('[GZScheduler] Tidak bisa menyimpan timestamp pengingat:', err.message);
    }
  }

  async function checkDailyRollover(forceNotify) {
    if (!currentCallbacks || typeof currentCallbacks.onDailyRollover !== 'function') return;
    const F = global.GZFinance;
    const todayIso = F ? F.toIsoDate(new Date()) : new Date().toISOString().slice(0, 10);
    const lastDate = currentCallbacks.getLastDailyDate ? currentCallbacks.getLastDailyDate() : '';

    if (lastDate !== todayIso || forceNotify) {
      await currentCallbacks.onDailyRollover(todayIso, lastDate !== todayIso);
    }
  }

  async function runOverdueAlarmCheck(isManual) {
    if (!currentCallbacks || typeof currentCallbacks.getOverdueSummary !== 'function') return;
    const summary = currentCallbacks.getOverdueSummary();
    if (!summary) return;

    if (summary.count > 0) {
      const F = global.GZFinance;
      const totalFormatted = F ? F.formatRupiah(summary.nominal) : String(summary.nominal);
      const msg = `${summary.count} debitur jatuh tempo (Total Rp ${totalFormatted}).`;
      if (typeof currentCallbacks.onToast === 'function') {
        currentCallbacks.onToast('Pengingat Jatuh Tempo', msg);
      }
      if (currentCallbacks.areNotificationsEnabled && currentCallbacks.areNotificationsEnabled()) {
        await dispatchDeviceNotification('Pengingat Tagihan — Usaha GEN Z', msg);
      }
      setLastReminderTimestamp(Date.now());
    } else if (isManual && typeof currentCallbacks.onToast === 'function') {
      currentCallbacks.onToast('Jadwal Aman', 'Tidak ada pinjaman yang jatuh tempo saat ini.');
    }
  }

  function configureReminderInterval(minutes) {
    if (reminderTimerId) {
      global.clearInterval(reminderTimerId);
      reminderTimerId = null;
    }
    const mins = Math.max(0, Number(minutes) || 0);
    currentIntervalMinutes = mins;
    if (mins <= 0) return;

    const intervalMs = mins * 60 * 1000;
    const lastTs = getLastReminderTimestamp();
    if (lastTs > 0 && Date.now() - lastTs >= intervalMs) {
      runOverdueAlarmCheck(false);
    }

    reminderTimerId = global.setInterval(() => {
      runOverdueAlarmCheck(false);
    }, intervalMs);
  }

  function start(callbacks, initialIntervalMinutes) {
    currentCallbacks = callbacks;
    if (dailyTimerId) global.clearInterval(dailyTimerId);

    // Check daily rollover every 60 seconds + when app returns from background on Android
    dailyTimerId = global.setInterval(() => {
      checkDailyRollover(false);
    }, 60000);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkDailyRollover(false);
      }
    });

    configureReminderInterval(initialIntervalMinutes);
    checkDailyRollover(false);
  }

  function stop() {
    if (dailyTimerId) {
      global.clearInterval(dailyTimerId);
      dailyTimerId = null;
    }
    if (reminderTimerId) {
      global.clearInterval(reminderTimerId);
      reminderTimerId = null;
    }
  }

  global.GZScheduler = Object.freeze({
    supportsWebNotification,
    getNotificationPermission,
    requestNotificationPermission,
    dispatchDeviceNotification,
    configureReminderInterval,
    checkDailyRollover,
    runOverdueAlarmCheck,
    getCurrentInterval: () => currentIntervalMinutes,
    start,
    stop
  });
})(window);

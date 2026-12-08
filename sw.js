const CACHE_VERSION = 'usaha-gen-z-v2.0.0';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/finance.js',
  './js/storage.js',
  './js/scheduler.js',
  './js/chart.js',
  './js/receipt.js',
  './js/gemini.js',
  './js/firebase.js',
  './js/app.js',
  './assets/icon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(cache => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
      .catch(err => {
        console.warn('[SW] Gagal menyimpan sebagian aset cache saat install:', err.message);
      })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_VERSION).map(oldKey => caches.delete(oldKey))
      ))
      .then(() => self.clients.claim())
      .catch(err => {
        console.warn('[SW] Gagal membersihkan cache lama:', err.message);
      })
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(req).then(cached => {
      const networkFetch = fetch(req)
        .then(res => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_VERSION)
              .then(cache => cache.put(req, copy))
              .catch(err => console.warn('[SW] Gagal update cache:', err.message));
          }
          return res;
        })
        .catch(err => {
          if (cached) return cached;
          console.warn('[SW] Permintaan gagal saat offline:', req.url, err.message);
          return caches.match('./index.html');
        });

      return cached || networkFetch;
    })
  );
});

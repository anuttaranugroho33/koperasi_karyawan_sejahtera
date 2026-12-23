const CACHE_NAME = 'kks-koperasi-v6';
const urlsToCache = [
  './',
  './index.html',
  './login.html',
  './kasir.html',
  './produk.html',
  './member.html',
  './pinjaman.html',
  './payroll.html',
  './laporan.html',
  './pengaturan.html',
  './cek-saldo.html',
  './neraca.html',
  './css/style.css',
  './js/app.js',
  './js/index.js',
  './js/kasir.js',
  './js/pinjaman.js',
  './js/payroll.js',
  './js/laporan.js',
  './js/print-helper.js',
  './assets/logo.png'
];

self.addEventListener('install', event => {
  self.skipWaiting(); // Paksa service worker baru untuk aktif segera
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        return cache.addAll(urlsToCache);
      })
  );
});

self.addEventListener('fetch', event => {
  // Hanya memproses request GET lokal, hindari API & request eksternal
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.location.origin)) {
    return;
  }

  const reqUrl = new URL(event.request.url);
  if (reqUrl.pathname.includes('/api/')) {
    return;
  }

  // Network-First: selalu ambil versi terbaru dari server saat online, fallback ke cache jika offline
  event.respondWith(
    fetch(event.request)
      .then(networkRes => {
        if (networkRes && networkRes.ok && networkRes.type === 'basic') {
          const resClone = networkRes.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(event.request, resClone);
          });
        }
        return networkRes;
      })
      .catch(() => {
        return caches.match(event.request).then(cachedRes => {
          if (cachedRes) return cachedRes;
          if (event.request.destination === 'document') {
            return caches.match('./index.html');
          }
        });
      })
  );
});

self.addEventListener('activate', event => {
  const cacheWhitelist = [CACHE_NAME];
  event.waitUntil(
    Promise.all([
      self.clients.claim(), // Ambil kendali tab segera setelah aktif
      caches.keys().then(cacheNames => {
        return Promise.all(
          cacheNames.map(cacheName => {
            if (cacheWhitelist.indexOf(cacheName) === -1) {
              return caches.delete(cacheName);
            }
          })
        );
      })
    ])
  );
});

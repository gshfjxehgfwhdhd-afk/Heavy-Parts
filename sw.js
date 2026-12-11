const CACHE_NAME = 'truckparts-pro-v23';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/assets/icon.svg',
  '/css/style.css',
  '/css/responsive.css',
  '/js/db.js',
  '/js/ui.js',
  '/js/auth.js',
  '/js/products.js',
  '/js/customer-products.js',
  '/js/customers.js',
  '/js/dashboard.js',
  '/js/sales.js',
  '/js/warehouses.js',
  '/js/suppliers.js',
  '/js/reports.js',
  '/js/treasuries.js',
  '/js/budget.js',
  '/js/archive.js',
  '/js/backup.js',
  '/js/app.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) {
    // للخطوط الخارجية: حاول الشبكة ثم الكاش عند انقطاع الإنترنت
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // للملفات المحلية: Network-First مع الرجوع التلقائي للكاش عند عدم وجود إنترنت
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('/index.html')))
  );
});

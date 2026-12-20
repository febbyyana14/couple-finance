/**
 * Couple Finance v1.1.0 — Service Worker (gas-scale-turbo2 §4.7)
 *
 * Aturan ketat:
 * 1. Hanya meng-cache aset statis lokal (HTML, CSS, JS, Manifest) dengan pola Stale-While-Revalidate.
 * 2. Navigasi halaman menggunakan Network-First dengan fallback ke cache offline.
 * 3. TIDAK PERNAH menginterupsi atau meng-cache permintaan ke script.google.com atau googleusercontent.com.
 */
var CACHE_NAME = 'couple-finance-v2.0.1';

var STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './css/style.css?v=2.0.1',
  './js/config.js',
  './js/config.js?v=2.0.0',
  './js/ikon.js',
  './js/ikon.js?v=2.0.0',
  './js/logika.js',
  './js/logika.js?v=2.0.0',
  './js/api.js',
  './js/api.js?v=2.0.0',
  './js/charts.js',
  './js/charts.js?v=2.0.0',
  './js/router.js',
  './js/router.js?v=2.0.0',
  './js/app.js',
  './js/app.js?v=2.0.1'
];

function isBlockedApiHost(urlObj) {
  var host = (urlObj && urlObj.hostname ? urlObj.hostname : '').toLowerCase();
  return (
    host.indexOf('script.google.com') !== -1 ||
    host.indexOf('googleusercontent.com') !== -1
  );
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(
        STATIC_ASSETS.map(function (assetUrl) {
          return cache.add(assetUrl).catch(function () {
            return null;
          });
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return null;
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (!req || req.method !== 'GET') return;

  var url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // JANGAN PERNAH menyentuh endpoint Google Apps Script / Google User Content
  if (isBlockedApiHost(url)) return;

  // Hanya layani aset dari origin aplikasi sendiri
  if (url.origin !== self.location.origin) return;

  // Navigasi dokumen: Network-First, fallback ke index.html / root di cache saat offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(function (networkRes) {
          if (networkRes && networkRes.ok) {
            var copy = networkRes.clone();
            caches.open(CACHE_NAME).then(function (cache) {
              cache.put(req, copy);
            });
          }
          return networkRes;
        })
        .catch(function () {
          return caches.match(req).then(function (hit) {
            return hit || caches.match('./index.html') || caches.match('./');
          });
        })
    );
    return;
  }

  // Aset statis lokal: Stale-While-Revalidate
  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(req).then(function (cachedRes) {
        var fetchPromise = fetch(req)
          .then(function (networkRes) {
            if (networkRes && networkRes.status === 200 && networkRes.type === 'basic') {
              cache.put(req, networkRes.clone());
            }
            return networkRes;
          })
          .catch(function () {
            return cachedRes;
          });

        return cachedRes || fetchPromise;
      });
    })
  );
});

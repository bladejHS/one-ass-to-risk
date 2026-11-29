// Network first (always fresh when online), cache fallback (works offline).
const CACHE = 'oatr-v3';
const SHELL = ['./', 'index.html', 'css/app.css?v=2', 'js/app.js?v=2', 'js/store.js', 'js/dates.js', 'js/parse.js', 'js/ics.js', 'js/icons.js', 'js/ocr.js', 'js/hours.js', 'js/grid.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/favicon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
    if (res.ok && (new URL(req.url).origin === location.origin || req.url.includes('fonts.g'))) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: false }).then(r => r || caches.match(req, { ignoreSearch: true })).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});

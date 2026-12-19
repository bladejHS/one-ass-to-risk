// Network first (fresh when online), cache fallback (works offline).
const CACHE = 'workshift-v66';
const SHELL = ['./', 'index.html', 'css/app.css?v=31', 'css/hub.css?v=2', 'js/app.js?v=27', 'js/chase.js', 'js/scenes.js', 'js/core.js', 'js/store.js', 'js/dates.js', 'js/parse.js', 'js/ics.js', 'js/icons.js', 'js/ocr.js', 'js/hours.js', 'js/grid.js', 'js/model.js', 'js/kinds.js', 'js/salary.js', 'js/charts.js', 'js/views/shared.js', 'js/views/main.js', 'js/views/more.js', 'js/views/import.js', 'js/views/salary.js', 'js/views/merits.js', 'js/views/cameo.js', 'js/views/online.js', 'js/views/patrol.js', 'js/views/swap.js', 'js/views/chat.js', 'js/views/stories.js', 'js/views/whatsnew.js', 'js/views/hub.js', 'js/people.js', 'js/validate.js', 'js/cloud.js', 'js/cloud-config.js', 'js/payslip.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/favicon.svg', 'img/chat-bg.jpg', 'img/hub-hero.jpg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
    if (res.ok && (new URL(req.url).origin === location.origin || req.url.includes('fonts.g'))) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then(r => r || caches.match(req, { ignoreSearch: true })).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});

// alarm with the phone locked (web push from the "push" edge function)
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch { d = { title: 'WorkShift', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'ALARMĂ', { body: d.body || '', tag: d.id || 'alarm', renotify: true, requireInteraction: d.type === 'alarm', vibrate: [500, 200, 500, 200, 500], icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: d }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const d = e.notification.data || {};
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { c.postMessage({ type: d.type || 'alarm', id: d.id }); return c.focus(); }
    return self.clients.openWindow(d.type === 'chat' ? './#/chat' : d.type === 'swap' ? './#/schimb' : d.type === 'offer' ? './#/cal' : `./#/patrula?alarm=${d.id || ''}`);
  }));
});

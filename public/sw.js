// Network first, so updates always arrive; the saved copy only serves solo play when offline.
const CACHE = 'skystones';
const FILES = ['./', 'style.css', 'data.json', 'fonts/skystone.ttf', 'icon.svg', 'icon.png', 'manifest.webmanifest',
  ...['app', 'engine', 'ai', 'art', 'audio', 'net', 'link-server', 'link-peer', 'qr'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});

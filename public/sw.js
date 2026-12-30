// Network first, so updates always arrive; the saved copy only serves solo play when offline.
const CACHE = 'skystones-4';
const FILES = ['./', 'style.css', 'data.json', 'nebula.png', 'fonts/skystone.ttf', 'fonts/Sniglet-Regular.ttf', 'fonts/Sniglet-ExtraBold.ttf', 'icon.svg', 'icon.png', 'manifest.webmanifest',
  ...['app', 'engine', 'ai', 'art', 'audio', 'net', 'link-server', 'link-peer', 'qr', 'ranked'].map(f => `js/${f}.js`),

  'skystones/skystone-lance-1001.png', 'skystones/skystone-lance-2002.png', 'skystones/skystone-lance-3003.png',
  'skystones/skystone-lance-3113.png', 'skystones/skystone-mohawk-1100.png', 'skystones/skystone-mohawk-2200.png',
  'skystones/skystone-mohawk-3300.png', 'skystones/skystone-mohawk-3311.png', 'skystones/skystone-mace-0011.png',
  'skystones/skystone-mace-0022.png', 'skystones/skystone-mace-0033.png', 'skystones/skystone-mace-1133.png',
  'skystones/skystone-archer-1010.png', 'skystones/skystone-archer-2020.png', 'skystones/skystone-archer-3030.png',
  'skystones/skystone-blaster-0101.png', 'skystones/skystone-blaster-0202.png',
  'skystones/skystone-blaster-0303.png', 'skystones/skystone-bot-1010.png', 'skystones/skystone-bot-1111.png',
  'skystones/skystone-bot-2121.png', 'skystones/skystone-bot-2222.png', 'skystones/skystone-bot-3232.png',
  'skystones/skystone-bot-3333.png', 'skystones/skystone-jouster-2101.png', 'skystones/skystone-jouster-3101.png',
  'skystones/skystone-jouster-3202.png', 'skystones/skystone-jouster-3212.png',
  'skystones/skystone-jouster-3222.png', 'skystones/skystone-shield-0121.png', 'skystones/skystone-shield-0131.png',
  'skystones/skystone-shield-0232.png', 'skystones/skystone-shield-1232.png', 'skystones/skystone-shield-2232.png',
  'skystones/skystone-riveter-1012.png', 'skystones/skystone-riveter-1013.png',
  'skystones/skystone-riveter-2023.png', 'skystones/skystone-riveter-2123.png',
  'skystones/skystone-riveter-2223.png', 'skystones/skystone-jawbreaker-1210.png',
  'skystones/skystone-jawbreaker-1310.png', 'skystones/skystone-jawbreaker-2320.png',
  'skystones/skystone-jawbreaker-2321.png', 'skystones/skystone-jawbreaker-2322.png',
  'skystones/skystone-enfuego-1000-f.png', 'skystones/skystone-enfuego-2000-f.png',
  'skystones/skystone-enfuego-3101-f.png', 'skystones/skystone-frigid-0010-w.png',
  'skystones/skystone-frigid-0020-w.png', 'skystones/skystone-frigid-0121-w.png',
  'skystones/skystone-spiderling-0100.png', 'skystones/skystone-spiderling-0200.png',
  'skystones/skystone-spiderling-0300-a.png', 'skystones/skystone-chompy-0001.png',
  'skystones/skystone-chompy-0001-e.png', 'skystones/skystone-chompy-1011-e.png',
  'skystones/skystone-axecutioner-3333.png', 'skystones/skystone-duelist-4000.png',
  'skystones/skystone-boom-0400.png', 'skystones/skystone-duke-0040.png', 'skystones/skystone-sniper-0004.png',
  'skystones/skystone-conquertron-4444.png', 'skystones/skystone-bomber-2310-a.png',
  'skystones/skystone-bowler-2202-e.png', 'skystones/skystone-fiend-2121-f.png',
  'skystones/skystone-armored-1131-w.png', 'skystones/skystone-punk-2103-m.png',
  'skystones/skystone-grenade-0321-t.png', 'skystones/skystone-runner-2121-l.png',
  'skystones/skystone-wanderer-1212-u.png', 'skystones/skystone-dragonet-1322-a.png',
  'skystones/skystone-golem-2222-e.png', 'skystones/skystone-brewer-3122-f.png',
  'skystones/skystone-mutticus-1331-w.png', 'skystones/skystone-crackler-2321-m.png',
  'skystones/skystone-juggernaut-0133-t.png', 'skystones/skystone-goliath-4101-l.png',
  'skystones/skystone-gargantula-0141-u.png', 'skystones/skystone-trogmander-1222-m.png',
  'skystones/skystone-ultron-2222-t.png'];

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});

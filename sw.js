// オフラインでも開けるように、アプリのファイルを端末に置いておく。
// VERSION は python test/run.py が中身から自動で付ける（変わると、次に開いたとき新しい版に入れかわる）。
const VERSION = '2418667cbe';
const PREFIX = 'chip-kanri-', CACHE = PREFIX + VERSION;
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'core/num.js', 'core/people.js', 'core/normal.js', 'core/poker.js', 'core/store.js',
  'ui/dom.js', 'ui/effects.js', 'ui/sheets.js', 'ui/drag.js', 'ui/help.js', 'ui/normal-ui.js', 'ui/poker-ui.js', 'ui/app.js',
  'assets/num-gothic.woff2', 'assets/num-mincho.woff2',
  'assets/icon-180.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/icon-maskable.png',
];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));

self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
});

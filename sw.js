// オフラインでも遊べるようにするサービスワーカー。
// ページ類はネットワーク優先（ブラウザの保存分を使わずに取る）で、つながらないときだけ保存分を返す。
importScripts('js/portraits.js');
const CACHE = 'mofumofarm-v3.18';
const FILES = [
  'js/portraits.js',
  './',
  'index.html',
  'css/style.css',
  'js/version-history.js',
  'js/save-store.js',
  'js/data.js',
  'js/icons.js',
  'js/game.js',
  'js/sync.js',
  'lib/qrcode.js',
  'js/ui.js',
  'version.json',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
  ...self.PORTRAITS.map((n) => `img/people/${n}.webp`)
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' }))))
    .then(() => self.skipWaiting()));
});

// 古い保存は、このゲームの名前で始まるものだけを消す（同じドメインのほかのアプリの保存は消さない）
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mofumofarm-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const fresh = req.mode === 'navigate'
    ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })
    : new Request(req, { cache: 'no-cache' });
  e.respondWith(
    fetch(fresh)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then((hit) => hit || (req.mode === 'navigate' ? caches.match('./') : undefined))
        .then((hit) => hit || Response.error()))
  );
});

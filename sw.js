// Makes the app open offline. Files are served from the cache at once and refreshed in the background,
// so a new version shows up the next time the app is opened. Photos and progress are not kept here.
const CACHE = 'jigsaw-v3';
const FILES = [
  './',
  'style.css',
  'js/store.js',
  'js/cut.js',
  'js/table.js',
  'js/front.js',
  'js/app.js',
  'manifest.webmanifest',
  'fonts/gabarito-latin.woff2',
  'fonts/gabarito-latin-ext.woff2',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  // other sites on the same github.io address share this storage, so only remove this app's old caches
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('jigsaw-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // the app keeps its own copy of these, and should notice new ones straight away
  if (url.href.startsWith(self.registration.scope + 'puzzles/')) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const key = e.request.mode === 'navigate' ? './' : e.request;
      const old = await cache.match(key, { ignoreSearch: true });
      const fresh = fetch(e.request.mode === 'navigate' ? './' : e.request, { cache: 'no-cache' }).then((r) => {
        if (r.ok) cache.put(key, r.clone());
        return r;
      });
      if (!old) return fresh;
      e.waitUntil(fresh.catch(() => {}));
      return old;
    })(),
  );
});

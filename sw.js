const CACHE = 'ladi-33d7e95e99ad',
  ASSETS = ["app.css","app.js","app.webmanifest","cyrillic.woff2","icon-192.png","icon-512.png","index.html","latin-ext.woff2","latin.woff2","licenses.txt","maskable.png","pick.svg","portable.html"];
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(ASSETS.map((k) => new Request('./' + k, { cache: 'reload' })));
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith('ladi-') && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (event) => {
  const req = event.request,
    u = new URL(req.url);
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  const file = u.pathname.slice(new URL(self.registration.scope).pathname.length) || 'index.html';
  if (ASSETS.includes(file))
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        return (await cache.match('./' + file)) || fetch(req);
      })(),
    );
});

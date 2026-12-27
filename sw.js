const CACHE = 'ladi-__VERSION__',
  ASSETS = __ASSETS__;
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

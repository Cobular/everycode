/* global CACHE, PRECACHE */
// scripts/build-service-worker.mjs supplies this export's cache name and file list.
//
// - Hashed bundles under /_expo/static/ never change, so they are served cache-first.
// - Everything else (the HTML shell, icons, the manifest) is network-first, falling back to
//   the cache, so a new deploy is picked up on the next online launch.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('everycode-') && key !== CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (url.pathname.startsWith('/_expo/static/')) {
        const cached = await cache.match(request);
        if (cached) return cached;
      }

      try {
        const response = await fetch(request);
        if (response.ok) {
          event.waitUntil(cache.put(request, response.clone()));
        }
        return response;
      } catch {
        return (
          (await cache.match(request)) ??
          (request.mode === 'navigate' ? await cache.match('/') : undefined) ??
          Response.error()
        );
      }
    })()
  );
});

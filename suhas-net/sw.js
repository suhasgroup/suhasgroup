/* Suhas Net PWA worker — deliberately scoped to /suhas-net/ only. */
const CACHE_NAME = 'suhas-net-pwa-v1';
self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(async () => {
    if (request.mode === 'navigate') {
      const cached = await caches.open(CACHE_NAME);
      return (await cached.match('/suhas-net/offline.html')) ||
        new Response('Suhas Net is offline. Please reconnect and try again.', {
          status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
    }
    return Response.error();
  }));
});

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

// Background push notifications are limited to the dedicated SUHAS NET scope.
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch (_) { data = { body: event.data ? event.data.text() : '' }; }
  const title = data.title || 'Suhas Net';
  const options = {
    body: data.body || 'You have a new SUHAS NET notification.',
    icon: '/assets/suhas-net-icon-192.png',
    badge: '/assets/suhas-net-icon-192.png',
    tag: data.notificationId ? 'suhas-net-' + data.notificationId : 'suhas-net-update',
    renotify: false,
    data: { url: data.url || '/suhas-net/#/notifications' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const requested = event.notification.data && event.notification.data.url;
  let target = new URL('/suhas-net/#/notifications', self.location.origin);
  try {
    const candidate = new URL(requested || '/suhas-net/#/notifications', self.location.origin);
    if (candidate.origin === self.location.origin && candidate.pathname.startsWith('/suhas-net/')) target = candidate;
  } catch (_) {}
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin && new URL(client.url).pathname.startsWith('/suhas-net/')) {
        await client.navigate(target.href);
        return client.focus();
      }
    }
    return self.clients.openWindow(target.href);
  })());
});

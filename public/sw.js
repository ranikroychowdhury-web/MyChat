const CACHE_NAME = 'mychat-pwa-v3';
const PRECACHE_ASSETS = [
  '/manifest.json',
  '/manifest.webmanifest',
  '/icon.png',
  '/icon-192.png',
  '/apple-touch-icon.png',
  '/favicon.ico',
  '/icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const data = (event.notification && event.notification.data) || {};
  const relativeUrl = typeof data.url === 'string' && data.url ? data.url : '/';
  const baseOrigin =
    (self.location && self.location.origin) || 'https://mychat-rosy-pi.vercel.app';
  const targetUrl = new URL(relativeUrl, baseOrigin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url && 'focus' in client) {
            client.postMessage({
              type: 'MYCHAT_NOTIFICATION_CLICK',
              channelId: data.channelId || null,
              serverId: data.serverId || null,
              dmThreadId: data.dmThreadId || null,
            });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never cache cross-origin API/auth/realtime traffic (e.g., Supabase)
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML/navigation so users always get latest app builds
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Stale-while-revalidate for static local assets
  if (
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.json' ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/icon.png' ||
    url.pathname === '/icon-192.png' ||
    url.pathname === '/apple-touch-icon.png' ||
    url.pathname === '/favicon.ico'
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
        return cached || networkFetch;
      })
    );
  }
});

// Service worker minimal requis pour l'installation PWA sur mobile.
// Aucun stockage persistant ni mise en cache des appels API GitHub.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  event.respondWith(fetch(event.request));
});

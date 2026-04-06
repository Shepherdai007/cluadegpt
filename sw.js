// ShepherdAI Ultra — Service Worker
const CACHE_NAME = 'shepherdai-v2';
const PRECACHE_URLS = [
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];
const NETWORK_ONLY_ORIGINS = [
  'https://api.openai.com',
  'https://api.anthropic.com',
  'https://api.tavily.com',
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.allSettled(
        PRECACHE_URLS.map(url => cache.add(url).catch(() => {}))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const isNetworkOnly = NETWORK_ONLY_ORIGINS.some(o => request.url.startsWith(o));
  if (isNetworkOnly || request.method !== 'GET') {
    event.respondWith(fetch(request));
    return;
  }
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(resp => {
        if (!resp || resp.status !== 200 || resp.type === 'opaque') return resp;
        const cloned = resp.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, cloned));
        return resp;
      }).catch(() => {
        if (request.mode === 'navigate') return caches.match('./index.html');
      });
    })
  );
});

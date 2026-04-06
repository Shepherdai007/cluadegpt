// ╔══════════════════════════════════════════════════╗
// ║  ShepherdAI Ultra — Service Worker               ║
// ║  Cache-first for app shell, network for APIs     ║
// ╚══════════════════════════════════════════════════╝

const CACHE_NAME = 'shepherdai-v1';

// Files to pre-cache on install (app shell)
const PRECACHE_URLS = [
  './ShepherdAI.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

// External origins that should always go to the network (API calls, fonts)
const NETWORK_ONLY_ORIGINS = [
  'https://api.openai.com',
  'https://api.anthropic.com',
  'https://api.tavily.com',
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com'
];

// ── INSTALL: pre-cache app shell ──
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      console.log('[SW] Pre-caching app shell');
      // Use individual adds so one missing file won't block the rest
      return Promise.allSettled(
        PRECACHE_URLS.map(url => cache.add(url).catch(e => console.warn('[SW] Could not cache:', url, e)))
      );
    }).then(() => self.skipWaiting())
  );
});

// ── ACTIVATE: clean up old caches ──
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => {
          console.log('[SW] Deleting old cache:', key);
          return caches.delete(key);
        })
      )
    ).then(() => self.clients.claim())
  );
});

// ── FETCH: cache-first for app shell, network-only for APIs ──
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Always go to network for API calls and external resources
  const isNetworkOnly = NETWORK_ONLY_ORIGINS.some(origin => request.url.startsWith(origin));
  if (isNetworkOnly || request.method !== 'GET') {
    event.respondWith(fetch(request));
    return;
  }

  // Cache-first strategy for local app files
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) {
        // Return cache, but refresh in background (stale-while-revalidate)
        const fetchPromise = fetch(request).then(networkResp => {
          if (networkResp && networkResp.status === 200) {
            const cloned = networkResp.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, cloned));
          }
          return networkResp;
        }).catch(() => {/* offline, cached version already served */});
        return cached;
      }

      // Not in cache — fetch from network and cache it
      return fetch(request).then(networkResp => {
        if (!networkResp || networkResp.status !== 200 || networkResp.type === 'opaque') {
          return networkResp;
        }
        const cloned = networkResp.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, cloned));
        return networkResp;
      }).catch(() => {
        // Offline fallback — serve the main HTML for navigation requests
        if (request.mode === 'navigate') {
          return caches.match('./ShepherdAI.html');
        }
      });
    })
  );
});

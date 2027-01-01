// BELLUM Offline-Resilient Classroom Service Worker (same-origin GET-only)
const CACHE_NAME = 'bellum-atlas-v1';
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
];

function offlineErrorResponse() {
  if (typeof Response !== 'undefined' && typeof Response.error === 'function') {
    return Response.error();
  }
  return new Response('', { status: 503, statusText: 'Offline' });
}

function cacheResponseInBackground(cacheKey, response, settle) {
  if (!response || !response.ok || response.type !== 'basic') {
    settle();
    return;
  }
  let copy;
  try {
    copy = response.clone();
  } catch {
    settle();
    return;
  }
  Promise.resolve()
    .then(() => caches.open(CACHE_NAME))
    .then((cache) => cache.put(cacheKey, copy))
    .catch(() => {})
    .finally(settle);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => Promise.allSettled(SHELL_ASSETS.map((asset) => cache.add(asset))))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('bellum-atlas-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML navigations so fresh deploys load immediately, with offline cache fallback
  if (request.mode === 'navigate') {
    let settleCacheWrite = () => {};
    const cacheWriteDone = new Promise((resolve) => {
      settleCacheWrite = resolve;
    });
    if (typeof event.waitUntil === 'function') {
      event.waitUntil(cacheWriteDone);
    }
    event.respondWith(
      Promise.resolve()
        .then(() => fetch(request))
        .then((response) => {
          cacheResponseInBackground('/index.html', response, settleCacheWrite);
          return response;
        })
        .catch(() => {
          settleCacheWrite();
          return Promise.resolve()
            .then(() => caches.match('/index.html'))
            .then((cached) => {
              if (cached) return cached;
              return Promise.resolve()
                .then(() => caches.match('/'))
                .then((rootCached) => rootCached || offlineErrorResponse());
            })
            .catch(() => offlineErrorResponse());
        })
    );
    return;
  }

  // Stale-while-revalidate for same-origin static assets (JS/CSS chunks, icons, manifest)
  let settleRevalidate = () => {};
  const revalidateDone = new Promise((resolve) => {
    settleRevalidate = resolve;
  });
  if (typeof event.waitUntil === 'function') {
    event.waitUntil(revalidateDone);
  }
  event.respondWith(
    Promise.resolve()
      .then(() => caches.match(request))
      .catch(() => undefined)
      .then((cached) => {
        const networkFetch = Promise.resolve()
          .then(() => fetch(request))
          .then((response) => {
            cacheResponseInBackground(request, response, settleRevalidate);
            return response;
          })
          .catch(() => {
            settleRevalidate();
            return cached || offlineErrorResponse();
          });
        return cached || networkFetch;
      })
      .catch(() => {
        settleRevalidate();
        return offlineErrorResponse();
      })
  );
});

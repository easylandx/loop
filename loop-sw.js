const CACHE_NAME = "loop-shell-v2";
const APP_ROOT = new URL("/loop/", self.location.origin).pathname;
const APP_FILES = [
  "/loop/",
  "/loop/index.html",
  "/loop/loop.webmanifest",
  "/loop/icon-192.png",
  "/loop/icon-512.png",
  "/loop/apple-touch-icon.png",
  "/loop/favicon-32.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("loop-") && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Never intercept API calls or requests outside the Loop folder.
  if (url.origin !== self.location.origin || !url.pathname.startsWith(APP_ROOT)) return;
  if (request.method !== "GET") return;

  // For page navigation, prefer the network and fall back to Loop's cached shell.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then((response) => {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        return response;
      }).catch(async () => {
        return (await caches.match(request)) ||
               (await caches.match("/loop/")) ||
               Response.error();
      })
    );
    return;
  }

  // Static assets: cache first, then network and update the cache.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});

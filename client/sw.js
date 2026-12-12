const CACHE_PREFIX = "uz-finans-shell-";
const CACHE_NAME = CACHE_PREFIX + BUILD_VERSION;
const SHELL_URL = "/index.html";
const staticPaths = new Set(BUILD_ASSETS);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => {
    const requests = BUILD_ASSETS.map((asset) => new Request(asset, { cache: "reload" }));
    return cache.addAll(requests);
  }));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) =>
      (key.startsWith(CACHE_PREFIX) || key === "fintracker-v1") && key !== CACHE_NAME,
    ).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin
    || url.pathname === "/api" || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return await cache.match(SHELL_URL) ?? Response.error();
    }));
  } else if (staticPaths.has(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      return await cache.match(url.pathname) ?? fetch(request);
    })());
  }
});

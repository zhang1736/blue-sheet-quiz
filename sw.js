const CACHE = "blue-sheet-v10";
const scopeUrl = self.registration.scope;
const scopedPath = (relativePath) => new URL(relativePath, scopeUrl).pathname;
const APP_SHELL = [
  scopedPath(""),
  scopedPath("index.html"),
  scopedPath("asset-manifest.json"),
  scopedPath("manifest.webmanifest"),
  scopedPath("icons/icon-192.png"),
  scopedPath("icons/icon-512.png")
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(async (cache) => {
        await cache.addAll(APP_SHELL);
        const response = await fetch(scopedPath("index.html"), { cache: "reload" });
        await cache.put(scopedPath("index.html"), response);
        const manifestResponse = await fetch(scopedPath("asset-manifest.json"), {
          cache: "reload"
        });
        const manifest = await manifestResponse.clone().json();
        await cache.put(scopedPath("asset-manifest.json"), manifestResponse);
        if (manifest.assets?.length) {
          await cache.addAll(manifest.assets.map((asset) => new URL(asset, scopeUrl).href));
        }
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE).then((cache) =>
            cache.put(scopedPath("index.html"), clone)
          );
          return response;
        })
        .catch(
          async () =>
            (await caches.match(scopedPath("index.html"))) ||
            (await caches.match(scopedPath("")))
        )
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(
      (cached) =>
        cached ||
        fetch(event.request).then((response) => {
          if (!response || response.status !== 200) return response;
          const clone = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, clone));
          return response;
        })
    )
  );
});

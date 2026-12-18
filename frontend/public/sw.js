// Minimal offline-friendly service worker: cache the app shell, network-first
// for everything else so data stays fresh.
const CACHE = "staysphere-shell-v1";
const SHELL = ["/", "/index.html", "/favicon.svg", "/manifest.json"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE && /^(smart-pg|stayledger|staysphere)-shell-/.test(k)).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.pathname.startsWith("/api")) return; // never cache API calls

  if (url.origin !== self.location.origin) return; // fonts, Cloudinary: let the browser handle them

  e.respondWith(
    fetch(e.request)
      .then((res) => {
        // Never cache errors (a cached 404/500 would be served offline later).
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match("/index.html")))
  );
});
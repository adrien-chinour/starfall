// Starfall service worker, written to dist/sw.js by the build (vite.config.ts), which sets the version.
// The installed game opens offline and takes the newest version as soon as the network answers:
// - pages: network first, the last copy offline;
// - hashed bundles and fonts: cache first, they never change;
// - the API (saves, statistics), the admin dashboard and everything else: never cached; /api and /admin are left to
//   the browser, so that its HTTP authentication dialog works as on any page.
// Each version has its own cache: the new worker drops the previous one on activation.
const CACHE = "starfall-__VERSION__";
const STATIC = /\/(design\/)?assets\/|\/fonts\//;

/** The game shell: the page and the bundles it names, so that the second launch already works offline. */
async function shell() {
  const cache = await caches.open(CACHE);
  const res = await fetch("./", { cache: "no-cache" });
  if (!res.ok) return;
  const html = await res.clone().text();
  await cache.put("./", res);
  const files = [...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+)"/g)].map((m) => m[1]);
  await cache.addAll(files);
}

self.addEventListener("install", (e) => {
  e.waitUntil(shell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith("starfall-") && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || /^\/(api|admin)(\/|$)/.test(url.pathname)) return;
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            void caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit ?? caches.match("./"))),
    );
    return;
  }
  if (!STATIC.test(url.pathname)) return;
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ??
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            void caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});

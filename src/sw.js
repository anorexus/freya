// Emitted as /sw.js by the plugin in vite.config.ts, which fills in the two build values.
const VERSION = "__VERSION__";
// index.html and the hashed files it loads.
const SHELL = __SHELL__;

// Other projects on the same github.io origin share cache storage, so every name carries the prefix.
const PREFIX = "freya-shell-";
const CACHE = PREFIX + VERSION;
const BASE = new URL("./", self.location.href).pathname;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // GitHub Pages lets browsers keep index.html for 10 minutes. "reload" skips that copy.
      cache.addAll([new Request(BASE, { cache: "reload" }), ...SHELL]),
    ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {event.waitUntil(self.skipWaiting());}
  if (event.data?.type === "GET_SHELL") {event.ports[0]?.postMessage(SHELL);}
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) {return;}
  if (request.mode === "navigate") {event.respondWith(page(request));}
  else if (url.pathname.startsWith(`${BASE}assets/`)) {event.respondWith(asset(event));}
});

async function page(request) {
  try {
    return await fetch(request, { cache: "no-cache" });
  } catch {
    const cache = await caches.open(CACHE);
    return (await cache.match(BASE)) ?? Response.error();
  }
}

// File names under assets/ carry a content hash, so a cached copy is never stale.
async function asset(event) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(event.request, { ignoreVary: true });
  if (hit) {return hit;}
  const response = await fetch(event.request);
  // A full cache only costs the offline copy, so a failed write is ignored.
  if (response.status === 200) {event.waitUntil(cache.put(event.request, response.clone()).catch(() => {}));}
  return response;
}

// The preview build injects only its own current files, never a directory listing.
const assets = __PRECACHE__;
const scope = self.registration.scope;
const prefix = "yarnbound:" + scope + ":";
const version = prefix + "__VERSION__";
const urls = new Set(assets.map(path => new URL(path, scope).href));
self.addEventListener("install", event => {
  // Keep the active revision serving its own chunks until its last tab closes.
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll([...urls].map(url => new Request(url, {cache:"reload"})))));
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== version) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.destination === "iframe") return;
  // Exact URLs only. No query strings, hall handshakes, APIs or arbitrary fallbacks.
  // Ghost challenges carry only client-side state in the fragment. Keep
  // exact origin, query and path matching for every cached resource.
  const resource = request.url.split("#",1)[0];
  const url = resource === scope ? new URL("index.html",scope).href : resource;
  if (!urls.has(url)) return;
  event.respondWith((async () => {
    const client = event.clientId && await self.clients.get(event.clientId);
    if (client && (client.frameType === "nested" || new URL(client.url).searchParams.has("cabinet"))) {
      return fetch(request);
    }
    const cache = await caches.open(version);
    return await cache.match(url) || fetch(request);
  })());
});

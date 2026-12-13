// Offline support: the page is refreshed when online; everything else is served from the device.
const CACHE = 'halfsecond-v1';

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const html = await (await fetch('./', { cache: 'reload' })).text();
  const files = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map(m => m[1]);
  // Fonts are named inside the stylesheet and load before this worker takes over.
  for (const css of files.filter(f => f.endsWith('.css'))) {
    const at = new URL(css, location.href), text = await (await fetch(at)).text();
    files.push(...[...text.matchAll(/url\(["']?([^"')]+\.woff2)/g)].map(m => new URL(m[1], at).href));
  }
  await cache.addAll(['./', ...new Set(files)]);
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

/** Lets phones without a usable GPU run the detector on several CPU cores. Simple hosts cannot send these headers. */
function isolate(res) {
  if (!res.body || res.type === 'opaque') return res;
  const headers = new Headers(res.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || request.headers.has('range') || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), page = request.mode === 'navigate', key = page ? './' : request;
    const hit = await cache.match(key, { ignoreVary: true });
    if (hit && !page) return isolate(hit);
    try {
      const res = await fetch(request);
      if (res.status === 200) await cache.put(key, res.clone());
      return isolate(res);
    } catch (err) {
      if (hit) return isolate(hit);
      throw err;
    }
  })());
});

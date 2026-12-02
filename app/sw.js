/* Offline cache: app shell cache-first; photos, map tiles & fonts stale-while-revalidate. */
const SHELL = 'kt-shell-v21', RUNTIME = 'kt-runtime-v2';   // v2 drops photo errors cached by v1
const FILES = ['./', 'index.html', 'css/app.css', 'js/boot.js', 'js/data.js', 'js/app.js', 'trips.html', 'js/trips.js', 'css/trips.css', 'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'manifest.webmanifest', 'icon.svg', 'icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![SHELL, RUNTIME].includes(k)).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname === 'api.open-meteo.com') return;                       // weather: network only
  if (u.origin === location.origin && u.pathname.includes('/api/')) return;   // trip sync: always live, never cached
  if (u.origin === location.origin) {                                     // shell: network first so edits to data.js show up
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(SHELL).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.open(RUNTIME).then(async c => {                    // tiles, wiki photos, fonts
    const hit = await c.match(e.request);
    // Only keep good responses. Map tiles load without CORS (opaque), so allow those; photos load with CORS.
    const net = fetch(e.request).then(r => { if (r.ok || (r.type === 'opaque' && /tile\.openstreetmap\.org$/.test(u.hostname))) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});

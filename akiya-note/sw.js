// アプリ本体と、一度見た地図を端末に残す
const APP = 'app-v1', TILES = 'tiles-v1', MAX = 1500;
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'store.js', 'map.js', 'leaflet.js', 'leaflet.css', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(APP).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(x => /^(app|tiles)-/.test(x) && x !== APP && x !== TILES).map(x => caches.delete(x)))).then(() => self.clients.claim())));
async function tile(req) {
  const c = await caches.open(TILES), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) {
    await c.put(req, r.clone()).catch(() => {});
    if (Math.random() < .03) { const k = await c.keys(); await Promise.all(k.slice(0, Math.max(0, k.length - MAX)).map(x => c.delete(x))); }
  }
  return r;
}
async function app(req) { // 電波があれば新しいもの、なければ保存済み
  const c = await caches.open(APP);
  try {
    const r = await fetch(req, { signal: AbortSignal.timeout(4000) });
    if (r.ok) await c.put(req, r.clone());
    return r;
  } catch (e) { return (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' && await c.match('./')) || Response.error(); }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname === 'cyberjapandata.gsi.go.jp') e.respondWith(tile(e.request));
  else if (u.origin === location.origin) e.respondWith(app(e.request));
});

// アプリ本体と、一度見た地図を端末に残す
// VER は tests/stamp.mjs が中身から作る。ファイルを直したら npm run stamp
const VER = 'b2aa27f229';
const APP = 'app-' + VER, TILES = 'tiles-v1', MAX = 1500;
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'store.js', 'calc.js', 'gpx.js', 'sync.js', 'stats.js', 'work.js', 'sum.js', 'area.js', 'map.js', 'market.js', 'places.js', 'exif.js', 'sales.js', 'cloud.js', 'qrcode.js', 'jsqr.js', 'leaflet.js', 'leaflet.css', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(APP).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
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
// 本体は同じ版のファイルだけをそろえて返す（新旧が混ざると動かなくなるため）
async function app(req) {
  const c = await caches.open(APP);
  return (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' && await c.match('./')) || fetch(req);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname === 'cyberjapandata.gsi.go.jp') { if (/\.(png|jpg)$/.test(u.pathname)) e.respondWith(tile(e.request)); }
  else if (u.origin === location.origin) e.respondWith(app(e.request));
});

import { expect } from '@playwright/test';
import zlib from 'node:zlib';
import { fromGeojsonVt } from 'vt-pbf';
import geojsonvt from 'geojson-vt';
export const HOME = { latitude: 36.0835, longitude: 140.0766, accuracy: 8 };

// 1色のPNGを作る（地図やハザードの代わり）
export function png(w, h, [r, g, b, a = 255]) {
  const crc = d => { let c = ~0; for (const x of d) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? c >>> 1 ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
  const chunk = (t, d) => { const b1 = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(8 + d.length + 4); o.writeUInt32BE(d.length); b1.copy(o, 4); o.writeUInt32BE(crc(b1), 8 + d.length); return o; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  const row = Buffer.concat([Buffer.from([0]), ...Array(w).fill(Buffer.from([r, g, b, a]))]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
}
const open = { 'access-control-allow-origin': '*' };

// 外のサービスはすべて差し替える。知らない行き先は止める
export async function mock(context) {
  await context.route(u => u.hostname !== '127.0.0.1', r => r.abort());
  await context.route('https://cyberjapandata.gsi.go.jp/**', r => /\.(png|jpg)$/.test(new URL(r.request().url()).pathname) ? r.fulfill({ body: png(256, 256, [228, 234, 214]), contentType: 'image/png', headers: open }) : r.fulfill({ status: 404, headers: open }));
  await context.route('https://mreversegeocoder.gsi.go.jp/**', r => r.fulfill({ json: { results: { muniCd: '08220', lv01Nm: '見本町一丁目' } }, headers: open }));
}
// 本物と同じ形の道路データ：家のすぐ東に3m未満の市道、少し北に県道
function roadTile(z, x, y) {
  const { latitude: a, longitude: b } = HOME, line = (c, p) => ({ type: 'Feature', properties: { ftCode: 2701, ...p }, geometry: { type: 'LineString', coordinates: c } });
  const t = geojsonvt({ type: 'FeatureCollection', features: [line([[b + 6e-5, a - .001], [b + 6e-5, a + .001]], { rnkWidth: 0, rdCtg: 2 }), line([[b - .001, a + 25e-5], [b + .001, a + 25e-5]], { rnkWidth: 2, rdCtg: 1 })] }, { maxZoom: 16, indexMaxZoom: 16, tolerance: 0 }).getTile(z, x, y);
  return t ? Buffer.from(fromGeojsonVt({ road: t }, { version: 2 })) : null;
}
export async function mockArea(context, { flood = [255, 216, 192], slide = null } = {}) {
  await context.route('https://cyberjapandata.gsi.go.jp/xyz/experimental_bvmap/**', r => { const [z, x, y] = r.request().url().match(/(\d+)\/(\d+)\/(\d+)\.pbf/).slice(1).map(Number), b = roadTile(z, x, y); return b ? r.fulfill({ body: b, headers: open }) : r.fulfill({ status: 404, headers: open }); });
  await context.route('https://cyberjapandata2.gsi.go.jp/**', r => r.fulfill({ json: { elevation: 25.3, hsrc: '5m' }, headers: open }));
  await context.route('https://disaportaldata.gsi.go.jp/**', r => { const u = r.request().url(), c = u.includes('01_flood') ? flood : u.includes('dosekiryu') ? slide : null; return c ? r.fulfill({ body: png(256, 256, c), contentType: 'image/png', headers: open }) : r.fulfill({ status: 404, headers: open }); });
}
export async function start(page, context, { geo = true } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await mock(context);
  if (geo) { await context.grantPermissions(['geolocation']); await context.setGeolocation(HOME); }
  await page.addInitScript(v => { if (!localStorage.getItem('view')) localStorage.setItem('view', v); }, JSON.stringify([HOME.latitude, HOME.longitude, 17]));
  await page.goto('/');
  await expect(page.locator('#map')).toBeVisible();
  return errors;
}
export async function addHouse(page, addr, extra) {
  await page.locator('[data-go=pin]').click();
  await page.locator('#placeOk').click();
  await expect(page.locator('#f-addr')).toHaveValue('見本町一丁目');
  if (addr) await page.locator('#f-addr').fill(addr);
  if (extra) await extra();
  await page.locator('#ok').click();
  await expect(page.locator('#dlg')).toBeHidden();
}
export async function walk(page, context, n = 8, from = HOME) {
  for (let i = 1; i <= n; i++) {
    await context.setGeolocation({ latitude: from.latitude + i * 0.00018, longitude: from.longitude, accuracy: 8 });
    await page.waitForTimeout(120);
  }
}
export const rows = (page, store) => page.evaluate(s => Store.all(s), store);
// 写真は見える所に来たら読むので、そこまで動かして確かめる
export const seePhotos = (page, n) => expect(async () => {
  await page.evaluate(() => document.querySelector('.photos').scrollIntoView());
  await expect(page.locator('.photos img[src]')).toHaveCount(n, { timeout: 400 });
}).toPass({ timeout: 6000 });
// ルートヒストリーが書き出すファイルと同じ形。name を渡すと「ルートヒストリー用」になる
export function rh(segs, { name, id = '1', desc = '' } = {}) {
  const p = x => `<trkpt lat="${x.lat}" lon="${x.lon}">\n<time>${new Date(x.t).toISOString().replace('.000', '')}</time>\n<ele>${x.ele ?? 25.30000305175781}</ele>\n</trkpt>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="RouteHistory" xmlns="http://www.topografix.com/GPX/1/1" xmlns:rh="https://www.ateow.com/rh">\n${name ? `<metadata>\n<name>${name}</name>\n<desc>${desc}</desc>\n<extensions><rh:id>${id}</rh:id></extensions>\n</metadata>\n` : ''}<trk>\n${segs.map(s => `<trkseg>\n${s.map(p).join('\n')}\n</trkseg>`).join('\n')}\n</trk>\n</gpx>\n`;
}
// 書き出しは2回押す（準備→保存先）
export async function saveFile(page, kind = 'export') {
  const b = page.locator(`[data-go=${kind}]`);
  await b.click();
  await expect(b).toContainText('保存先を選ぶ');
  const [d] = await Promise.all([page.waitForEvent('download'), b.click()]);
  return d.path();
}
// 地図の写真の中に、道の赤（#d4331a）が何点見えているか
export async function redDots(page) {
  await page.waitForTimeout(400);
  const png = (await page.locator('#map').screenshot()).toString('base64');
  return page.evaluate(async b => {
    const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let k = 0; k < d.length; k += 4) if (Math.abs(d[k] - 212) < 14 && Math.abs(d[k + 1] - 51) < 14 && Math.abs(d[k + 2] - 26) < 14) n++;
    return n;
  }, png);
}

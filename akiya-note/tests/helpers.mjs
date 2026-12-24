import { expect } from '@playwright/test';
import zlib from 'node:zlib';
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
export async function start(page, context, { geo = true } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await mock(context);
  if (geo) { await context.grantPermissions(['geolocation']); await context.setGeolocation(HOME); }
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

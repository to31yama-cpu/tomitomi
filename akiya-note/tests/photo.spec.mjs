import { test, expect } from '@playwright/test';
import { saveFile, seePhotos, start, addHouse, rows, png, HOME } from './helpers.mjs';
const photo = n => ({ name: n + '.png', mimeType: 'image/png', buffer: png(60, 40, [20, 90, 160]) });

test('先に写真を撮り、今いる場所の新しい家として登録する', async ({ page, context }) => {
  const errors = await start(page, context);
  await page.locator('#meB').click();
  await expect(page.locator('.me')).toBeVisible();
  await page.locator('#shot').setInputFiles([photo('a')]);
  await page.locator('[data-shot=new]').click();
  // 1回押すだけで登録が終わり、住所はあとから直せる
  await seePhotos(page, 1);
  await expect(page.locator('h1.addr')).toContainText('見本町一丁目');
  await page.locator('.fixad').click(); await page.locator('#f-addr').fill('見本町一丁目2'); await page.locator('#ok').click();
  await expect(page.locator('h1.addr')).toHaveText('見本町一丁目2'); await expect(page.locator('.fixad')).toHaveCount(0);
  const [h] = Object.values(await rows(page, 'houses'));
  expect(h.lat).toBeCloseTo(HOME.latitude, 4);
  expect(Object.values(h.photoInfo)[0].kind).toBe('外観');
  expect(errors).toEqual([]);
});

test('撮った写真を今ある家に付け、何の写真かを残す', async ({ page, context }) => {
  await start(page, context);
  await addHouse(page, '写真を足す家');
  await page.locator('#shot').setInputFiles([photo('a')]);
  await page.locator('.pick', { hasText: '写真を足す家' }).click();
  await seePhotos(page, 1);
  await page.locator('.photos button').click();
  await page.locator('#f-kind').selectOption('前の道');
  await page.locator('#f-memo').fill('車1台がやっと');
  await page.locator('#ok').click();
  await expect(page.locator('#dlg')).toBeHidden();
  await expect(page.locator('.photos')).toContainText('前の道');
  await page.locator('.photos button').click();
  await expect(page.locator('#f-memo')).toHaveValue('車1台がやっと');
  await page.locator('[data-go=delphoto]').click();
  await page.locator('[data-go=delphoto]').click();
  await expect(page.locator('.photos img')).toHaveCount(0);
  await expect.poll(async () => Object.keys(await rows(page, 'photos')).length).toBe(0);
});

test('現在地が取れないときは、地図で場所を決めてから写真つきで登録する', async ({ page, context }) => {
  await start(page, context, { geo: false });
  await page.locator('#shot').setInputFiles([photo('a')]);
  await page.locator('[data-shot=new]').click();
  await page.locator('#placeOk').click();
  await seePhotos(page, 1);
});

// 位置と時刻の入ったJPEGを作る（iPhoneの写真と同じ書き方）
const jpg = (page, lat, lng, time) => page.evaluate(async ([lat, lng, time]) => {
  const c = document.createElement('canvas'); c.width = 60; c.height = 40; c.getContext('2d').fillRect(0, 0, 60, 40);
  const j = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg'))).arrayBuffer()); if (lat == null) return [...j];
  const b = new Uint8Array(400), d = new DataView(b.buffer), T = 6; [...'Exif'].forEach((x, i) => b[i] = x.charCodeAt(0));
  const s16 = (o, v) => d.setUint16(T + o, v), s32 = (o, v) => d.setUint32(T + o, v), str = (o, s) => [...s].forEach((x, i) => b[T + o + i] = x.charCodeAt(0)), ent = (o, tag, ty, n, v) => { s16(o, tag); s16(o + 2, ty); s32(o + 4, n); if (typeof v === 'string') str(o + 8, v); else s32(o + 8, v); };
  s16(0, 0x4d4d); s16(2, 42); s32(4, 8); s16(8, 2); ent(10, 0x8769, 4, 1, 50); ent(22, 0x8825, 4, 1, 90); s16(50, 1); ent(52, 0x9003, 2, 20, 70); str(70, time);
  s16(90, 4); ent(92, 1, 2, 2, 'N'); ent(104, 2, 5, 3, 150); ent(116, 3, 2, 2, 'E'); ent(128, 4, 5, 3, 180);
  const dms = (o, v) => { const D = Math.floor(v), M = Math.floor((v - D) * 60), S = Math.round((v - D - M / 60) * 3600 * 1000); [[D, 1], [M, 1], [S, 1000]].forEach(([a, z], i) => { s32(o + i * 8, a); s32(o + i * 8 + 4, z); }); };
  dms(150, lat); dms(180, lng);
  return [0xff, 0xd8, 0xff, 0xe1, (b.length + 2) >> 8, (b.length + 2) & 255, ...b, ...j.slice(2)];
}, [lat, lng, time]);
const album = async (page, ...a) => Promise.all(a.map(async (x, i) => ({ name: `IMG_${i}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(await jpg(page, ...x)) })));

test('アルバムの写真を、写っている場所ごとに家へ分けて登録する', async ({ page, context }) => {
  const errors = await start(page, context), a = HOME.latitude, g = HOME.longitude;
  await addHouse(page, '前からある家'); const [old] = Object.values(await rows(page, 'houses'));
  await page.locator('[data-tab=list]').click();
  await page.locator('#album').setInputFiles(await album(page, [old.lat + .0001, old.lng, '2026:12:20 10:00:00'], [a + .003, g, '2026:12:20 10:20:00'], [a + .00305, g, '2026:12:20 10:21:00'], [a + .006, g + .002, '2026:12:21 15:05:00'], [null]));
  await expect(page.locator('.gs')).toHaveCount(4); await page.locator('[data-go=sortok]').click(); await expect(page.locator('#dlg')).toBeHidden();
  const h = Object.values(await rows(page, 'houses')), by = n => h.filter(x => x.photos.length === n);
  expect(h).toHaveLength(3); expect(h.find(x => x.addr === '前からある家').photos).toHaveLength(1);
  const two = by(2)[0]; expect(two.lat).toBeCloseTo(a + .003, 5); expect(two.lng).toBeCloseTo(g, 5); expect(two.made).toBe(Date.parse('2026-12-20T10:20:00+09:00')); expect(two.addr).toContain('12/20');
  // 位置のない写真は残しておき、あとから家に入れられる
  await page.reload(); await expect(page.locator('#inboxB')).toContainText('1枚'); await page.locator('#inboxB').click();
  await page.locator('[data-g="0"]').selectOption({ label: '前からある家' }); await page.locator('[data-go=sortok]').click(); await expect(page.locator('#inboxB')).toBeHidden();
  expect(Object.values(await rows(page, 'houses')).find(x => x.addr === '前からある家').photos).toHaveLength(2); expect(Object.keys(await rows(page, 'photos'))).toHaveLength(5);
  expect(errors).toEqual([]);
});
test('近くの家が先に出て、続けて撮って1回で入れられる。あとで決めた写真は受け渡しにも残る', async ({ page, context, browser, baseURL }) => {
  await start(page, context); await page.locator('#meB').click(); await expect(page.locator('.me')).toBeVisible();
  await page.evaluate(([a, b]) => Store.put('houses', 'h-1', { addr: '目の前の家', status: '見つけた', lat: a + .0001, lng: b, visits: [], photos: [] }), [HOME.latitude, HOME.longitude]); await page.reload(); await expect(page.locator('.me')).toBeVisible();
  await page.locator('#shot').setInputFiles([photo('a')]); await page.locator('#shot3').setInputFiles([photo('b')]);
  await page.locator('.main[data-shot="h-1"]').click(); await seePhotos(page, 2);
  await page.locator('[data-go=back]').click(); await page.locator('#shot').setInputFiles([photo('c')]); await page.locator('[data-shot=later]').click();
  await page.locator('[data-tab=sum]').click(); const f = await saveFile(page), pc = await browser.newContext({ baseURL, viewport: { width: 1300, height: 850 }, locale: 'ja-JP' }), q = await pc.newPage(); await start(q, pc);
  await q.locator('[data-tab=sum]').click(); await q.locator('#restore').setInputFiles(f); await q.locator('#dlg [data-go=close]').click(); await q.locator('[data-tab=list]').click(); await expect(q.locator('#inboxB')).toContainText('1枚'); await pc.close();
});

// Googleマップの保存した場所を移す。元の座標と、移したあとの座標を比べる
import { test, expect } from '@playwright/test';
import { start, addHouse, rows, HOME } from './helpers.mjs';
const ZIP = new URL('./data/takeout.zip', import.meta.url).pathname, open = { 'access-control-allow-origin': '*' };
const geo = context => { const asked = []; return context.route('https://msearch.gsi.go.jp/**', r => { asked.push(decodeURIComponent(r.request().url().split('q=')[1])); return r.fulfill({ json: [{ geometry: { coordinates: [140.0761, 36.0839] }, properties: { title: '茨城県見本市見本町一丁目９番１号' } }], headers: open }); }).then(() => asked); };
const load = async page => { await page.locator('[data-tab=sum]').click(); await page.locator('[data-go=gsavehow]').click(); await page.locator('#gsave').setInputFiles(ZIP); await expect(page.locator('#dlgT')).toHaveText('取り込む場所を選ぶ'); };
const by = async page => Object.fromEntries(Object.values(await rows(page, 'houses')).map(h => [h.addr, h]));

test('ZIPから選んだ場所だけを、元の座標のまま家にする', async ({ page, context }) => {
  const errors = await start(page, context), asked = await geo(context); await load(page);
  await expect(page.locator('.gp')).toHaveCount(10); await expect(page.locator('#gok')).toBeDisabled();
  await page.locator('[data-glist="0"]').click(); await page.locator('[data-glist="1"]').click();
  await page.locator('.gp', { hasText: '座標のない店' }).click();
  await expect(page.locator('#gok')).toHaveText('8か所を取り込む'); await page.locator('#gok').click();
  await expect(page.locator('#dlgT')).toHaveText('8か所を取り込みました');
  const h = await by(page), at = a => { const x = Object.entries(h).find(([k]) => k.includes(a))[1]; return [x.lat, x.lng]; };
  expect(at('見本の空き家')).toEqual([36.0841234, 140.0771234]); expect(at('古い形の家')).toEqual([36.083, 140.0755]);
  expect(Object.keys(h)).toContain('茨城県見本市見本町１丁目２−３　見本の空き家');
  expect(at('リストにもある家')).toEqual([36.09, 140.08]); expect(h['茨城県見本市緑が丘8　リストにもある家'].note).toBe('リストのメモ');
  const pins = Object.values(await rows(page, 'houses')).filter(x => x.addr.includes('名前のないピン')).map(x => [x.lat, x.lng, x.note]).sort();
  expect(pins).toEqual([[36.0810002, 140.0790001, ''], [36.085, 140.08, ''], [36.0851112, 140.0766667, '雨戸が閉まったまま\n庭が荒れている']]);
  // 住所から出した位置は「だいたい」、手がかりのない場所は位置なし。画面の真ん中の座標（@35.0,139.0）は使わない
  expect(h['茨城県見本市見本町一丁目9-1']).toMatchObject({ lat: 36.0839, lng: 140.0761, about: true }); expect(h['川沿いの平屋'].lat).toBeUndefined();
  expect(asked).toEqual(['茨城県見本市見本町一丁目9-1']); expect(h['茨城県見本市見本町１丁目２−３　見本の空き家'].made).toBe(Date.parse('2025-03-02T01:00:00Z'));
  expect(Object.keys(h).join()).not.toContain('ラーメン'); expect(Object.keys(h).join()).not.toContain('検索の保存');
  await page.locator('#dlg [data-go=close]').click(); expect(errors).toEqual([]);
});
test('同じファイルをもう一度読んでも増えず、直した内容も変わらない', async ({ page, context }) => {
  await start(page, context); await geo(context); await load(page); await page.locator('[data-glist="1"]').click(); await page.locator('#gok').click();
  await page.locator('.pick', { hasText: '9-1' }).click(); await expect(page.locator('#detail')).toContainText('だいたいの場所'); await page.locator('[data-go=posok]').click(); await expect(page.locator('#detail')).not.toContainText('だいたいの場所');
  await page.locator('[data-go=back]').click(); await page.locator('[data-tab=list]').click(); await page.locator('[data-f="位置を確認"]').click(); await expect(page.locator('.house')).toHaveCount(1); await expect(page.locator('.house')).toContainText('川沿いの平屋');
  const a = await rows(page, 'houses'); await load(page);
  await expect(page.locator('.gp', { hasText: '取り込み済み' })).toHaveCount(4); await page.locator('[data-glist="1"]').click(); await expect(page.locator('#gok')).toBeDisabled(); await page.locator('#dlg [data-go=close]').click();
  expect(await rows(page, 'houses')).toEqual(a);
});
test('取り込みを取り消すと、前からある家だけが残る。違うファイルは断る', async ({ page, context }) => {
  await start(page, context); await geo(context); await addHouse(page, '前からの家'); await load(page); await page.locator('[data-glist="0"]').click(); await page.locator('#gok').click();
  await page.locator('[data-go=gsaveundo]').click(); await page.locator('[data-go=gsaveundo]').click(); await expect(page.locator('#dlg')).toBeHidden();
  expect(Object.keys(await by(page))).toEqual(['前からの家']);
  await page.locator('[data-go=gsavehow]').click(); await page.locator('#gsave').setInputFiles({ name: 'memo.csv', mimeType: '', buffer: Buffer.from('a,b\n1,2') });
  await expect(page.locator('#dlg')).toContainText('memo.csv');
});
test('座標のない建物も、リンクの番号から正しい場所にピンが立つ', async ({ page, context }) => {
  const errors = await start(page, context), asked = await geo(context);
  // 番号は Google の S2 ライブラリで、この緯度経度から作ったもの
  const known = [[36.0846, 140.0782, '60220bbfa3c5a54b'], [-33.8568, 151.2153, '6b12ae669072a21f'], [40.6892, -74.0445, '89c25088d6fe3dd9'], [51.5007, -0.1246, '487604c43f1045c3'], [-22.9519, -43.2105, '997fd59ac76099'], [78.2232, 15.6267, '459c5328c003c583']];
  const got = await page.evaluate(k => k.map(x => Places.cell(`https://www.google.com/maps/place/x/data=!4m2!3m1!1s0x${x[2]}:0x5`)), known);
  known.forEach(([a, b], i) => { expect(got[i][0]).toBeCloseTo(a, 6); expect(got[i][1]).toBeCloseTo(b, 6); });
  expect(await page.evaluate(() => ['0x0:0x5', '0x6022000000000000:0x5', '0x1:0x5'].map(x => Places.cell('https://www.google.com/maps/place/x/data=!4m2!3m1!1s' + x)))).toEqual([null, null, null]);
  const csv = 'Title,Note,URL,Tags,Comment\n,,,,\n〒300-0000 茨城県見本市見本町１−２,綺麗な家,https://www.google.com/maps/place/a/data=!4m2!3m1!1s0x60220bbfa3c5a54b:0x51,,\n蔵のある家,,https://www.google.com/maps/place/b/data=!4m2!3m1!1s0x60220bb8d8ecc621:0x52,,\n';
  await page.locator('[data-tab=sum]').click(); await page.locator('[data-go=gsavehow]').click(); await page.locator('#gsave').setInputFiles({ name: '空き家.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.locator('#gok').click(); await expect(page.locator('#dlgT')).toHaveText('2か所を取り込みました'); await expect(page.locator('#dlg')).not.toContainText('位置を確かめてください');
  const h = await by(page); expect(h['茨城県見本市見本町１−２']).toMatchObject({ lat: 36.0846, lng: 140.0782, note: '綺麗な家' }); expect(h['茨城県見本市見本町１−２'].about).toBeUndefined(); expect(h['蔵のある家'].lat).toBeCloseTo(36.0822, 6);
  expect(asked).toEqual([]); expect(errors).toEqual([]);
});
test('前に「位置なし」で取り込んだ家は、開くだけでピンが立つ。自分で刺したピンは動かない', async ({ page, context }) => {
  await start(page, context); const u = 'https://www.google.com/maps/place/a/data=!4m2!3m1!1s0x60220bbfa3c5a54b:0x51', base = { status: '見つけた', made: 1, visits: [{ id: 'v1', date: '2026-12-01', memo: '話を聞いた' }], photos: [], checks: [], damage: {}, gmap: u };
  await page.evaluate(async b => { await Store.put('houses', 'h-ga', { ...b, addr: '位置なしの家' }); await Store.put('houses', 'h-gb', { ...b, addr: 'だいたいの家', lat: 36.1, lng: 140.1, about: true }); await Store.put('houses', 'h-gc', { ...b, addr: '自分で刺した家', lat: 36.0801, lng: 140.0701 }); await Store.put('houses', 'h-gd', { ...b, addr: '手がかりのない家', gmap: 'https://maps.google.com/?cid=5' }); }, base);
  await page.reload(); await expect(page.locator('#toast')).toHaveText('2軒のピンを、Googleマップの場所に刺しました');
  const h = await by(page); for (const n of ['位置なしの家', 'だいたいの家']) { expect(h[n]).toMatchObject({ lat: 36.0846, lng: 140.0782, visits: base.visits }); expect(h[n].about).toBeUndefined(); }
  expect([h['自分で刺した家'].lat, h['自分で刺した家'].lng]).toEqual([36.0801, 140.0701]); expect(h['手がかりのない家'].lat).toBeUndefined();
  await page.reload(); await page.waitForTimeout(400); expect(await by(page)).toEqual(h);
});

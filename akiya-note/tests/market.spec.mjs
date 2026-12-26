import { test, expect } from '@playwright/test';
import { start, addHouse, rows, saveFile, HOME } from './helpers.mjs';
const DATA = new URL('./data/', import.meta.url).pathname, open = { 'access-control-allow-origin': '*' };
const file = (name, text) => ({ name, mimeType: '', buffer: Buffer.from(text) });
const PAGE = `中古一戸建て 見本町一丁目\n価格\t980万円\n所在地\t茨城県見本市見本町一丁目2-3 [ ■周辺環境 ]\n間取り\t4DK\n土地面積\t210.5㎡（63.67坪）\n建物面積\t96.05㎡\n築年月\t1978年5月\nhttps://example.com/chukoikkodate/123/`;
// 住所→場所のサービスの代わり。家のすぐ北100mを返す
const geo = (context, title = '茨城県見本市見本町一丁目２番３号', dy = .0009) => context.route('https://msearch.gsi.go.jp/**', r => r.fulfill({ json: title ? [{ geometry: { coordinates: [HOME.longitude, HOME.latitude + dy], type: 'Point' }, type: 'Feature', properties: { addressCode: '', title } }] : [], headers: open }));
const M = page => page.evaluate(async () => ({ sales: await Market.all('sales'), deals: await Market.all('deals') }));
const done = page => expect(page.locator('#dlg')).toBeHidden();

test('掲載ページの文章から、価格・住所・広さを拾う', async ({ page, context }) => {
  await start(page, context);
  const g = t => page.evaluate(x => Market.guess(x), t);
  expect(await g(PAGE)).toEqual({ price: '980', url: 'https://example.com/chukoikkodate/123/', addr: '茨城県見本市見本町一丁目2-3', land: '210.5', bldg: '96.05', built: '1978', plan: '4DK', kind: '戸建て' });
  expect(await g('販売価格\n1億2,500万円\n所在地：東京都世田谷区見本1-2\n敷地面積 120.11m2')).toMatchObject({ price: '12500', addr: '東京都世田谷区見本1-2', land: '120.11' });
  expect(await g('売地 価格 350万円 千葉県見本市緑町12 土地面積：1,320平米')).toMatchObject({ price: '350', land: '1320', kind: '土地' });
  expect(await g('こんにちは')).toEqual({});
  expect(await page.evaluate(() => ['見本町一丁目', '大字川上', '緑ヶ丘', '南１条西五丁目', '日本橋小網町', '本町二十三丁目'].map(Market.town))).toEqual(['見本町', '川上', '緑ケ丘', '南1条西', '日本橋小網町', '本町']);
});

test('売り物件を貼り付けて登録すると、地図に値札が出て、近い家にも並ぶ', async ({ page, context }) => {
  const errors = await start(page, context); await geo(context);
  await addHouse(page, '調べている家');
  await page.locator('[data-tab=sum]').click();
  await page.locator('#saleBox [data-go=addsale]').click();
  await page.locator('#f-paste').fill(PAGE);
  await expect(page.locator('#pasteT')).toContainText('価格'); await expect(page.locator('#f-price')).toHaveValue('980');
  await page.locator('#ok').click(); await done(page);
  await expect(page.locator('.tag')).toContainText('980万円');
  const [s] = Object.values((await M(page)).sales); expect(s).toMatchObject({ price: '980', about: false, state: '売出中' }); expect(s.paste).toBeUndefined();
  await page.reload(); await page.locator('[data-tab=list]').click(); await page.locator('.house').click();
  await expect(page.locator('#s-market')).toContainText('500m以内に1件'); await expect(page.locator('#s-market .sale')).toContainText(/\d+m/);
  await page.locator('#s-market .sale').click(); await page.locator('[data-go=saleend]').click(); await done(page);
  await expect(page.locator('#s-market')).toContainText('500m以内に0件');
  await page.locator('[data-go=back]').click(); await page.locator('[data-tab=map]').click(); await expect(page.locator('.tag')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('売り物件に近づくと1回だけ知らせる', async ({ page, context }) => {
  await start(page, context); await geo(context, undefined, .0027);
  await page.locator('#meB').click(); await expect(page.locator('.me')).toBeVisible();
  await page.evaluate(([a, b]) => Market.put('sales', 's-1', { addr: '近くの売家', price: '500', lat: a + .0027, lng: b, state: '売出中', made: 1, upd: 1 }), [HOME.latitude, HOME.longitude]);
  await page.reload(); await expect(page.locator('.me')).toBeVisible();
  await expect(page.locator('#nearSale')).toBeHidden();
  await context.setGeolocation({ ...HOME, latitude: HOME.latitude + .0018 });
  await expect(page.locator('#nearSale')).toContainText('近くの売家'); await expect(page.locator('#nearSale')).toContainText('500万円');
  await page.locator('[data-go=nearx]').click(); await expect(page.locator('#nearSale')).toBeHidden();
  await context.setGeolocation({ ...HOME, latitude: HOME.latitude + .0019 }); await page.waitForTimeout(400);
  await expect(page.locator('#nearSale')).toBeHidden();
});

test('住所から場所がわからないときは、地図で合わせて登録する', async ({ page, context }) => {
  await start(page, context); await geo(context, null);
  await page.locator('[data-tab=sum]').click(); await page.locator('#saleBox [data-go=addsale]').click();
  await page.locator('#f-addr').fill('場所のわからない家'); await page.locator('#f-price').fill('３００万円'); await page.locator('#ok').click();
  await page.locator('#placeOk').click();
  await expect(page.locator('.tag')).toContainText('300万円');
  expect(Object.values((await M(page)).sales)[0]).toMatchObject({ addr: '場所のわからない家', about: false });
});

for (const name of ['deals-sjis.csv', 'deals.zip']) test('国土交通省の価格データを読み、町の成約価格を出す：' + name, async ({ page, context }) => {
  const errors = await start(page, context); await geo(context, '茨城県見本市見本町');
  await addHouse(page, '相場を見る家');
  await page.locator('[data-tab=list]').click(); await page.locator('.house').click();
  await page.locator('#s-market [data-go=dealhow]').click();
  await page.locator('#deal').setInputFiles(DATA + name);
  await expect(page.locator('#dlg')).toContainText('茨城県見本市'); await expect(page.locator('#dlg')).toContainText('69件'); await page.locator('[data-go=close]').click();
  const s = page.locator('#s-market');
  // 成約4件（800・1000・1200・2100万円）の真ん中は1100万円。2019年の9900万円は古いので入れない
  await expect(s.locator('.kpi div').nth(1)).toContainText('1,100万円'); await expect(s.locator('.kpi div').nth(1)).toContainText('4件');
  // 築30年以上は 650・800・1000・1200万円の真ん中
  await expect(s.locator('.kpi div').first()).toContainText('900万円'); await expect(s.locator('.kpi div').nth(2)).toContainText('万円/坪');
  await expect(s.locator('tbody tr').first()).toContainText('800万円'); await expect(s).toContainText('戦前'); await expect(s).not.toContainText('9,900');
  await page.locator('#s-market [data-go=moredeals]').click(); await expect(s.locator('tbody tr')).toHaveCount(7);
  await page.reload(); await expect(s.locator('.kpi div').first()).toContainText('900万円');
  // 今いる場所の相場
  await page.locator('[data-go=back]').click(); await page.locator('[data-tab=map]').click(); await page.locator('[data-go=area]').click();
  await expect(page.locator('#dlg')).toContainText('見本町一丁目の相場'); await expect(page.locator('#dlg')).toContainText('1,100万円');
  expect(decodeURIComponent(await page.locator('#dlg a', { hasText: 'SUUMO' }).getAttribute('href'))).toContain('茨城県見本市見本町一丁目');
  expect(errors).toEqual([]);
});

test('同じデータを入れ直しても増えず、違うファイルは断る。受け渡しにも入る', async ({ page, context, browser, baseURL }) => {
  await start(page, context); await geo(context);
  await page.locator('[data-tab=sum]').click();
  for (let i = 0; i < 2; i++) { await page.locator('#dealBox [data-go=dealhow]').click(); await page.locator('#deal').setInputFiles(DATA + 'deals-sjis.csv'); await expect(page.locator('#dlg')).toContainText('69件'); await page.locator('[data-go=close]').click(); }
  expect((await M(page)).deals['08220'].rows).toHaveLength(69);
  await page.locator('#dealBox [data-go=dealhow]').click(); await page.locator('#deal').setInputFiles(file('memo.csv', 'a,b\n1,2')); await expect(page.locator('#dlg')).toContainText('memo.csv'); await page.locator('[data-go=close]').click();
  await page.locator('#saleBox [data-go=addsale]').click(); await page.locator('#f-paste').fill(PAGE); await page.locator('#ok').click(); await done(page); await page.locator('[data-tab=sum]').click();
  const f = await saveFile(page, 'exportlite'), pc = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 }, locale: 'ja-JP' }), q = await pc.newPage(); await start(q, pc);
  await q.locator('[data-tab=sum]').click(); await q.locator('#restore').setInputFiles(f); await expect(q.locator('#dlg')).toContainText('売り物件1件、成約価格1市町村'); await q.locator('#dlg [data-go=close]').click();
  expect(await M(q)).toEqual(await M(page));
  // 片方で消した売り物件は、確かめてから消す
  await q.locator('#sales .sale').click(); await q.locator('[data-go=saledel]').click(); await q.locator('[data-go=saledel]').click(); await expect(q.locator('#sales .sale')).toHaveCount(0);
  const f2 = await saveFile(q, 'exportlite'); await page.locator('#restore').setInputFiles(f2); await expect(page.locator('#dlg')).toContainText('消した売り物件が1件'); await page.locator('[data-go=dropgone]').click(); await expect(page.locator('#sales .sale')).toHaveCount(0);
  // 消した側に古い控えを入れても戻らない
  await q.locator('#restore').setInputFiles(f); await expect(q.locator('#dlg')).toBeVisible(); expect(Object.keys((await M(q)).sales)).toHaveLength(0);
  await pc.close();
});

import { test, expect } from '@playwright/test';
import { start, addHouse, rows, png, mockArea, HOME } from './helpers.mjs';
const openHouse = async page => { await page.locator('[data-tab=list]').click(); await page.locator('.house').first().click(); };

test('物件の情報を入れると残り、評価の目安が出る', async ({ page, context }) => {
  const errors = await start(page, context);
  await addHouse(page, '情報の家');
  await openHouse(page);
  await page.locator('[data-form=info]').click();
  await page.locator('#f-kind').selectOption('戸建て');
  await page.locator('#f-built').fill('昭和53');
  await page.locator('#f-land').fill('２００');
  await page.locator('#f-rosenka').fill('25');
  await page.locator('#ok').click();
  await expect(page.locator('#dlg')).toBeHidden();
  const s = page.locator('#s-info');
  await expect(s).toContainText('戸建て');
  await expect(s).toContainText('約60.5坪');
  await expect(s).toContainText('約500万円');
  await expect(s).toContainText('約625万円');
  await expect(s).toContainText('旧耐震');
  await page.reload();
  await expect(page.locator('#s-info')).toContainText('約500万円');
  expect(errors).toEqual([]);
});

test('年の書き方と計算', async ({ page, context }) => {
  await start(page, context);
  expect(await page.evaluate(() => ['1978', '昭和53年', 'S53', '平成元年', 'H1', '令和3', '', 'なぞ', '99999'].map(Calc.year))).toEqual([1978, 1978, 1978, 1989, 1989, 2021, null, null, null]);
  expect(await page.evaluate(() => Calc.notes({ hyoka: '300', bairitsu: '1.1' })[0][1])).toBe('約330万円');
  expect(await page.evaluate(() => Calc.notes({ land: 'abc', rosenka: '-5' }))).toEqual([]);
});

test('古い記録（新しい項目がない物）もそのまま開ける', async ({ page, context }) => {
  const errors = await start(page, context);
  await page.evaluate(() => Store.put('houses', 'h-old', { addr: '前からの家', status: '連絡中', made: 1, visits: [{ id: 'v1', date: '2026-12-01', result: '留守', memo: '' }], photos: [], checks: ['表札がない'], damage: { 屋根: '良い' } }));
  await page.reload();
  await openHouse(page);
  await expect(page.locator('.addr')).toContainText('前からの家');
  await expect(page.locator('.visit')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('近所の話を残し、直し、探せる', async ({ page, context }) => {
  await start(page, context);
  await addHouse(page, '話の家');
  await openHouse(page);
  await page.locator('#s-talks [data-form=talk]').click();
  await page.locator('#f-memo').fill('3年前から誰もいない。息子さんは隣の市');
  await page.locator('#f-from').selectOption('右隣');
  await page.locator('#f-key').check();
  await page.locator('#ok').click();
  await expect(page.locator('#dlg')).toBeHidden();
  await expect(page.locator('.talk')).toContainText('持ち主につながる話');
  await page.reload();
  await page.locator('.talk').click();
  await expect(page.locator('#f-from')).toHaveValue('右隣');
  await page.locator('#f-sure').selectOption('人から聞いた話');
  await page.locator('#ok').click();
  await expect(page.locator('#dlg')).toBeHidden();
  await expect(page.locator('.talk')).toContainText('人から聞いた話');
  await expect(page.locator('[data-go=back]')).toHaveText('地図へ戻る');
  await page.locator('[data-go=back]').click();
  await expect(page.locator('#mapv')).toBeVisible();
  await page.locator('[data-tab=list]').click();
  await page.locator('#q').fill('息子');
  await expect(page.locator('.house')).toHaveCount(1);
  await page.locator('#q').fill('いない言葉');
  await expect(page.locator('.house')).toHaveCount(0);
});

const at = (page, id, extra = {}) => page.evaluate(([i, h]) => Store.put('houses', i, h), [id, { addr: '調べる家', status: '見つけた', made: 1, visits: [], photos: [], checks: [], damage: {}, lat: HOME.latitude, lng: HOME.longitude, ...extra }]);
test('道の幅・標高・災害の区域を自動で調べて残す', async ({ page, context }) => {
  const errors = await start(page, context);
  await mockArea(context, { slide: [165, 0, 33] });
  await at(page, 'h-a');
  await page.reload();
  await openHouse(page);
  const s = page.locator('#s-area');
  await expect(s).toContainText('幅 3m未満');
  await expect(s).toContainText('ピンから約5m');
  await expect(s).toContainText('都道府県道');
  await expect(s).toContainText('25.3m');
  await expect(s).toContainText('0.5〜3mの想定');
  await expect(s).toContainText('土石流（特別警戒区域）');
  await expect.poll(async () => (await rows(page, 'houses'))['h-a'].area?.err).toEqual([]);
  await context.unroute('https://disaportaldata.gsi.go.jp/**');
  await page.reload();
  await expect(s).toContainText('0.5〜3mの想定');
  expect(errors).toEqual([]);
});

test('周辺データが取れないときは「色なし」と言わず、取れなかったと出す', async ({ page, context }) => {
  await start(page, context);
  await context.route('https://cyberjapandata2.gsi.go.jp/**', r => r.fulfill({ json: { elevation: 8 }, headers: { 'access-control-allow-origin': '*' } }));
  await at(page, 'h-a');
  await page.reload();
  await openHouse(page);
  const s = page.locator('#s-area');
  await expect(s).toContainText('標高');
  await expect(s).toContainText('洪水');
  await expect(s).toContainText('取れませんでした');
  await expect(s.locator('dl')).not.toContainText('色なし');
});

test('やることを足して、終わった印を付けられる', async ({ page, context }) => {
  await start(page, context);
  await addHouse(page, 'やることの家');
  await openHouse(page);
  await page.locator('[data-toadd="登記を調べる"]').click();
  await page.locator('#s-todo [data-form=todo]').click();
  await page.locator('#f-t').fill('井戸を見る');
  await page.locator('#ok').click();
  await expect(page.locator('#dlg')).toBeHidden();
  await page.locator('[data-todo]').first().click();
  await expect(page.locator('[data-todo]').first()).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-go=back]').click();
  await expect(page.locator('.house')).toContainText('やること 1');
});

test('近い順に並べ替えられる', async ({ page, context }) => {
  await start(page, context);
  await at(page, 'h-far', { addr: '遠い家', made: 9, lat: HOME.latitude + .02 });
  await at(page, 'h-near', { addr: '近い家', made: 1, lat: HOME.latitude + .002 });
  await page.reload();
  await page.locator('#meB').click();
  await expect(page.locator('.me')).toBeVisible();
  await page.locator('[data-tab=list]').click();
  await expect(page.locator('.house').first()).toContainText('遠い家');
  await page.locator('#sort').selectOption('near');
  await expect(page.locator('.house').first()).toContainText('近い家');
  await expect(page.locator('.house').first()).toContainText('220m');
});

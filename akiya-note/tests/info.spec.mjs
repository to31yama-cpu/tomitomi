import { test, expect } from '@playwright/test';
import { start, addHouse, rows, png } from './helpers.mjs';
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

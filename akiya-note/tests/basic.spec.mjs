import { test, expect } from '@playwright/test';
import { saveFile, seePhotos, start, addHouse, walk, rows, png } from './helpers.mjs';
const photo = { name: 'a.png', mimeType: 'image/png', buffer: png(60, 40, [200, 40, 40]) };

test('ピンを刺すと町名が入り、保存して開き直しても残る', async ({ page, context }) => {
  const errors = await start(page, context);
  await addHouse(page, '見本町一丁目 角の家');
  await expect(page.locator('.pin')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.pin')).toHaveCount(1);
  await page.locator('[data-tab=list]').click();
  await expect(page.locator('.house')).toContainText('見本町一丁目 角の家');
  expect(errors).toEqual([]);
});

test('写真を付けて、開き直しても残る', async ({ page, context }) => {
  await start(page, context);
  await addHouse(page);
  await page.locator('[data-tab=list]').click();
  await page.locator('.house').click();
  await page.locator('#photo').setInputFiles(photo);
  await seePhotos(page, 1);
  await page.reload();
  await seePhotos(page, 1);
  expect(await page.locator('.photos img').first().evaluate(async i => { await i.decode(); return i.naturalWidth; })).toBe(60);
});

test('道の記録を始めて止めると、一覧に距離が出て線が残る', async ({ page, context }) => {
  await start(page, context);
  await page.locator('#recB').click();
  await page.locator('[data-go=recapp]').click();
  await expect(page.locator('#recT')).toContainText('0.00km');
  await walk(page, context, 10);
  await expect(page.locator('#recT')).toContainText('0.20km');
  await page.locator('#recB').click();
  await expect(page.locator('#map path[stroke="#d4331a"]')).toHaveCount(1);
  await page.locator('[data-tab=walk]').click();
  await expect(page.locator('.track')).toHaveCount(1);
  await expect(page.locator('.track')).toContainText('0.2km');
  await page.reload();
  await expect(page.locator('.track')).toHaveCount(1);
});

test('今日・30日・すべての道を切り替えられる', async ({ page, context }) => {
  await start(page, context);
  await page.evaluate(async () => {
    const day = 864e5, mk = (id, ago, x) => { const s = Date.now() - ago * day; return Store.put('tracks', id, { id, start: s, end: s + 6e4, pts: [0, 1, 2].map(i => [36.0835 + i * .0003, 140.0766 + x, s + i * 1e4]) }); };
    await mk('t1', 0, 0); await mk('t2', 10, .001); await mk('t3', 60, .002);
  });
  await page.reload();
  const line = page.locator('#map path[stroke="#d4331a"], #map path[stroke="#1a5fd0"]');
  await page.evaluate(() => MapView.focus({ lat: 36.0838, lng: 140.0776 }, 'x'));
  await expect(line).toHaveCount(1);
  await page.locator('#roads').selectOption('month'); await expect(line).toHaveCount(2);
  await page.locator('#roads').selectOption('all'); await expect(line).toHaveCount(3);
  await page.locator('#roads').selectOption('none'); await expect(line).toHaveCount(0);
});

test('位置情報を断っても、理由を出して使い続けられる', async ({ page, context }) => {
  const errors = await start(page, context, { geo: false });
  await page.locator('#meB').click();
  await expect(page.getByText('位置情報が許可されていません').first()).toBeVisible();
  await addHouse(page, '手で合わせた家');
  await expect(page.locator('.pin')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('電波がなくても開けて、記録が見える', async ({ page, context }) => {
  await start(page, context);
  await addHouse(page, '圏外の家');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 1));
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await page.locator('[data-tab=list]').click();
  await expect(page.locator('.house')).toContainText('圏外の家');
});

test('控えを書き出し、消したあとに戻せる', async ({ page, context }) => {
  await start(page, context);
  await addHouse(page, '控えの家');
  await page.locator('[data-tab=list]').click();
  await page.locator('.house').click();
  await page.locator('#photo').setInputFiles(photo);
  await seePhotos(page, 1);
  await page.locator('[data-go=back]').click();
  await page.locator('[data-tab=sum]').click();
  const file = await saveFile(page);
  await page.locator('[data-tab=list]').click();
  await page.locator('.house').click();
  await page.locator('[data-form=del]').click();
  await page.locator('#ok').click();
  await expect(page.locator('#detail')).toBeHidden();
  await expect.poll(async () => Object.keys(await rows(page, 'photos')).length).toBe(0);
  await page.locator('[data-tab=sum]').click();
  await page.locator('#restore').setInputFiles(file);
  await expect(page.locator('#dlg')).toContainText('前に消した家1軒');
  expect(Object.keys(await rows(page, 'houses'))).toHaveLength(0);
  await page.locator('[data-go=back2]').click();
  await page.locator('[data-tab=list]').click();
  await expect(page.locator('.house')).toContainText('控えの家');
  expect(Object.keys(await rows(page, 'photos'))).toHaveLength(1);
});

test('先に決めた予定は、訪問を記録しても黙って消えない', async ({ page, context }) => {
  await start(page, context);
  await addHouse(page, '予定のある家');
  await page.locator('[data-tab=list]').click();
  await page.locator('.house').click();
  await page.locator('[data-form=next]').click();
  await page.locator('#f-nextDate').fill('2099-01-15');
  await page.locator('#ok').click();
  await expect(page.locator('#dlg')).toBeHidden();
  await page.locator('#act').click();
  await page.locator('#f-memo').fill('様子を見ただけ');
  await page.locator('#ok').click();
  await expect(page.locator('#dlg')).toBeHidden();
  await expect(page.locator('.next')).toContainText('1/15');
});

test('時刻のない古い控えを読み込んでも、今ある記録は上書きしない', async ({ page, context }) => {
  await start(page, context);
  await page.evaluate(async () => {
    await Store.put('houses', 'h-a', { addr: '今の住所', status: '見つけた', visits: [], photos: [] });
    await Store.put('tracks', 't1', { id: 't1', start: 1, end: 2, pts: [[36, 140, 1], [36.001, 140, 2], [36.002, 140, 3]] });
  });
  await page.reload();
  await page.locator('[data-tab=sum]').click();
  const old = { app: 'akiya-note', v: 1, houses: { 'h-a': { addr: '古い住所' }, 'h-b': { addr: '足りない家', visits: 'x' }, '<img>': { addr: 'x' } }, tracks: { t1: { id: 't1', start: 1, pts: [] } }, photos: {} };
  await page.locator('#restore').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(old)) });
  await page.locator('#dlg [data-go=close]').click();
  await page.locator('[data-tab=list]').click();
  await expect(page.locator('.house')).toHaveCount(2);
  const h = await rows(page, 'houses');
  expect(h['h-a'].addr).toBe('今の住所');
  expect(h['h-b'].visits).toEqual([]);
  expect((await rows(page, 'tracks')).t1.pts).toHaveLength(3);
});

test('入力の途中で閉じても、続きから書ける', async ({ page, context }) => {
  await start(page, context);
  await page.locator('[data-go=pin]').click();
  await page.locator('#placeOk').click();
  await expect(page.locator('#f-addr')).toHaveValue('見本町一丁目');
  await page.locator('#f-note').fill('柿の木が目印');
  await page.reload();
  await expect(page.locator('#f-note')).toHaveValue('柿の木が目印');
  await page.locator('#ok').click();
  await expect(page.locator('#dlg')).toBeHidden();
  await expect(page.locator('.pin')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.pin')).toHaveCount(1);
  await expect(page.locator('#dlg')).toBeHidden();
});

test('広い地図のままピンを決めようとしたら、1回止める', async ({ page, context }) => {
  await start(page, context);
  await page.evaluate(() => MapView.look([36.2, 138.2]));
  await page.evaluate(() => localStorage.setItem('view', '[36.2,138.2,6]'));
  await page.reload();
  await page.locator('[data-go=pin]').click();
  await page.locator('#placeOk').click();
  await expect(page.locator('#toast')).toContainText('地図を大きくして');
  await expect(page.locator('#dlg')).toBeHidden();
  await page.locator('#placeOk').click();
  await expect(page.locator('#dlg')).toBeVisible();
});

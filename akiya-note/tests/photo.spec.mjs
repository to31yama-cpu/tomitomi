import { test, expect } from '@playwright/test';
import { start, addHouse, rows, png, HOME } from './helpers.mjs';
const photo = n => ({ name: n + '.png', mimeType: 'image/png', buffer: png(60, 40, [20, 90, 160]) });

test('先に写真を撮り、今いる場所の新しい家として登録する', async ({ page, context }) => {
  const errors = await start(page, context);
  await page.locator('#meB').click();
  await expect(page.locator('.me')).toBeVisible();
  await page.locator('#shot').setInputFiles([photo('a')]);
  await page.locator('[data-shot=new]').click();
  await expect(page.locator('#f-addr')).toHaveValue('見本町一丁目');
  await expect(page.locator('#dlg')).toContainText('写真1枚も一緒に');
  await page.locator('#ok').click();
  await expect(page.locator('.photos img[src]')).toHaveCount(1);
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
  await expect(page.locator('.photos img[src]')).toHaveCount(1);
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
  await expect(page.locator('#f-addr')).toHaveValue('見本町一丁目');
  await page.locator('#ok').click();
  await expect(page.locator('.photos img[src]')).toHaveCount(1);
});

import { test, expect } from '@playwright/test';
import { start, rows, rh, redDots } from './helpers.mjs';
const pt = (i, t) => `<trkpt lat="${36.0835 + i * 0.0002}" lon="140.0766"><ele>20</ele>${t ? `<time>${new Date(Date.UTC(2026, 11, 20, 1, 0, i * 20)).toISOString()}</time>` : ''}</trkpt>`;
const gpx = (t = true, n = 11) => `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="x" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>${Array.from({ length: n }, (_, i) => pt(i, t)).join('')}</trkseg></trk></gpx>`;
const file = (name, s) => ({ name, mimeType: 'application/gpx+xml', buffer: Buffer.from(s) });

test('GPXの道を足せて、同じ物は2回入らず、地図にも出る', async ({ page, context }) => {
  const errors = await start(page, context);
  await page.locator('[data-tab=walk]').click();
  await page.locator('#gpx').setInputFiles(file('a.gpx', gpx()));
  await expect(page.locator('#dlgT')).toContainText('12/20');
  await page.locator('[data-go=close]').click();
  await expect(page.locator('.track')).toHaveCount(1);
  await expect(page.locator('.track')).toContainText('10:00');
  await expect(page.locator('.track')).toContainText('0.2km');
  await page.locator('#gpx').setInputFiles(file('a.gpx', gpx()));
  await expect(page.locator('#dlg')).toContainText('もう入っている');
  await page.locator('[data-go=close]').click();
  expect(Object.keys(await rows(page, 'tracks'))).toHaveLength(1);
  await page.reload();
  await page.locator('.track').click();
  await page.locator('[data-go=seetrack]').click();
  await expect(page.locator('#trackNow')).toContainText('0.2km');
  await expect(page.locator('.goal')).toHaveCount(2);
  expect(await redDots(page)).toBeGreaterThan(1500); // 線が本当に見えている
  expect(errors).toEqual([]);
});

test('時刻のないGPXも足せて、違うファイルは断る', async ({ page, context }) => {
  await start(page, context);
  await page.locator('[data-tab=walk]').click();
  await page.locator('#gpx').setInputFiles([file('b.gpx', gpx(false)), file('memo.txt', 'これは道ではない')]);
  await expect(page.locator('#dlg')).toContainText('1本取り込みました');
  await expect(page.locator('#dlg')).toContainText('memo.txt');
  await page.locator('[data-go=close]').click();
  await expect(page.locator('.track')).toHaveCount(1);
});

test('ルートヒストリーで続きを録って取り直すと、同じ道が伸び、付けた名前は残る', async ({ page, context }) => {
  await start(page, context);
  const pts = Array.from({ length: 40 }, (_, i) => ({ lat: 36.0835 + i * 1e-4, lon: 140.0766, t: Date.UTC(2026, 11, 20, 1, 0, i * 9) }));
  await page.locator('[data-tab=walk]').click();
  await page.locator('#gpx').setInputFiles(file('a.gpx', rh([pts.slice(0, 20)])));
  await page.locator('#f-name').fill('緑町の東側');
  await page.locator('#ok').click();
  await expect(page.locator('#dlg')).toBeHidden();
  await page.locator('#gpx').setInputFiles(file('b.gpx', rh([pts], { name: '自動の名前' })));
  await expect(page.locator('#toast')).toContainText('続き');
  await page.locator('[data-go=close]').click();
  await expect(page.locator('.track')).toHaveCount(1);
  await expect(page.locator('.track')).toContainText('緑町の東側');
  await expect(page.locator('.track')).toContainText('0.4km');
});

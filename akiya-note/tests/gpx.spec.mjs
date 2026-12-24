import { test, expect } from '@playwright/test';
import { start, rows } from './helpers.mjs';
const pt = (i, t) => `<trkpt lat="${36.0835 + i * 0.0002}" lon="140.0766"><ele>20</ele>${t ? `<time>${new Date(Date.UTC(2026, 11, 20, 1, 0, i * 20)).toISOString()}</time>` : ''}</trkpt>`;
const gpx = (t = true, n = 11) => `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="x" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>${Array.from({ length: n }, (_, i) => pt(i, t)).join('')}</trkseg></trk></gpx>`;
const file = (name, s) => ({ name, mimeType: 'application/gpx+xml', buffer: Buffer.from(s) });

test('GPXの道を足せて、同じ物は2回入らず、地図にも出る', async ({ page, context }) => {
  const errors = await start(page, context);
  await page.locator('[data-tab=list]').click();
  await page.locator('#gpx').setInputFiles(file('a.gpx', gpx()));
  await expect(page.locator('.track')).toHaveCount(1);
  await expect(page.locator('.track')).toContainText('12/20');
  await expect(page.locator('.track')).toContainText('10:00');
  await expect(page.locator('.track')).toContainText('0.2km');
  await page.locator('#gpx').setInputFiles(file('a.gpx', gpx()));
  await expect(page.locator('#toast')).toContainText('もう入っています');
  expect(Object.keys(await rows(page, 'tracks'))).toHaveLength(1);
  await page.reload();
  await page.locator('[data-tab=map]').click();
  await page.locator('#roads').selectOption('all');
  await expect(page.locator('#map path[stroke="#1a5fd0"], #map path[stroke="#d4331a"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('時刻のないGPXも足せて、違うファイルは断る', async ({ page, context }) => {
  await start(page, context);
  await page.locator('[data-tab=list]').click();
  await page.locator('#gpx').setInputFiles([file('b.gpx', gpx(false)), file('memo.txt', 'これは道ではない')]);
  await expect(page.locator('#toast')).toContainText('1本');
  await expect(page.locator('#toast')).toContainText('1件は読めませんでした');
  await expect(page.locator('.track')).toHaveCount(1);
});

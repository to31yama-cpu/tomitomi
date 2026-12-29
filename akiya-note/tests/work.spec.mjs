import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { start, addHouse, rows, HOME, saveFile } from './helpers.mjs';
const done = page => expect(page.locator('#dlg')).toBeHidden(), one = async page => Object.values(await rows(page, 'houses'))[0];
const openHouse = async (page, name) => { await addHouse(page, name); await page.locator('[data-tab=list]').click(); await page.locator('.house', { hasText: name }).click(); };
const day = (page, n) => page.evaluate(n => { const d = new Date(); d.setDate(d.getDate() + n); return Stats.day(d); }, n);

test('仲介手数料と収支の計算が正しい', async ({ page, context }) => {
  await start(page, context);
  // 報酬の決まりの早見表と同じ額になること（200万→11万、300万→15.4万、400万→19.8万、500万→23.1万、800万→33万、1000万→39.6万）
  expect(await page.evaluate(() => [2, 3, 4, 5, 8, 10].map(x => Work.fee(x * 1e6)))).toEqual([[110000, 330000], [154000, 330000], [198000, 330000], [231000, 330000], [330000, 330000], [396000, null]].map(([normal, special]) => ({ normal, special })));
  const d = await page.evaluate(() => Work.deal({ buy: '300', fix: '179', costp: '7', rent: '5', vac: '10', run: '20', sell: '700', sellp: '4' }));
  expect(d.all).toBeCloseTo(500); expect(d.gross).toBeCloseTo(20); expect(d.net).toBeCloseTo(8.64); expect(d.back).toBeCloseTo(11.574, 2); expect(d.gain).toBeCloseTo(172);
  expect(await page.evaluate(() => Work.deal({}))).toEqual({ all: 0, cost: 0 });
});
test('回る順番は、いちばん短い回り方とほぼ同じになる', async ({ page, context }) => {
  await start(page, context);
  const r = await page.evaluate(() => { const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * 1000; let s = 5; const R = () => (s = s * 16807 % 2147483647) / 2147483647, bad = [];
    for (let k = 0; k < 30; k++) { const from = { lat: R(), lng: R() }, p = Array.from({ length: 7 }, (_, i) => ({ i, lat: R(), lng: R() })), o = Work.order(from, p, far); let best = 1e9; const go = (a, rest, n) => { if (n >= best) return; if (!rest.length) { best = n; return; } rest.forEach((x, i) => go(x, rest.filter((_, j) => j !== i), n + far([a.lat, a.lng], [x.lat, x.lng]) / 1000)); }; go(from, p, 0); if (new Set(o.list.map(x => x.i)).size !== 7) throw 0; bad.push(o.km / best); } return [Math.max(...bad), bad.reduce((a, b) => a + b) / 30]; });
  expect(r[0]).toBeLessThan(1.2); expect(r[1]).toBeLessThan(1.04);
});
test('連絡を記録し、断られたら以後は回る予定と手紙から外れる', async ({ page, context }) => {
  const errors = await start(page, context); await openHouse(page, '連絡する家');
  await page.locator('[data-form=contact]').click(); await page.locator('#f-got').selectOption('出なかった'); await page.locator('#f-after').selectOption('3'); await page.locator('#ok').click(); await done(page);
  expect((await one(page))).toMatchObject({ nextDate: await day(page, 3), nextWhat: '連絡' });
  await page.locator('[data-form=contact]').click(); await page.locator('#f-got').selectOption('断られた'); await page.locator('#ok').click(); await done(page);
  await expect(page.locator('.stop')).toBeVisible(); await expect(page.locator('[data-go=letter]')).toHaveCount(0); expect(await one(page)).toMatchObject({ stop: true, nextDate: '' }); expect((await one(page)).contacts).toHaveLength(2);
  await page.locator('[data-go=back]').click(); await page.locator('[data-go=plan]').click(); await expect(page.locator('.pl')).toHaveCount(0); expect(errors).toEqual([]);
});
test('差出人を入れて手紙を作り、送った記録と確認の予定が入る', async ({ page, context }) => {
  const errors = await start(page, context); await openHouse(page, '手紙の家');
  await page.locator('[data-go=letter]').click(); await page.locator('[data-me=co]').fill('見本不動産'); await page.locator('[data-me=name]').fill('見本 花子'); await page.locator('[data-go=meok]').click();
  await expect(page.locator('#letT')).toHaveValue(/見本不動産の見本 花子と申します[\s\S]*手紙の家/); await page.locator('[data-lk=again]').click(); await expect(page.locator('#letT')).toHaveValue(/あらためて/);
  await page.locator('[data-go=lsent]').click(); await done(page);
  const h = await one(page); expect(h).toMatchObject({ status: '連絡中', nextDate: await day(page, 14) }); expect(h.contacts[0]).toMatchObject({ how: '手紙・はがき', result: '送った' }); expect(errors).toEqual([]);
});
test('予定をカレンダーのファイルにする', async ({ page, context }) => {
  await start(page, context); await openHouse(page, '予定の家,角;地'); await page.locator('#s-next [data-form=next]').click(); const d = await day(page, 5); await page.locator('#f-nextDate').fill(d); await page.locator('#ok').click(); await done(page);
  const [f] = await Promise.all([page.waitForEvent('download'), page.locator('[data-go=cal]').click()]), t = fs.readFileSync(await f.path(), 'utf8');
  expect(f.suggestedFilename()).toMatch(/\.ics$/); expect(t).toContain('DTSTART;VALUE=DATE:' + d.replace(/-/g, '')); expect(t.replace(/\r\n /g, '')).toContain('SUMMARY:訪問　予定の家\\,角\\;地'); expect(t).toContain('TRIGGER:PT8H');
  expect(t.split('\r\n').every(l => Buffer.byteLength(l) <= 75)).toBe(true); expect(t.match(/BEGIN:VEVENT/g)).toHaveLength(1);
});
test('タグ・まとめて変える・見込み・地図の絞り込みが一覧とつながる', async ({ page, context }) => {
  const errors = await start(page, context);
  await page.evaluate(([a, b]) => Promise.all(['甲の家', '乙の家', '丙の家'].map((n, i) => Store.put('houses', 'h-' + i, { addr: n, status: '見つけた', made: Date.now() - i * 40 * 864e5, lat: a + i * .001, lng: b, visits: [], photos: [], info: i === 1 ? { want: '売りたい' } : {}, phone: i === 1 ? '000' : '', owner: i === 1 ? '見本' : '' }))), [HOME.latitude, HOME.longitude]); await page.reload();
  await page.locator('[data-tab=list]').click(); await page.locator('[data-f="30日動きなし"]').click(); await expect(page.locator('.house')).toHaveCount(2); await page.locator('[data-f="見込み高"]').click(); await expect(page.locator('.house')).toHaveText(/乙の家/);
  await page.locator('[data-f="すべて"]').click(); await page.locator('#sort').selectOption('hope'); await expect(page.locator('.house').first()).toContainText('乙の家');
  await page.locator('[data-go=bulk]').click(); await page.locator('.bk', { hasText: '甲' }).click(); await page.locator('.bk', { hasText: '丙' }).click(); await page.locator('#b-st').selectOption('連絡中'); await page.locator('#b-t').fill('Aルート'); await page.locator('#bok').click(); await done(page);
  const h = await rows(page, 'houses'); expect([h['h-0'].status, h['h-1'].status, h['h-2'].status]).toEqual(['連絡中', '見つけた', '連絡中']); expect(h['h-0'].tags).toEqual(['Aルート']); expect(h['h-1'].tags).toBeUndefined();
  await page.locator('[data-f="#Aルート"]').click(); await expect(page.locator('.house')).toHaveCount(2);
  await page.locator('[data-tab=map]').click(); await expect(page.locator('.pin')).toHaveCount(3); await page.locator('#pinF').selectOption('#Aルート'); await expect(page.locator('.pin')).toHaveCount(2);
  await page.locator('[data-tab=list]').click(); await page.locator('[data-go=plan]').click(); await page.locator('.pl', { hasText: '甲' }).click(); await page.locator('.pl', { hasText: '丙' }).click(); await expect(page.locator('.plan li')).toHaveCount(2); await expect(page.locator('#planO .go')).toHaveAttribute('href', /maps\/dir\/\/36\.08/);
  expect(errors).toEqual([]);
});
test('収支の入力と目標が残り、連絡とタグは両方の端末の分が合わさる', async ({ page, context, browser, baseURL }) => {
  await start(page, context); await openHouse(page, '収支の家'); await page.locator('#s-calc [data-form=calc]').click(); await page.locator('#f-buy').fill('500'); await expect(page.locator('#calcOut')).toContainText('231,000円'); await expect(page.locator('#calcOut')).toContainText('330,000円'); await page.locator('#ok').click(); await done(page);
  await page.locator('[data-go=back]').click(); await page.locator('[data-tab=sum]').click(); await page.locator('[data-go=goal]').click(); await page.locator('[data-goal=found]').fill('4'); await page.locator('[data-go=goalok]').click(); await expect(page.locator('#goals')).toContainText('25%');
  const pc = await browser.newContext({ baseURL, viewport: { width: 1300, height: 850 }, locale: 'ja-JP' }), q = await pc.newPage(); await start(q, pc);
  const move = async (a, b) => { await a.locator('[data-tab=sum]').click(); const f = await saveFile(a, 'exportlite'); await b.locator('[data-tab=sum]').click(); await b.locator('#restore').setInputFiles(f); await b.locator('#dlg [data-go=close]').click(); };
  await move(page, q); await expect(q.locator('#goals')).toContainText('25%');
  for (const [p, m] of [[page, 'スマホから'], [q, 'パソコンから']]) { await p.locator('[data-tab=list]').click(); await p.locator('.house').click(); await p.locator('[data-form=contact]').click(); await p.locator('#f-memo').fill(m); await p.locator('#ok').click(); await done(p); await p.locator('[data-go=back]').click(); }
  await move(q, page); const h = await one(page); expect(h.contacts.map(c => c.memo).sort()).toEqual(['スマホから', 'パソコンから'].sort()); expect(h.calc.buy).toBe('500'); await pc.close();
});

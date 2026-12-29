// 半日ぶんの仕事を通しでなぞる：スマホで歩く→家を登録→情報を入力→道を取り込む→パソコンで見直す→スマホへ戻す
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { start, mockArea, rows, rh, redDots, saveFile, seePhotos, png, HOME } from './helpers.mjs';
const T0 = Date.parse('2026-12-26T09:00:00+09:00'), MY = 111195, MX = MY * Math.cos(HOME.latitude * Math.PI / 180);
const at = ([x, y]) => ({ latitude: HOME.latitude + y / MY, longitude: HOME.longitude + x / MX, accuracy: 6 });
// 歩く道（m、東と北）。角で曲がりながら住宅街を1周する
const ROAD = [[0, 0], [0, 180], [120, 180], [120, 60], [260, 60], [260, 240], [400, 240], [400, -80], [180, -80], [180, -160], [0, -160], [0, 0]];
const leg = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const LONG = ROAD.reduce((n, p, i) => i ? n + leg(ROAD[i - 1], p) : 0, 0);
const spotAt = m => { for (let i = 1; i < ROAD.length; i++) { const l = leg(ROAD[i - 1], ROAD[i]); if (m <= l) return ROAD[i - 1].map((v, k) => v + (ROAD[i][k] - v) * m / l); m -= l; } return ROAD.at(-1); };
// 毎回同じ揺れになる乱数
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
// 家は道から北か東へ少し入った所
const HOUSES = [
  { m: 100, off: [12, 0], addr: '見本町一丁目5　青い屋根の家', info: { kind: '戸建て', built: '昭和53', land: '210', price: '380' }, talk: ['右隣', '3年前から空いている。息子さんは隣の市にいる'], result: '近所で聞いた', after: '7' },
  { m: 700, off: [0, 14], addr: '見本町一丁目12　角の平屋', info: { kind: '戸建て', built: '1968', land: '165' }, talk: ['左隣', '雨の日に一度だけ車が来ていた'], result: '手紙を入れた', after: '14' },
  { m: 1500, off: [-11, 0], addr: '見本町一丁目23　蔵のある家', info: { kind: '戸建て', built: '平成元年', land: '320', price: '600' }, talk: null, result: '話せた', after: '30', owner: ['見本 太郎', '000-0000-0000'] }];
// ルートヒストリーと同じ録り方：約3秒ごと、5m動いたら1点。誤差は数m。家の前で10分立ち止まる
function record(seed = 7) {
  const r = rnd(seed), g = () => (r() + r() + r() + r() - 2) * 4.5, pts = []; let t = T0, m = 0, ex = 0, ey = 0, last = null; const stop = HOUSES.map(h => h.m);
  while (m < LONG) {
    m = Math.min(LONG, m + 1.2 * 3); t += 3000; ex = ex * .93 + g() * .3; ey = ey * .93 + g() * .3;
    if (stop.length && m >= stop[0]) { stop.shift(); t += 600e3; }
    const [x, y] = spotAt(m), q = [x + ex, y + ey]; if (last && leg(last, q) < 5 && m < LONG) continue; last = q;
    const a = at(q); pts.push({ lat: a.latitude, lon: a.longitude, t, ele: 25.3 });
  }
  return pts;
}
const file = (name, text) => ({ name, mimeType: '', buffer: Buffer.from(text) });
const done = page => expect(page.locator('#dlg')).toBeHidden();
const setTime = (page, m, min) => page.clock.setSystemTime(Math.round(T0 + m / 1.2 * 1000 + min * 6e4));

test('通し：歩く→家を登録→情報を入力→道を取り込む→パソコンで見直す→スマホへ戻す', async ({ page, context, browser, baseURL }, info) => {
  test.setTimeout(120000); page.setDefaultTimeout(9000);
  const shot = (p, n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
  await mockArea(context); await page.clock.setSystemTime(T0);
  const errors = await start(page, context); await mockArea(context);

  // 1. 歩き始める。録るのはルートヒストリー、このアプリは写真と物件だけ
  await page.locator('#recB').click(); await page.locator('[data-go=howwalk]').click();
  await expect(page.locator('#how')).toContainText('開始');
  await page.locator('[data-tab=map]').click(); await page.locator('#meB').click();

  // 2. 3軒を、その場で写真から登録して情報を入れる
  for (const [i, h] of HOUSES.entries()) {
    await setTime(page, h.m, i * 10);
    const p = spotAt(h.m), me = at([p[0] + h.off[0], p[1] + h.off[1]]); await context.setGeolocation(me);
    await page.locator('[data-tab=map]').click();
    await expect.poll(() => page.evaluate(() => MapView.here()?.[0])).toBeCloseTo(me.latitude, 5);
    const pic = c => ({ name: 'a.png', mimeType: 'image/png', buffer: png(80, 60, c) });
    await page.locator('#shot').setInputFiles(pic([90, 140, 190]));
    await page.locator('[data-shot=new]').click();
    await seePhotos(page, 1);
    await expect(page.locator('h1.addr')).toContainText('見本町一丁目');
    await page.locator('.fixad').click(); await page.locator('#f-addr').fill(h.addr);
    await page.locator('#ok').click(); await done(page);
    await page.locator('#photo').setInputFiles(pic([150, 150, 140]));
    await seePhotos(page, 2);
    await page.locator('#s-info [data-form=info]').click();
    for (const [k, v] of Object.entries(h.info)) { const f = page.locator('#f-' + k); k === 'kind' ? await f.selectOption(v) : await f.fill(v); }
    if (i === 2) { // 入力の途中でiPhoneがアプリを閉じても、続きから書ける
      await page.reload(); await expect(page.locator('#f-land')).toHaveValue(h.info.land); }
    await page.locator('#ok').click(); await done(page);
    if (h.talk) { await page.locator('#bar [data-form=talk]').click(); await page.locator('#f-from').selectOption(h.talk[0]); await page.locator('#f-memo').fill(h.talk[1]); if (!i) await page.locator('#f-key').check(); await page.locator('#ok').click(); await done(page); }
    if (h.owner) { await page.locator('[data-form=owner]').click(); await page.locator('#f-owner').fill(h.owner[0]); await page.locator('#f-phone').fill(h.owner[1]); await page.locator('#ok').click(); await done(page); }
    await page.locator('#act').click(); await page.locator('#f-result').selectOption(h.result); await page.locator('#f-after').selectOption(h.after); await page.locator('#ok').click(); await done(page);
    await expect(page.locator('#s-area')).toContainText('25.3', { timeout: 10000 });
    await shot(page, `1-house${i}`);
    await page.locator('[data-go=back]').click();
  }

  // 3. 歩き終わり、ルートヒストリーのファイルを取り込む
  const pts = record(); await page.clock.setSystemTime(pts.at(-1).t + 3 * 6e4);
  await page.locator('[data-tab=walk]').click();
  await page.locator('#gpx').setInputFiles(file('20261226.gpx', rh([pts], { name: '見本町', id: '12' })));
  await expect(page.locator('#dlg')).toContainText('近くの家　3軒');
  await expect(page.locator('#dlg').getByText('この日に登録')).toHaveCount(3);
  await shot(page, '2-import');
  // 長さと道筋を、本当に歩いた道と比べる
  const [t] = Object.values(await rows(page, 'tracks')), km = await page.evaluate(t => MapView.km(t), t);
  const off = t.pts.map(p => { const q = [(p[1] - HOME.longitude) * MX, (p[0] - HOME.latitude) * MY]; return Math.min(...ROAD.slice(1).map((b, i) => { const a = ROAD[i], l = leg(a, b), k = Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l / l)); return Math.hypot(q[0] - a[0] - k * (b[0] - a[0]), q[1] - a[1] - k * (b[1] - a[1])); })); });
  const ends = [pts[0], pts.at(-1)], saved = [t.pts[0], t.pts.at(-1)];
  info.annotations.push({ type: '道', description: `正解${(LONG / 1000).toFixed(3)}km・記録${km.toFixed(3)}km・点${t.pts.length}・ずれ平均${(off.reduce((a, b) => a + b) / off.length).toFixed(1)}m・最大${Math.max(...off).toFixed(1)}m・線の数${t.brk.length + 1}` });
  console.log(info.annotations.at(-1).description);
  expect(Math.abs(km * 1000 / LONG - 1)).toBeLessThan(.08); expect(Math.max(...off)).toBeLessThan(15); expect(t.brk).toEqual([]);
  ends.forEach((e, i) => { expect(saved[i][0]).toBeCloseTo(e.lat, 5); expect(saved[i][1]).toBeCloseTo(e.lon, 5); expect(saved[i][2]).toBe(e.t); });
  // 途中で立ち止まっても、道は1本のまま地図に見える
  await page.locator('[data-go=seetrack]').click();
  await expect(page.locator('.goal')).toHaveCount(2); expect(await redDots(page)).toBeGreaterThan(3000);
  await expect(page.locator('.pin')).toHaveCount(3); await shot(page, '3-map');
  await page.reload(); await page.locator('[data-tab=walk]').click(); await expect(page.locator('.track')).toHaveCount(1);
  await page.locator('[data-tab=sum]').click();
  await page.locator('[data-per="1"]').click();
  await expect(page.locator('#kpi')).toContainText('見つけた家3軒'); await expect(page.locator('#kpi')).toContainText('訪問3回');
  const day = await page.locator('#dayText').inputValue();
  for (const s of ['12/26', ...HOUSES.map(h => h.addr), '息子さんは隣の市', (km).toFixed(1) + 'km']) expect(day).toContain(s);
  await shot(page, '4-sum');
  const f1 = await saveFile(page);

  // 4. パソコンで読み込む。中身が1文字も違わないこと
  const pc = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: false }), q = await pc.newPage();
  await q.clock.setSystemTime(pts.at(-1).t + 60 * 6e4); const e2 = await start(q, pc, { geo: false }); await mockArea(pc);
  await q.locator('[data-tab=sum]').click(); await q.locator('#restore').setInputFiles(f1);
  await expect(q.locator('#dlg')).toContainText('新しい家3軒'); await expect(q.locator('#dlg')).toContainText('写真6枚');
  const same = async () => { for (const s of ['houses', 'tracks']) expect(await rows(q, s)).toEqual(await rows(page, s)); };
  await same(); await q.locator('#dlg [data-go=close]').click();
  const size = p => p.evaluate(async () => { const o = {}; for (const [k, b] of Object.entries(await Store.all('photos'))) o[k] = b.size; return o; });
  expect(await size(q)).toEqual(await size(page));
  await expect(q.locator('#table tbody tr')).toHaveCount(3); await shot(q, '5-pc-sum');
  await q.locator('[data-col="7"]').click(); await q.locator('[data-col="7"]').click();
  const lands = await q.locator('#table tbody td:nth-child(8)').allTextContents(); expect([...lands].sort((a, b) => a - b)).toEqual(['165', '210', '320']); expect(['320', '165']).toContain(lands[0]);
  const [d] = await Promise.all([q.waitForEvent('download'), q.locator('[data-csv=houses]').click()]);
  const csv = fs.readFileSync(await d.path(), 'utf8'); expect(csv.charCodeAt(0)).toBe(0xfeff); expect(csv.trim().split('\r\n')).toHaveLength(4); for (const h of HOUSES) expect(csv).toContain(h.addr);
  // 5. パソコンで直す。そのあいだにスマホでも別の項目を足す
  await q.locator('#table [data-id]', { hasText: '角の平屋' }).click();
  await q.locator('#s-info [data-form=info]').click(); await q.locator('#f-rosenka').fill('24'); await q.locator('#ok').click(); await done(q);
  await q.locator('[data-form=owner]').click(); await q.locator('#f-owner').fill('調べた 花子'); await q.locator('#ok').click(); await done(q);
  await shot(q, '6-pc-house');
  await page.clock.setSystemTime(pts.at(-1).t + 70 * 6e4);
  await page.locator('[data-tab=list]').click(); await page.locator('.house', { hasText: '角の平屋' }).click();
  await page.locator('#bar [data-form=talk]').click(); await page.locator('#f-memo').fill('スマホで足した話'); await page.locator('#ok').click(); await done(page); await page.locator('[data-go=back]').click();
  await q.locator('[data-tab=walk]').click(); await q.locator('.track').click(); await q.locator('#f-name').fill('見本町を1周'); await q.locator('#ok').click(); await done(q);
  await q.locator('[data-tab=sum]').click(); const f2 = await saveFile(q, 'exportlite');

  // 6. スマホへ戻す。両方の直しが残り、写真も消えない
  await page.locator('[data-tab=sum]').click(); await page.locator('#restore').setInputFiles(f2);
  await expect(page.locator('#dlg')).toContainText('更新した家1軒'); await page.locator('#dlg [data-go=close]').click();
  const h = Object.values(await rows(page, 'houses')).find(x => x.addr.includes('角の平屋'));
  expect(h.info).toMatchObject({ rosenka: '24', land: '165' }); expect(h.owner).toBe('調べた 花子'); expect(h.talks).toHaveLength(2); expect(h.photos).toHaveLength(2);
  expect(Object.values(await rows(page, 'tracks'))[0].name).toBe('見本町を1周'); expect(Object.keys(await size(page))).toHaveLength(6);
  expect([...errors, ...e2]).toEqual([]); await pc.close();
});
test('消した家は、もう一方の端末から戻ってこない', async ({ page, context }) => {
  await start(page, context); const h = { addr: '前の家', status: '見つけた', made: 1000, visits: [], photos: [], checks: [], damage: {}, info: {}, talks: [], todos: [] };
  await page.evaluate(h => Promise.all([Store.put('houses', 'h-x1', h), Store.put('houses', 'h-x2', { ...h, addr: '残る家' })]), h); await page.reload();
  await page.locator('[data-tab=sum]').click();
  await page.locator('#restore').setInputFiles(file('a.json', JSON.stringify({ app: 'akiya-note', v: 1, gone: { 'h-x1': Date.now() }, houses: {} })));
  await expect(page.locator('#dlg')).toContainText('消した家が1軒'); expect(Object.keys(await rows(page, 'houses'))).toHaveLength(2);
  await page.locator('[data-go=dropgone]').click(); await expect.poll(async () => Object.keys(await rows(page, 'houses'))).toEqual(['h-x2']);
});
test('車で回った道・一時停止・時刻が夜をまたぐ道も、1本で入る', async ({ page, context }) => {
  await start(page, context); await page.locator('[data-tab=walk]').click();
  const s = Date.parse('2026-12-20T23:40:00+09:00'), pt = (m, sec) => { const a = at([m, 0]); return { lat: a.latitude, lon: a.longitude, t: s + sec * 1000 }; };
  const car = Array.from({ length: 60 }, (_, i) => pt(i * 330, i * 30)), a = car.slice(0, 30), b = car.slice(30).map(p => ({ ...p, t: p.t + 900e3 }));
  await page.locator('#gpx').setInputFiles(file('car.gpx', rh([a, b])));
  await expect(page.locator('#dlgT')).toContainText('12/20'); const [t] = Object.values(await rows(page, 'tracks'));
  expect(await page.evaluate(t => MapView.km(t), t)).toBeGreaterThan(18.5); expect(t.pts).toHaveLength(60);
});
test('読めない記録があるときは、黙って飛ばさずに知らせる', async ({ page, context }) => {
  await start(page, context); await page.locator('[data-tab=sum]').click();
  const h = { addr: '良い家', status: '見つけた', made: 1 };
  await page.locator('#restore').setInputFiles(file('a.json', JSON.stringify({ app: 'akiya-note', v: 1, houses: { 'h-a.b': h, 'h-bad': { made: 1 } }, tracks: { 't1': { pts: [[1]] } } })));
  await expect(page.locator('#dlg')).toContainText('新しい家1軒'); await expect(page.locator('#dlg')).toContainText('読めなかった記録が2件');
});

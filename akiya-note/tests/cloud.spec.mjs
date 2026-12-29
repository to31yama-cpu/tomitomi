// 自動でそろえる。GitHubは、同じ動き（番号の食い違いは断る・空の置き場所は409）をするにせ物に差し替える
import { test, expect } from '@playwright/test';
import crypto from 'node:crypto';
import { start, addHouse, rows, png, mock, HOME } from './helpers.mjs';
const TOK = 'github_pat_' + 'A1b2C3d4E5'.repeat(6);
export function hub({ priv = true, exists = true } = {}) {
  const g = { files: new Map(), blobs: new Map(), puts: [], calls: 0, down: false, token: TOK, slow: 0, race: null };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, Authorization, Content-Type, X-GitHub-Api-Version, Accept', 'access-control-allow-methods': 'GET,PUT', 'access-control-expose-headers': '*, Retry-After, X-RateLimit-Remaining' };
  g.attach = context => context.route('https://api.github.com/**', async r => {
    const q = r.request(), p = decodeURIComponent(new URL(q.url()).pathname), j = (status, json, headers = {}) => r.fulfill({ status, json, headers: { ...cors, ...headers } });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); if (g.down) return r.abort(); g.calls++;
    if (g.limit) { g.limit--; return j(403, { message: 'secondary rate limit' }, { 'retry-after': '1' }); }
    if (q.headers().authorization !== 'Bearer ' + g.token) return j(401, {});
    if (p === '/user') return j(200, { login: 'mihon' }); if (!exists) return j(404, {});
    if (p === '/repos/mihon/akiya-note-data') return j(200, { private: priv, default_branch: 'main', permissions: { push: true } });
    if (p.endsWith('/git/trees/main')) return g.files.size ? j(200, { tree: [...g.files].map(([path, sha]) => ({ type: 'blob', path, sha })) }) : j(409, { message: 'Git Repository is empty.' });
    let m; if (m = /\/git\/blobs\/(\w+)$/.exec(p)) return r.fulfill({ status: 200, body: g.blobs.get(m[1]), headers: cors });
    if ((m = /\/contents\/(.+)$/.exec(p)) && q.method() === 'PUT') {
      const b = JSON.parse(q.postData()); if (g.race) { const f = g.race; g.race = null; await f(); }
      if ((g.files.get(m[1]) || undefined) !== b.sha) return j(b.sha ? 409 : 422, {});
      const buf = Buffer.from(b.content, 'base64'), sha = crypto.createHash('sha1').update(buf).digest('hex'); g.files.set(m[1], sha); g.blobs.set(sha, buf); g.puts.push(m[1]); return j(200, { content: { sha } });
    }
    return j(404, {});
  });
  return g;
}
const now = page => page.evaluate(async () => { await Cloud.sync(); await Cloud.sync(); return Cloud.state; });
const names = async page => Object.values(await rows(page, 'houses')).map(h => h.addr).sort();
async function first(page, context, g) {
  const errors = await start(page, context); await g.attach(context);
  await page.locator('[data-tab=sum]').click(); await page.locator('[data-cl=new]').click(); await page.locator('#clTok').fill(TOK); await page.locator('[data-cl=newok]').click();
  await expect(page.locator('#dlg')).toBeHidden(); await expect(page.locator('#cloudT')).toContainText('にそろえました'); await page.locator('[data-tab=map]').click(); return errors;
}
async function second(browser, baseURL, page, g) {
  const code = await page.evaluate(() => Cloud.pack()), c = await browser.newContext({ baseURL, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' }), p = await c.newPage(), errors = await start(p, c); await g.attach(c);
  await p.locator('[data-tab=sum]').click(); await p.locator('[data-cl=join]').click(); await p.locator('#dlg summary').click(); await p.locator('#clCode').fill(code); await p.locator('[data-cl=joinok]').click(); await expect(p.locator('#dlg')).toBeHidden(); await p.locator('[data-tab=map]').click(); return { c, p, errors, code };
}

test('パソコンで入れた家と写真が、何も押さなくてもスマホに入る。GitHubに置く中身は読めない', async ({ page, context, browser, baseURL }) => {
  test.setTimeout(60000); const g = hub(); const errors = await start(page, context); await addHouse(page, '角の空き家'); await g.attach(context);
  await page.locator('[data-tab=sum]').click(); await page.locator('[data-cl=new]').click(); await page.locator('#clTok').fill(TOK); await page.locator('[data-cl=newok]').click(); await expect(page.locator('#cloudT')).toContainText('にそろえました');
  const s = await second(browser, baseURL, page, g); await expect.poll(() => names(s.p)).toEqual(['角の空き家']);
  // パソコン：写真とメモを足す。押すのは「保存する」だけ
  await page.locator('[data-tab=list]').click(); await page.locator('.house').first().click(); await page.locator('#shot2').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png(60, 40, [200, 80, 60]) }); await expect(page.locator('#toast')).toContainText('写真を1枚保存しました');
  await expect.poll(() => g.puts.filter(x => x.startsWith('p/')).length, { timeout: 15000 }).toBe(1);
  await s.p.evaluate(() => Cloud.sync()); await expect.poll(async () => Object.keys(await rows(s.p, 'photos')).length).toBe(1);
  const size = p => p.evaluate(async () => { const [k] = await Store.keys('photos'), b = await Store.get('photos', k); return [k, b.size, b.type, [...new Uint8Array(await b.arrayBuffer())].slice(0, 40).join()]; }); expect(await size(s.p)).toEqual(await size(page));
  // スマホ：直した分がパソコンに戻る（待つだけ）
  await s.p.locator('[data-tab=list]').click(); await s.p.locator('.house').first().click(); await s.p.locator('#detail [data-st="連絡中"], #detail [data-s="連絡中"]').first().click();
  await expect.poll(async () => { await page.evaluate(() => Cloud.sync()); return Object.values(await rows(page, 'houses'))[0].status; }, { timeout: 15000 }).toBe('連絡中');
  for (const b of g.blobs.values()) { expect(b.subarray(0, 4).toString()).toBe('AKN1'); expect(b.includes(Buffer.from('空き家'))).toBe(false); expect(b.includes(Buffer.from('PNG'))).toBe(false); }
  expect(await page.evaluate(() => JSON.stringify([localStorage.cloud, 1]).includes('github_pat_'))).toBe(true); expect([...errors, ...s.errors]).toEqual([]); await s.c.close();
});
test('同時に別々の所を直しても両方残り、変わりがなければ送り合わない', async ({ page, context, browser, baseURL }) => {
  test.setTimeout(60000); const g = hub(); await first(page, context, g); await addHouse(page, 'もとの家'); await now(page); const s = await second(browser, baseURL, page, g); await expect.poll(() => names(s.p)).toEqual(['もとの家']);
  const id = Object.keys(await rows(page, 'houses'))[0];
  await page.evaluate(i => save(i, { note: 'パソコンのメモ', photos: [] , tags: ['角地', 'A']}), id); await s.p.evaluate(i => save(i, { owner: '見本さん', visits: [{ id: 'v9', date: '2026-12-29', result: '留守' }] }), id);
  // 片方が送る直前に、もう片方が先に送る（番号が食い違って断られる）
  g.race = () => now(s.p); await now(page); await now(s.p); await now(page);
  for (const p of [page, s.p]) { const h = (await rows(p, 'houses'))[id]; expect(h).toMatchObject({ note: 'パソコンのメモ', owner: '見本さん', tags: ['角地', 'A'] }); expect(h.visits).toHaveLength(1); }
  await page.waitForTimeout(3500); for (const p of [page, s.p, page, s.p]) await now(p); const n = g.puts.length; for (let i = 0; i < 4; i++) for (const p of [page, s.p]) { await p.evaluate(() => Cloud.poke()); await now(p); } expect(g.puts.length).toBe(n); await s.c.close();
});
test('消した家・道・売り物件は、もう1台でも消え、戻ってこない', async ({ page, context, browser, baseURL }) => {
  test.setTimeout(60000); const g = hub(); await first(page, context, g); await addHouse(page, '残す家'); await addHouse(page, '消す家');
  await page.evaluate(async () => { const t = Date.now() - 9e6; await Store.put('tracks', 'tx1', { id: 'tx1', start: t, end: t + 6e4, pts: [[36.08, 140.07, t], [36.081, 140.07, t + 6e4]] }); await Market.put('sales', 's-1', { addr: '見本の売り物件', price: '500', state: '販売中', upd: Date.now() }); }); await page.reload(); await now(page);
  const s = await second(browser, baseURL, page, g); await expect.poll(() => names(s.p)).toEqual(['残す家', '消す家'].sort()); expect(Object.keys(await rows(s.p, 'tracks'))).toEqual(['tx1']);
  const id = Object.entries(await rows(s.p, 'houses')).find(([, h]) => h.addr === '消す家')[0];
  await s.p.evaluate(async i => { await save(i, null); await MapView.drop('tx1'); markGone('tx1'); await Market.del('sales', 's-1'); markGone('s-1'); }, id); await now(s.p); await now(page); await now(s.p); await now(page);
  for (const p of [page, s.p]) { expect(await names(p)).toEqual(['残す家']); expect(Object.keys(await rows(p, 'tracks'))).toEqual([]); expect(await p.evaluate(async () => Object.keys(await Market.all('sales')))).toEqual([]); } await s.c.close();
});
test('入力の途中は合わせず、電波がなくても保存でき、つながったら送る', async ({ page, context, browser, baseURL }) => {
  test.setTimeout(60000); const g = hub(); await first(page, context, g); const s = await second(browser, baseURL, page, g);
  await page.locator('[data-go=pin]').click(); await page.locator('#placeOk').click(); await page.locator('#f-addr').fill('書きかけの家');
  await addHouse(s.p, 'スマホの家'); await now(s.p); await now(page); expect(await names(page)).toEqual([]); await expect(page.locator('#f-addr')).toHaveValue('書きかけの家');
  g.down = true; await page.locator('#ok').click(); await expect(page.locator('#dlg')).toBeHidden(); expect((await now(page)).t).toContain('電波がない'); expect(await names(page)).toEqual(['書きかけの家']);
  g.down = false; await page.evaluate(() => dispatchEvent(new Event('online'))); await now(page); await now(s.p); for (const p of [page, s.p]) expect(await names(p)).toEqual(['スマホの家', '書きかけの家'].sort()); await s.c.close();
});
test('公開の置き場所・違う鍵・知らないコードは断る。切っても記録は残る', async ({ page, context }) => {
  await page.setDefaultTimeout?.(8000); await start(page, context); await addHouse(page, '残る家'); let g = hub({ priv: false }); await g.attach(context); await page.locator('[data-tab=sum]').click();
  await page.locator('[data-cl=new]').click(); await page.locator('#clTok').fill('あいう'); await page.locator('[data-cl=newok]').click(); await expect(page.locator('#clE')).toContainText('github_pat_');
  await page.locator('#clTok').fill(TOK); await page.locator('[data-cl=newok]').click(); await expect(page.locator('#clE')).toContainText('公開になっています'); expect(g.puts).toEqual([]);
  await context.unroute('https://api.github.com/**'); g = hub({ exists: false }); await g.attach(context); await page.locator('[data-cl=newok]').click(); await expect(page.locator('#clE')).toContainText('見つかりません');
  await context.unroute('https://api.github.com/**'); g = hub(); await g.attach(context); await page.locator('[data-cl=newok]').click(); await expect(page.locator('#cloudT')).toContainText('にそろえました');
  g.limit = 1; await page.locator('[data-tab=map]').click(); await addHouse(page, '2軒目'); await expect.poll(() => g.puts.length, { timeout: 12000 }).toBeGreaterThan(1);
  g.token = 'x'; const st = await now(page); expect(st.bad).toBe(true); expect(st.t).toContain('鍵を作り直して');
  await page.locator('[data-tab=sum]').click(); await page.locator('[data-cl=off]').click(); await page.locator('[data-cl=off]').click(); expect(await names(page)).toEqual(['2軒目', '残る家'].sort()); expect(await page.evaluate(() => localStorage.cloud ?? null)).toBeNull();
  await page.locator('[data-cl=join]').click(); await page.locator('#dlg summary').click(); await page.locator('#clCode').fill('AKN1.abc'); await page.locator('[data-cl=joinok]').click(); await expect(page.locator('#clE')).toContainText('コードではありません');
});
test('画面のQRコードを写した写真からつなげる', async ({ page, context, browser, baseURL }) => {
  test.setTimeout(60000); const g = hub(); await first(page, context, g); await addHouse(page, 'QRの家'); await now(page); await page.locator('[data-tab=sum]').click(); await page.locator('[data-cl=show]').click(); await expect(page.locator('#qr svg')).toBeVisible();
  // 斜めに、少しぼけて、まわりも入った写真にする
  const shot = (await page.locator('#dlg').screenshot()).toString('base64'), photo = await page.evaluate(async b => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = 3024; c.height = 4032; const x = c.getContext('2d'); x.fillStyle = '#556'; x.fillRect(0, 0, 3024, 4032); x.translate(1512, 2016); x.rotate(.09); x.filter = 'blur(3px)'; const z = 2300 / i.width; x.drawImage(i, -1150, -i.height * z / 2, 2300, i.height * z); return c.toDataURL('image/jpeg', .7).split(',')[1]; }, shot);
  const c = await browser.newContext({ baseURL, locale: 'ja-JP' }), p = await c.newPage(); await start(p, c); await g.attach(c); await p.locator('[data-tab=sum]').click(); await p.locator('[data-cl=join]').click();
  await p.locator('#clQr').setInputFiles({ name: 'q.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo, 'base64') }); await expect(p.locator('#dlg')).toBeHidden({ timeout: 20000 }); await expect.poll(() => names(p)).toEqual(['QRの家']); await c.close();
});

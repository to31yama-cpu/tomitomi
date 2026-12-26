import { test, expect } from '@playwright/test';
import { start, rh } from './helpers.mjs';
const ev = (page, f, a) => page.evaluate(f, a);

test('ルートヒストリーの2種類の書き出しは、同じ道として1本に数える', async ({ page, context }) => {
  await start(page, context);
  const pts = Array.from({ length: 30 }, (_, i) => ({ lat: 36.08 + i * 1e-4, lon: 140.07, t: Date.UTC(2026, 11, 26, 1, 0, i * 9) }));
  const [a, b] = await ev(page, ([x, y]) => [Gpx.read(x), Gpx.read(y)], [rh([pts]), rh([pts], { name: '朝の回り', id: '42' })]);
  expect(a[0].id).toBe(b[0].id);
  expect(b[0].name).toBe('朝の回り');
  expect(b[0].src).toBe('ルートヒストリー');
});

test('点の間が2分あいた徒歩も、時速60kmの車も、線が切れない', async ({ page, context }) => {
  await start(page, context);
  const t0 = Date.UTC(2026, 11, 26, 1);
  const walk = Array.from({ length: 10 }, (_, i) => ({ lat: 36.08 + i * 0.00137, lon: 140.07, t: t0 + i * 131e3 }));
  const car = Array.from({ length: 10 }, (_, i) => ({ lat: 36.08 + i * 0.0045, lon: 140.07, t: t0 + i * 30e3 }));
  const r = await ev(page, x => x.map(s => { const t = Gpx.read(s)[0]; return [t.brk.length, +MapView.km(t).toFixed(1)]; }), [rh([walk]), rh([car])]);
  expect(r).toEqual([[0, 1.4], [0, 4.5]]);
});

test('一時停止と長い中断は線をつながず、1点だけの飛びは外す', async ({ page, context }) => {
  await start(page, context);
  const t0 = Date.UTC(2026, 11, 26, 1), line = (n, la, t, lo = 140.07) => Array.from({ length: n }, (_, i) => ({ lat: la + i * 1e-4, lon: lo, t: t + i * 9e3 }));
  const one = line(20, 36.08, t0), two = line(20, 36.09, t0 + 4e6), jump = line(20, 36.08, t0); jump[10] = { ...jump[10], lon: 140.08 };
  const stop = [...line(10, 36.08, t0), ...line(10, 36.086, t0 + 15 * 6e4)];
  const r = await ev(page, x => x.map(s => { const t = Gpx.read(s)[0]; return [t.brk.length, +MapView.km(t).toFixed(2)]; }), [rh([one, two]), rh([jump]), rh([stop])]);
  expect(r[0]).toEqual([1, 0.42]); expect(r[1]).toEqual([0, 0.21]); expect(r[2]).toEqual([1, 0.2]);
});

test('スマホとパソコンで別々に直しても、両方の直しが残る', async ({ page, context }) => {
  await start(page, context);
  const r = await ev(page, () => {
    const base = Sync.stamp(undefined, { addr: 'A', status: '見つけた', made: 1, visits: [{ id: 'v1', date: '2026-12-01', result: '留守' }, { id: 'v2', date: '2026-12-02', result: '留守' }], photos: ['p1', 'p2'], checks: [], info: { land: '100', price: '300' } }, 10);
    const phone = Sync.stamp(Sync.stamp(base, { status: '連絡中' }, 20), { visits: [base.visits[1], { id: 'v3', date: '2026-12-03', result: '話せた' }] }, 21);
    const pc = Sync.stamp(Sync.stamp(base, { info: { land: '120', price: '300' } }, 30), { owner: '田中', photos: ['p2'] }, 31);
    const m = Sync.merge(phone, pc), n = Sync.merge(pc, phone);
    return { s: m.status, o: m.owner, land: m.info.land, v: m.visits.map(v => v.id), p: m.photos, both: Sync.same(m, n), again: Sync.same(Sync.merge(m, phone), m) };
  });
  expect(r).toEqual({ s: '連絡中', o: '田中', land: '120', v: ['v2', 'v3'], p: ['p2'], both: true, again: true });
});

test('集計とCSV', async ({ page, context }) => {
  await start(page, context);
  const r = await ev(page, () => {
    const at = new Date(2026, 11, 26, 14).getTime();
    const s = Stats.make({ a: { addr: '見本町1', town: '見本町', status: '連絡中', made: at, visits: [{ date: '2026-12-26', result: '話せた', at }, { date: '2026-12-26', result: '留守' }, { date: '2026-11-01', result: '留守' }], talks: [{ date: '2026-12-26', key: true }] } }, [{ start: at }], () => 1.5, '2026-12-20', '2026-12-26');
    return [s.km, s.found, s.visits, s.met, s.asked, s.week[6], s.hour[14], s.towns['見本町'].key, Stats.csv([['=1+1', '-5', 'a"b', 'x,y']])];
  });
  expect(r).toEqual([1.5, 1, 2, 1, 2, [2, 1], [1, 1], 1, '\uFEFF\'=1+1,-5,"a""b","x,y"\r\n']);
});

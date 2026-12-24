// ピンの場所のまわりを、公的な無料データで調べる
// 道路・標高：国土地理院　災害：ハザードマップポータルサイト
const Area = (() => {
  const Z = 16, EARTH = 40075016.686;
  const WIDTH = ['3m未満', '3〜5.5m', '5.5〜13m', '13〜19.5m', '19.5m以上'];
  const ROAD = ['国道', '都道府県道', '市区町村道など', '高速道路'];
  const GSI = 'https://cyberjapandata.gsi.go.jp/xyz/experimental_bvmap', HZ = 'https://disaportaldata.gsi.go.jp/raster';
  // 浸水の深さの色（国土交通省の標準の配色）
  const DEEP = [[[255, 255, 179], '0.3m未満'], [[247, 245, 169], '0.5m未満'], [[248, 225, 166], '0.5〜1m'], [[255, 216, 192], '0.5〜3m'] /* 津波など細かい凡例では1〜3m */, [[255, 183, 183], '3〜5m'], [[255, 145, 145], '5〜10m'], [[242, 133, 201], '10〜20m'], [[220, 122, 220], '20m以上']];
  const get = (u, ms = 12000) => fetch(u, { signal: AbortSignal.timeout(ms) });
  const pos = (lat, lng, z) => { const n = 2 ** z, r = lat * Math.PI / 180; return [(lng + 180) / 360 * n, (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n]; };
  function toLine(px, py, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l)) : 0;
    return Math.hypot(px - a.x - t * dx, py - a.y - t * dy);
  }
  // 近い道を、幅の区分つきで3本まで
  async function roads(lat, lng) {
    const [x, y] = pos(lat, lng, Z), m = EARTH * Math.cos(lat * Math.PI / 180) / 2 ** Z, e = 60 / m, tiles = new Set();
    for (const a of [-e, e]) for (const b of [-e, e]) tiles.add(Math.floor(x + a) + '/' + Math.floor(y + b));
    const found = [];
    for (const t of tiles) {
      const r = await get(`${GSI}/${Z}/${t}.pbf`);
      if (r.status === 404) continue;
      if (!r.ok) throw Error('road ' + r.status);
      const L = readTile(await r.arrayBuffer()).layers.road, [tx, ty] = t.split('/').map(Number);
      for (let i = 0; i < (L?.length || 0); i++) {
        const f = L.feature(i), p = f.properties, w = +(p.rnkWidth ?? NaN);
        if (f.type !== 2 || !(w >= 0 && w <= 4)) continue;
        const px = (x - tx) * f.extent, py = (y - ty) * f.extent;
        let d = Infinity;
        for (const s of f.loadGeometry()) for (let k = 1; k < s.length; k++) d = Math.min(d, toLine(px, py, s[k - 1], s[k]));
        d = Math.round(d / f.extent * m);
        if (d <= 60) found.push({ d, w, k: +(p.rdCtg ?? 6), real: +p.Width > 0 ? +p.Width : undefined });
      }
    }
    const out = [];
    for (const f of found.sort((a, b) => a.d - b.d)) if (!out.some(o => o.w === f.w && o.k === f.k) && out.length < 3) out.push(f);
    return out.map(f => ({ d: f.d, width: WIDTH[f.w], w: f.w, kind: ROAD[f.k] || '道路' }));
  }
  async function height(lat, lng) {
    const j = await (await get(`https://cyberjapandata2.gsi.go.jp/general/dem/scripts/getelevation.php?lon=${lng}&lat=${lat}&outtype=JSON`)).json();
    return Number.isFinite(+j.elevation) && j.elevation !== '' && j.elevation !== null ? +j.elevation : null;
  }
  // 色つきの地図から、その場所と20m以内の色を読む。{on:その場所の色, near:近くに色があるか}
  async function color(name, lat, lng) {
    const z = 17, [x, y] = pos(lat, lng, z), tx = Math.floor(x), ty = Math.floor(y);
    const r = await get(`${HZ}/${name}/${z}/${tx}/${ty}.png`);
    if (r.status === 404) return { on: null, near: false };
    if (!r.ok) throw Error(name + r.status);
    const im = await createImageBitmap(await r.blob()), c = document.createElement('canvas');
    c.width = im.width; c.height = im.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    const px = Math.floor((x - tx) * im.width), py = Math.floor((y - ty) * im.height), n = 20, d = g.getImageData(0, 0, im.width, im.height).data;
    const p = (a, b) => { const i = (b * im.width + a) * 4; return d[i + 3] > 20 ? [d[i], d[i + 1], d[i + 2]] : null; };
    let near = false;
    for (let b = Math.max(0, py - n); b <= Math.min(im.height - 1, py + n) && !near; b++) for (let a = Math.max(0, px - n); a <= Math.min(im.width - 1, px + n); a++) if (p(a, b)) { near = true; break; }
    return { on: p(px, py), near };
  }
  const deep = c => { let b = null, m = 1e9; for (const [q, t] of DEEP) { const d = Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]); if (d < m) { m = d; b = t; } } return m < 40 ? b : '深さは地図で確認'; };
  async function water(name, lat, lng) { const c = await color(name, lat, lng); return c.on ? { in: true, t: deep(c.on) } : { in: false, near: c.near }; }
  async function slide(lat, lng) {
    const r = { in: false, near: false, t: '' };
    for (const [n, t] of [['05_dosekiryukeikaikuiki', '土石流'], ['05_kyukeishakeikaikuiki', 'がけ崩れ'], ['05_jisuberikeikaikuiki', '地すべり']]) {
      const c = await color(n, lat, lng);
      if (c.on) { const red = c.on[0] > 120 && c.on[1] < 100; r.in = true; r.t += (r.t ? '・' : '') + t + (red ? '（特別警戒区域）' : '（警戒区域）'); }
      r.near ||= c.near;
    }
    return r;
  }
  async function look(lat, lng) {
    const job = { roads: roads(lat, lng), elev: height(lat, lng), flood: water('01_flood_l2_shinsuishin_data', lat, lng), slide: slide(lat, lng), tsunami: water('04_tsunami_newlegend_data', lat, lng), tide: water('03_hightide_l2_shinsuishin_data', lat, lng) };
    const out = { at: Date.now(), lat, lng, err: [] };
    await Promise.all(Object.entries(job).map(async ([k, p]) => { try { out[k] = await p; } catch (e) { out.err.push(k); } }));
    return out;
  }
  return { look };
})();

// Googleマップの「保存した場所」を読む。Google データ エクスポート（Takeout）の Saved Places.json とリストごとのCSV、それらの入ったZIP
const Places = (() => {
  const flat = s => String(s ?? '').normalize('NFKC').trim(), str = s => typeof s === 'string' ? s.trim() : '';
  const ok = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 && !(Math.abs(a) < 1e-6 && Math.abs(b) < 1e-6);
  const N = '(-?\\d{1,3}\\.\\d+)', R = [new RegExp(`/maps/search/${N},\\s*${N}`), new RegExp(`[?&](?:q|query|ll|destination)=${N},\\s*${N}`), new RegExp(`!3d${N}!4d${N}`)];
  // リンクの中の座標。「@緯度,経度」は画面の真ん中で場所そのものではないので使わない
  function inUrl(u) { let s = u; try { s = decodeURIComponent(u.replace(/\+/g, ' ')); } catch {} for (const r of R) { const m = r.exec(s); if (m && ok(+m[1], +m[2])) return [+m[1], +m[2]]; } return null; }
  // 建物や店のリンクには座標がないが、場所の番号（0x…:0x…）の前半が位置を表している（S2という区画の番号）。戻すと地図のピンと数mの差
  const IJ = [[0, 1, 3, 2], [0, 2, 3, 1], [3, 2, 0, 1], [3, 1, 0, 2]], TURN = [1, 0, 0, 3];
  function cell(u) {
    const m = /0x([0-9a-f]{14,16}):0x[0-9a-f]+/i.exec(u); if (!m) return null; const id = BigInt('0x' + m[1]), face = Number(id >> 61n); if (face > 5 || !(id & 0x3fffffn)) return null;
    let o = face & 1, i = 0, j = 0; for (let k = 29n; k >= 0n; k--) { const p = Number(id >> (2n * k + 1n) & 3n), x = IJ[o][p]; i = i * 2 + (x >> 1); j = j * 2 + (x & 1); o ^= TURN[p]; }
    const uv = n => { const s = (n + .5) / 2 ** 30; return s >= .5 ? (4 * s * s - 1) / 3 : (1 - 4 * (1 - s) ** 2) / 3; }, a = uv(i), b = uv(j), [x, y, z] = [[1, a, b], [-a, 1, b], [-a, -b, 1], [-1, -b, -a], [b, -1, -a], [b, a, -1]][face], g = 180 / Math.PI;
    const p = [Math.atan2(z, Math.hypot(x, y)) * g, Math.atan2(y, x) * g]; return ok(...p) ? p : null;
  }
  // 36°01'26.0"N 139°59'37.7"E の形
  function dms(t) { const m = /(\d+)°(\d+)['′](\d+(?:\.\d+)?)["″]\s*([NS北南])[\s,]+(\d+)°(\d+)['′](\d+(?:\.\d+)?)["″]\s*([EW東西])/.exec(t); if (!m) return null; const f = (d, a, b, s) => (+d + a / 60 + b / 3600) * (/[SW南西]/.test(s) ? -1 : 1), p = [f(m[1], m[2], m[3], m[4]), f(m[5], m[6], m[7], m[8])]; return ok(...p) ? p : null; }
  // 同じ場所の目印。スターのファイルとリストのファイルで番号の書き方が違うのをそろえる
  function cid(u) { let m = /[?&]cid=(\d+)/.exec(u); if (m) return m[1]; m = /0x[0-9a-f]+:0x([0-9a-f]+)/i.exec(u); return m ? BigInt('0x' + m[1]).toString() : ''; }
  const hash = s => { let a = 0x811c9dc5, b = 0x1000193; for (const c of s) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 16777619) >>> 0; b = Math.imul(b ^ n, 2246822519) >>> 0; } return a.toString(36) + b.toString(36); };
  const addr = s => str(s).replace(/^日本[、,]?\s*/, '').replace(/^〒?\s*\d{3}-?\d{4}\s*/, '').replace(/[、,]\s*日本$/, '').trim();
  const looks = s => /^(?:.{2,3}[都道府県])?.{1,12}?[市区町村].*\d/.test(flat(s)) || /^.{2,3}[都道府県].{1,8}[市区町村]./.test(flat(s));
  const nameless = s => !s || /^(dropped pin|ドロップされたピン|指定した地点|置かれたピン|ピン)$/i.test(s) || !!dms(s) || /^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(s);
  function make({ name, a, note, url, p, date, list }) {
    name = str(name); a = addr(a); note = str(note); url = /^https?:\/\//.test(str(url)) ? str(url) : '';
    if (!p) p = inUrl(url) || dms(name) || (m => m && ok(+m[1], +m[2]) ? [+m[1], +m[2]] : null)(/^(-?\d+\.\d+),\s*(-?\d+\.\d+)$/.exec(name));
    let near = false; if (!p) { p = cell(url); near = !!p; }
    if (nameless(name)) name = '';
    if (!a && looks(addr(name))) { a = addr(name); name = ''; }
    if (!name && !a && !p && !url) return null;
    const c = cid(url), t = Date.parse(date);
    return { key: c || (p ? p.map(x => x.toFixed(6)).join() : url || name + a), name: name === a ? '' : name, addr: a, note, url, lat: p ? +p[0].toFixed(7) : null, lng: p ? +p[1].toFixed(7) : null, near, made: Number.isFinite(t) ? t : 0, list, japan: !p || (p[0] > 20 && p[0] < 46 && p[1] > 122 && p[1] < 154) };
  }
  function json(t, file) {
    const d = JSON.parse(t); if (d?.type !== 'FeatureCollection' || !Array.isArray(d.features)) return null;
    return d.features.map(f => {
      const q = f?.properties || {}, l = q.location || q.Location || {}, g = l['Geo Coordinates'] || l, c = f?.geometry?.coordinates || [], yx = [+c[1], +c[0]], alt = [+(g.Latitude ?? NaN), +(g.Longitude ?? NaN)];
      const note = str(q.Comment || q.comment || q.note);
      return make({ name: q.Title || q.name || l.name || l['Business Name'], a: l.address || l.Address, note: /^No location information/i.test(note) ? '' : note, url: q.google_maps_url || q['Google Maps URL'], p: ok(...yx) ? yx : ok(...alt) ? alt : null, date: q.date || q.Published || '', list: /review|クチコミ/i.test(file) ? 'クチコミを書いた場所' : 'スター付き' });
    }).filter(Boolean);
  }
  function csv(t, file) {
    const r = Market.cells(t.replace(/^\uFEFF/, '')), H = { name: /^(title|タイトル)$/i, note: /^(note|メモ)$/i, url: /^url$/i, tags: /^(tags?|タグ)$/i, com: /^(comments?|コメント)$/i };
    // 1行目にリストの説明が入ることがあるので、見出しの行を探す
    const n = r.slice(0, 8).findIndex(x => x.some(c => H.url.test(c.trim())) && x.some(c => H.name.test(c.trim()))); if (n < 0) return null;
    const i = {}; for (const k in H) i[k] = r[n].findIndex(c => H[k].test(c.trim()));
    const g = (x, k) => i[k] < 0 ? '' : str(x[i[k]]);
    return r.slice(n + 1).filter(x => x.some(c => c.trim()) && (!g(x, 'url') || /google\.[a-z.]+\/maps|maps\.google|goo\.gl/.test(g(x, 'url')))).map(x => make({ name: g(x, 'name'), a: '', note: [g(x, 'note'), g(x, 'com'), g(x, 'tags') && 'タグ：' + g(x, 'tags')].filter(Boolean).join('\n'), url: g(x, 'url'), list: file })).filter(Boolean);
  }
  // 読めないファイルは null。読めたら [{場所}] を返す
  async function read(file) {
    const u = new Uint8Array(await file.arrayBuffer()), parts = u[0] === 0x50 && u[1] === 0x4b ? await Market.unzip(u, /\.(csv|json)$/i) : [{ name: file.name, u8: u }]; let hit = false; const out = [];
    for (const p of parts) { const name = p.name.split('/').pop().replace(/\.(csv|json)$/i, ''), t = Market.text(p.u8); let r = null; try { r = /\.json$/i.test(p.name) || /^\s*\{/.test(t) ? json(t, name) : csv(t, name); } catch {} if (r) { hit = true; out.push(...r); } }
    return hit ? out : null;
  }
  // 同じ場所を1つにまとめる。座標のある方、メモのある方を生かす
  function join(all) {
    const m = new Map();
    for (const x of all) { const o = m.get(x.key); if (!o) { m.set(x.key, { ...x, lists: [x.list] }); continue; }
      if (x.lat != null && (o.lat == null || o.near && !x.near)) { o.lat = x.lat; o.lng = x.lng; o.japan = x.japan; o.near = x.near; } o.name ||= x.name; o.addr ||= x.addr; o.made ||= x.made; o.url ||= x.url; if (x.note && !o.note.includes(x.note)) o.note = [o.note, x.note].filter(Boolean).join('\n'); if (!o.lists.includes(x.list)) o.lists.push(x.list); }
    return [...m.values()].map(x => ({ ...x, id: 'h-g' + hash(x.key) }));
  }
  return { read, join, looks, cell };
})();

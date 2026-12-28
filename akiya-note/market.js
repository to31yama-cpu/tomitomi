// 売り物件（自分で登録した物）と、国土交通省の成約価格データ。家の記録とは別の入れ物に置く
const Market = (() => {
  const ready = new Promise((ok, ng) => {
    const r = indexedDB.open('akiya-note-market', 1);
    r.onupgradeneeded = () => ['sales', 'deals'].forEach(n => r.result.createObjectStore(n));
    r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error);
  });
  const run = async (n, m, fn) => { const db = await ready; return new Promise((ok, ng) => { const t = db.transaction(n, m), q = fn(t.objectStore(n)); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => ng(t.error); }); };
  const put = (n, k, v) => run(n, 'readwrite', s => s.put(v, k)), del = (n, k) => run(n, 'readwrite', s => s.delete(k));
  async function all(n) { const db = await ready; return new Promise((ok, ng) => { const o = {}, q = db.transaction(n).objectStore(n).openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return ok(o); o[c.key] = c.value; c.continue(); }; q.onerror = () => ng(q.error); }); }

  const flat = s => String(s ?? '').normalize('NFKC').trim();
  const num = s => { const m = /\d[\d,]*(?:\.\d+)?/.exec(flat(s)); return m ? +m[0].replace(/,/g, '') : null; };
  // 町名をそろえる。データは「緑町」、地図は「緑町二丁目」のように違うため
  const K = '〇一二三四五六七八九';
  const kan = s => s.replace(/[一二三四五六七八九十]+(?=丁目|条)/g, x => { const [a, b] = x.includes('十') ? x.split('十') : ['', x]; return String((x.includes('十') ? (a ? K.indexOf(a) : 1) * 10 : 0) + (b ? K.indexOf(b) : 0)); });
  const town = s => kan(flat(s)).replace(/\s/g, '').replace(/^(大字|字)/, '').replace(/ヶ|ヵ|ケ|カ(?=丘|原|台|谷|崎|浦)/g, 'ケ').replace(/\d+丁目.*$/, '').replace(/[(].*$/, '');

  // CSV（かぎかっこ・改行入りも読む）
  function cells(t) {
    const out = []; let row = [], v = '', q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(v); v = ''; }
      else if (c === '\n') { row.push(v.replace(/\r$/, '')); out.push(row); row = []; v = ''; } else v += c; }
    if (v || row.length) { row.push(v); out.push(row); }
    return out;
  }
  function text(u8) { for (const e of ['utf-8', 'shift_jis']) try { return new TextDecoder(e, { fatal: e === 'utf-8' }).decode(u8); } catch {} }
  // ZIPの中のCSVを取り出す
  async function unzip(u8, want = /\.csv$/i) {
    const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = []; let e = u8.length - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw Error('zip');
    let p = d.getUint32(e + 16, true);
    for (let n = d.getUint16(e + 10, true); n--;) {
      const how = d.getUint16(p + 10, true), size = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), o = d.getUint32(p + 42, true), name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
      if (want.test(name)) { const s = o + 30 + d.getUint16(o + 26, true) + d.getUint16(o + 28, true), b = u8.subarray(s, s + size); const raw = how ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : b; out.push({ name, u8: raw }); }
      p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    return out;
  }
  // 1件＝[成約なら1, 種類 H戸建て L土地 M中古マンション, 町, 総額(円), 土地㎡, 延床㎡, 建った年, 時期(20261=2026年第1四半期), 前の道m, 道の方位, 間取り]
  const year = s => /戦前/.test(s) ? 1945 : typeof Calc === 'undefined' ? num(s) : Calc.year(flat(s).replace(/年.*$/, ''));
  function rows(t) {
    const c = cells(t.replace(/^\uFEFF/, '')), hd = (c.shift() || []).map(x => flat(x).replace(/\s/g, '')), at = (...n) => hd.findIndex(h => n.some(x => h.startsWith(flat(x))));
    const i = { k: at('種類'), c: at('価格情報区分'), code: at('市区町村コード'), pref: at('都道府県名'), city: at('市区町村名'), town: at('地区名'), p: at('取引価格(総額)', '成約価格(総額)', '取引総額'), a: at('面積'), f: at('延床面積'), y: at('建築年'), q: at('取引時期', '取引時点', '成約時期'), w: at('前面道路:幅員'), d: at('前面道路:方位'), m: at('間取り') };
    if (['k', 'code', 'town', 'p', 'q'].some(x => i[x] < 0)) throw Error('columns');
    const out = {}; let skip = 0;
    for (const r of c) {
      if (r.length < 5) continue;
      const g = x => i[x] < 0 ? '' : flat(r[i[x]]), kind = /土地と建物/.test(g('k')) ? 'H' : /マンション/.test(g('k')) ? 'M' : /宅地|^土地$/.test(g('k')) ? 'L' : '', qm = /(\d{4})年.*?(\d)/.exec(g('q')), price = num(g('p')), code = g('code').padStart(5, '0');
      if (!kind || !qm || !price) { skip++; continue; }
      const o = out[code] ||= { code, pref: g('pref'), city: g('city'), rows: [] };
      o.rows.push([/成約/.test(g('c')) ? 1 : 0, kind, town(g('town')), price, num(g('a')), num(g('f')), year(g('y')), +(qm[1] + qm[2]), num(g('w')), g('d'), g('m')]);
    }
    return { out, skip };
  }
  // 同じ町・種類・時期は、新しいファイルの中身に入れ替える
  const key = r => r[0] + r[1] + r[2] + r[7];
  function merge(old, nw) { if (!old) return nw; const k = new Set(nw.rows.map(key)); return { ...old, ...nw, at: Math.max(old.at || 0, nw.at || 0), rows: [...old.rows.filter(r => !k.has(key(r))), ...nw.rows] }; }
  async function take(file) {
    const u = new Uint8Array(await file.arrayBuffer()), parts = u[0] === 0x50 && u[1] === 0x4b ? (await unzip(u)).map(x => x.u8) : [u], got = {};
    if (!parts.length) throw Error('empty');
    for (const p of parts) { const { out } = rows(text(p)); for (const c in out) got[c] = got[c] ? { ...got[c], rows: [...got[c].rows, ...out[c].rows] } : out[c]; }
    if (!Object.keys(got).length) throw Error('empty');
    for (const c in got) got[c].at = Date.now();
    return got;
  }
  const qt = q => `${String(q).slice(0, 4)}年${String(q).slice(4)}期`;
  const pick = (a, p) => { const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * p, l = Math.floor(i); return s.length ? s[l] + (s[Math.min(l + 1, s.length - 1)] - s[l]) * (i - l) : null; };
  // その町の相場。直近3年ぶんを使う
  function around(city, name) {
    if (!city?.rows.length) return null;
    const last = Math.max(...city.rows.map(r => r[7])), from = last - 30, t = town(name), rs = city.rows.filter(r => r[7] > from), here = rs.filter(r => r[2] === t);
    const sum = a => ({ n: a.length, mid: pick(a.map(r => r[3]), .5), lo: pick(a.map(r => r[3]), .25), hi: pick(a.map(r => r[3]), .75), land: pick(a.map(r => r[4]).filter(Boolean), .5), unit: pick(a.filter(r => r[4]).map(r => r[3] / r[4]), .5) });
    const set = a => ({ sold: sum(a.filter(r => r[0] && r[1] === 'H')), old: sum(a.filter(r => r[1] === 'H' && r[6] && Math.floor(r[7] / 10) - r[6] >= 30)), land: sum(a.filter(r => r[1] === 'L')) });
    return { last, from, here: set(here), city: set(rs), list: here.filter(r => r[1] !== 'M').sort((a, b) => b[7] - a[7] || b[0] - a[0]) };
  }
  // 掲載ページの文章から、価格・住所・広さを拾う
  function guess(t) {
    const s = flat(t), o = {}, one = r => r.exec(s)?.[1]?.trim();
    const yen = x => { const m = /(?:([\d,]+)億)?\s*(?:([\d,]+(?:\.\d+)?)\s*万)?円/.exec(x); return m && (m[1] || m[2]) ? (+(m[1] || '0').replace(/,/g, '')) * 1e4 + +(m[2] || '0').replace(/,/g, '') : null; };
    const P = /(?:[\d,]+億\s*(?:[\d,]+\s*万)?|[\d,]+(?:\.\d+)?\s*万)円/, near = /(?:販売価格|価格|売値)[^\d]{0,12}/.exec(s), tail = near && s.slice(near.index);
    const p = yen((tail && P.exec(tail.slice(0, 40))?.[0]) || P.exec(s)?.[0] || ''); if (p) o.price = String(p);
    o.url = one(/(https?:\/\/[^\s"'<>]+)/);
    o.addr = one(/(?:所在地|物件所在地|住所)\s*[::]?\s*([^\n\t]{3,60})/) || one(/((?:東京都|北海道|京都府|大阪府|[^\s\d]{2,3}県)[^\s\n]{3,50})/);
    if (o.addr) o.addr = o.addr.replace(/\s*(?:\[|【|周辺|地図|■).*$/, '').trim();
    o.land = one(/(?:土地面積|敷地面積|土地)[^\d\n]{0,12}\n?\s*([\d,]+(?:\.\d+)?)\s*(?:m2|㎡|m²|平米|平方メートル)/)?.replace(/,/g, '');
    o.bldg = one(/(?:建物面積|延床面積|建物)[^\d\n]{0,12}\n?\s*([\d,]+(?:\.\d+)?)\s*(?:m2|㎡|m²|平米|平方メートル)/)?.replace(/,/g, '');
    o.built = one(/(?:築年月|完成時期|建築年|築年)[^\d\n]{0,14}\n?\s*(\d{4})年/); o.plan = one(/(?:間取り)?\s*(\d+[SLDK]{1,4}[KR]?)(?![A-Za-z])/);
    o.kind = /売地|土地面積/.test(s) && !/建物面積|戸建|一戸建/.test(s) ? '土地' : /戸建/.test(s) || o.bldg ? '戸建て' : undefined;
    for (const k in o) if (!o[k]) delete o[k];
    return o;
  }
  const ask = async u => (await fetch(u, { signal: AbortSignal.timeout(8000) })).json();
  // 住所から場所を出す（国土地理院）。番地まで一致しなければ「だいたい」
  async function find(addr) {
    const j = await ask('https://msearch.gsi.go.jp/address-search/AddressSearch?q=' + encodeURIComponent(addr)).catch(() => null), f = j?.[0]; if (!f) return null;
    const [lng, lat] = f.geometry.coordinates; return { lat: +(+lat).toFixed(6), lng: +(+lng).toFixed(6), about: !/\d+(番|号|-\d)/.test(flat(f.properties.title)) };
  }
  // 町名と場所から「茨城県常総市」を出す
  async function city(name, a, b) {
    const j = await ask('https://msearch.gsi.go.jp/address-search/AddressSearch?q=' + encodeURIComponent(name)).catch(() => null), n = (j || []).map(f => [Math.hypot(f.geometry.coordinates[1] - a, f.geometry.coordinates[0] - b), f.properties.title]).filter(x => x[0] < .06).sort((x, y) => x[0] - y[0])[0];
    return /^(?:東京都|北海道|京都府|大阪府|.{2,3}県)(?:.{1,5}郡.{1,6}?[町村]|.{1,5}市[^市]{1,4}区|.{1,7}?[市区町村])/.exec(n?.[1] || '')?.[0] || '';
  }
  return { cells, text, unzip, put, del, all, town, take, merge, around, guess, find, city, qt, rows };
})();

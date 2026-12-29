// スマホとパソコンの記録を合わせる。項目ごとに、あとから直した方を残す
const Sync = (() => {
  const LISTS = ['visits', 'talks', 'todos', 'contacts'], SKIP = ['ft', 'del', 'upd'];
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // 保存のたびに、どの項目をいつ直したかを付ける
  function stamp(b, patch, now = Date.now()) {
    const h = { ...b, ...patch, upd: now };
    if (!b) return h;
    const ft = { ...b.ft }, del = { ...b.del };
    for (const k in patch) {
      if (LISTS.includes(k)) {
        const old = new Map((b[k] || []).map(x => [x.id, x]));
        h[k] = (patch[k] || []).map(x => { const o = old.get(x.id); old.delete(x.id); return o && eq(o, x) ? x : { ...x, u: now }; });
        for (const id of old.keys()) del[id] = now;
      } else if (k === 'photos') { for (const p of b.photos || []) if (!patch.photos.includes(p)) del[p] = now; }
      else if (k === 'photoInfo') { h.photoInfo = Object.fromEntries(Object.entries(patch.photoInfo || {}).map(([p, x]) => [p, eq(b.photoInfo?.[p], x) ? x : { ...x, u: now }])); }
      else if (k === 'info') { for (const s in patch.info) if ((patch.info[s] || '') !== (b.info?.[s] || '')) ft['info.' + s] = now; }
      else if (!SKIP.includes(k) && !eq(b[k], patch[k])) ft[k] = now;
    }
    h.ft = ft; if (Object.keys(del).length) h.del = del;
    return h;
  }
  const when = (h, k) => h.ft?.[k] ?? 0;
  // 直した時刻が同じなら、どちらの端末で合わせても同じ方が残るように中身で決める（時刻のない古い記録は、今ある方を残す）
  const newer = (b, a, y = b, x = a, k = 'upd') => (b[k] || 0) !== (a[k] || 0) ? (b[k] || 0) > (a[k] || 0) : !!a[k] && JSON.stringify(y) > JSON.stringify(x);
  // a が今ある方、b が読み込む方
  function pick(a, b, k, x, y) {
    if (x === undefined) return y; if (y === undefined || eq(x, y)) return x;
    const p = when(a, k), q = when(b, k);
    return p !== q ? (q > p ? y : x) : newer(b, a, y, x) ? y : x;
  }
  function merge(a, b) {
    const del = { ...a.del }; for (const i in b.del || {}) del[i] = Math.max(del[i] || 0, b.del[i]);
    const o = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (SKIP.includes(k)) continue;
      if (LISTS.includes(k)) {
        const m = new Map((a[k] || []).map(x => [x.id, x]));
        for (const y of b[k] || []) { const x = m.get(y.id); if (!x || newer(y, x, y, x, 'u')) m.set(y.id, y); }
        o[k] = [...m.values()].filter(x => !del[x.id]);
      } else if (k === 'photos') o.photos = [...new Set([...(a.photos || []), ...(b.photos || [])])].filter(p => !del[p]);
      else if (k === 'photoInfo') { o.photoInfo = { ...a.photoInfo }; for (const [p, y] of Object.entries(b.photoInfo || {})) if (!o.photoInfo[p] || newer(y, o.photoInfo[p], y, o.photoInfo[p], 'u')) o.photoInfo[p] = y; for (const p in o.photoInfo) if (del[p]) delete o.photoInfo[p]; }
      else if (k === 'info') { o.info = {}; for (const s of new Set([...Object.keys(a.info || {}), ...Object.keys(b.info || {})])) o.info[s] = pick(a, b, 'info.' + s, a.info?.[s], b.info?.[s]); }
      else if (k !== 'area' && k !== 'made') o[k] = pick(a, b, k, a[k], b[k]);
    }
    const ok = x => x && x.lat === o.lat && x.lng === o.lng;
    o.area = [a.area, b.area].filter(ok).sort((x, y) => y.at - x.at)[0]; if (!o.area) delete o.area;
    o.made = Math.min(a.made || Infinity, b.made || Infinity); if (!isFinite(o.made)) delete o.made;
    o.upd = Math.max(a.upd || 0, b.upd || 0);
    const ft = { ...a.ft }; for (const k in b.ft || {}) ft[k] = Math.max(ft[k] || 0, b.ft[k]); if (Object.keys(ft).length) o.ft = ft;
    if (Object.keys(del).length) o.del = del;
    return o;
  }
  // 並び順の違いは変化に数えない
  const flat = h => JSON.stringify(h, (k, v) => k === 'upd' || k === 'ft' ? undefined : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x < y ? -1 : 1)) : v);
  // 道は点の多い方（続きから取り直した方）を残し、名前とメモはあとから直した方
  function track(a, b) { const m = (b.pts?.length || 0) > (a.pts?.length || 0) ? b : a, n = newer(b, a, [b.name, b.memo], [a.name, a.memo]) ? b : a; return { ...m, name: n.name || a.name || b.name || '', memo: n.memo || a.memo || b.memo || '', upd: Math.max(a.upd || 0, b.upd || 0) }; }
  const same = (a, b) => flat(a) === flat(b);
  // 読み込んだ家の形を整える（壊れたファイルで画面が止まらないように）
  function clean(h) {
    const o = { ...h }, s = v => typeof v === 'string' || typeof v === 'number' ? String(v) : '';
    for (const k of ['addr', 'status', 'note', 'nextDate', 'nextWhat', 'owner', 'phone', 'ownerNote', 'town']) if (k in o) o[k] = s(o[k]);
    for (const k of [...LISTS]) if (k in o || k === 'visits') o[k] = (Array.isArray(o[k]) ? o[k] : []).filter(x => x && typeof x === 'object' && /^\w+$/.test(x.id)).map(x => ({ ...x, ...('date' in x || k !== 'todos' ? { date: s(x.date) } : {}) }));
    o.photos = (Array.isArray(o.photos) ? o.photos : []).filter(p => /^p\w+$/.test(p));
    if ('tags' in o) o.tags = (Array.isArray(o.tags) ? o.tags : []).filter(x => typeof x === 'string');
    if ('calc' in o && (!o.calc || typeof o.calc !== 'object' || Array.isArray(o.calc))) o.calc = {};
    o.checks = (Array.isArray(o.checks) ? o.checks : []).filter(x => typeof x === 'string');
    for (const k of ['damage', 'info', 'photoInfo', 'ft', 'del']) if (k in o && (!o[k] || typeof o[k] !== 'object' || Array.isArray(o[k]))) o[k] = {};
    if (!Number.isFinite(o.lat) || !Number.isFinite(o.lng)) { delete o.lat; delete o.lng; }
    if (!Number.isFinite(o.made)) delete o.made;
    return o;
  }
  return { stamp, merge, track, same, clean, newer };
})();

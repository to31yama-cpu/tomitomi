// 記録アプリの書き出し（GPX）を「通った道」の形にする。ルートヒストリーの「Export」「Export(ルートヒストリー用)」の両方に対応
const Gpx = (() => {
  const R = Math.PI / 180;
  const far = (a, b) => Math.hypot((b[1] - a[1]) * R * Math.cos((a[0] + b[0]) / 2 * R), (b[0] - a[0]) * R) * 6371000;
  const h36 = s => { let h = 5381; for (const c of s) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
  const all = (n, t) => [...n.getElementsByTagNameNS('*', t)];
  const kid = (n, t) => [...(n?.children || [])].find(c => c.localName === t)?.textContent.trim() || '';
  // 1点だけ遠くへ飛んだGPSの乱れを外す
  const spike = (p, c, n) => p && n && far(p, c) > 80 && far(c, n) > 80 && far(p, n) < Math.min(far(p, c), far(c, n)) / 2;
  // 記録が長く止まった所や、ありえない速さで飛んだ所は線をつながない
  const gap = (a, b, timed) => { if (!timed) return far(a, b) > 2000; const d = far(a, b), s = Math.max(1, (b[2] - a[2]) / 1000); return (s > 600 && d > 300) || (d > 500 && d / s > 90); };
  function read(text, when = Date.now()) {
    const d = new DOMParser().parseFromString(text.replace(/^\uFEFF/, ''), 'application/xml');
    if (d.getElementsByTagName('parsererror').length || !all(d, 'trkpt').length) throw Error('gpx');
    const meta = all(d, 'metadata')[0], src = d.documentElement.getAttribute('creator') || '';
    const trks = all(d, 'trk');
    return trks.map(k => {
      const pts = [], brk = []; let timed = true, last = 0;
      for (const seg of all(k, 'trkseg')) {
        const raw = [];
        for (const p of all(seg, 'trkpt')) {
          const a = parseFloat(p.getAttribute('lat')), b = parseFloat(p.getAttribute('lon'));
          if (!(Math.abs(a) <= 90 && Math.abs(b) <= 180) || (!a && !b)) continue;
          let t = Date.parse(kid(p, 'time')); if (!t) { timed = false; t = last ? last + 1000 : when; }
          last = t; raw.push([+a.toFixed(6), +b.toFixed(6), t]);
        }
        const ok = raw.filter((c, i) => !spike(raw[i - 1], c, raw[i + 1]));
        let first = true;
        ok.forEach((c, i) => {
          const l = pts.at(-1);
          if (first) { if (l) brk.push(pts.length); first = false; }
          else if (gap(l, c, timed)) brk.push(pts.length);
          else if (far(l, c) < 5 && i < ok.length - 1) return;
          pts.push(c);
        });
      }
      if (pts.length < 2) return null;
      const s = pts[0], e = pts.at(-1);
      const id = timed ? 'tg' + s[2].toString(36) + 'x' + h36(s[0].toFixed(4) + ',' + s[1].toFixed(4)) : 'tn' + h36(JSON.stringify(pts.map(p => [p[0], p[1]])));
      const name = (kid(k, 'name') || (trks.length === 1 ? kid(meta, 'name') : '')).slice(0, 80), memo = (kid(k, 'desc') || (trks.length === 1 ? kid(meta, 'desc') : '')).slice(0, 500);
      return { id, start: s[2], end: Math.max(e[2], last), pts, brk, name, memo, src: /RouteHistory/i.test(src) ? 'ルートヒストリー' : src.slice(0, 40) };
    }).filter(Boolean);
  }
  return { read, far };
})();

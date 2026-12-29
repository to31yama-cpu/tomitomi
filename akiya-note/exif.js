// 写真の中に入っている、撮った場所と日時を読む（JPEGのEXIF）。無ければ空
const Exif = (() => {
  async function read(file) {
    const o = {};
    try {
      const d = new DataView(await file.slice(0, 262144).arrayBuffer()); if (d.getUint16(0) !== 0xffd8) return o;
      let p = 2;
      while (p < d.byteLength - 10) {
        const m = d.getUint16(p), n = d.getUint16(p + 2); if ((m & 0xff00) !== 0xff00 || m === 0xffda) break;
        if (m === 0xffe1 && d.getUint32(p + 4) === 0x45786966) { tiff(d, p + 10, o); break; }
        p += 2 + n;
      }
    } catch {}
    return o;
  }
  function tiff(d, b, o) {
    const le = d.getUint16(b) === 0x4949, u16 = p => d.getUint16(p, le), u32 = p => d.getUint32(p, le), rat = p => u32(p) / (u32(p + 4) || 1);
    const ifd = at => { const r = {}, n = u16(b + at); for (let i = 0; i < n; i++) { const p = b + at + 2 + i * 12; r[u16(p)] = { n: u32(p + 4), v: p + 8 }; } return r; };
    const text = e => { const p = e.n > 4 ? b + u32(e.v) : e.v; let s = ''; for (let i = 0; i < e.n; i++) { const c = d.getUint8(p + i); if (!c) break; s += String.fromCharCode(c); } return s; };
    const a = ifd(u32(b + 4)), dms = e => { const p = b + u32(e.v); return rat(p) + rat(p + 8) / 60 + rat(p + 16) / 3600; };
    if (a[0x8769]) { const x = ifd(u32(a[0x8769].v)), t = x[0x9003] && /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(text(x[0x9003])); if (t) { const v = +new Date(t[1], t[2] - 1, t[3], t[4], t[5], t[6]); if (Number.isFinite(v)) o.at = v; } }
    if (a[0x8825]) { const g = ifd(u32(a[0x8825].v)); if (g[2] && g[4]) { const lat = dms(g[2]) * (g[1] && text(g[1]) === 'S' ? -1 : 1), lng = dms(g[4]) * (g[3] && text(g[3]) === 'W' ? -1 : 1); if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng)) { o.lat = +lat.toFixed(6); o.lng = +lng.toFixed(6); } } }
  }
  return { read };
})();

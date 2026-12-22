import { chromium } from "playwright";
const port = process.argv[2] || 4310;
const pages = ["/", "/listings", "/listings?leaseType=fixed", "/properties/sample-21", "/properties/sample-26", "/discover", "/users/sample-b", "/users/sample-c", "/submit", "/login", "/contact", "/area/ibaraki/tsukuba", "/owners", "/faq", "/submit?step=input", "/terms", "/favorites"];
const b = await chromium.launch(); const out = [];
for (const scheme of ["light", "dark"]) for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
  const ctx = await b.newContext({ viewport: vp, colorScheme: scheme }); const p = await ctx.newPage();
  for (const path of pages) {
    await p.goto(`http://127.0.0.1:${port}${path}`, { waitUntil: "networkidle" });
    const bad = await p.evaluate(() => {
      const parse = (c) => { if (c.startsWith("color(srgb")) { const m = c.match(/[\d.]+/g).map(Number); return { r: m[0] * 255, g: m[1] * 255, b: m[2] * 255, a: m.length > 3 ? m[3] : 1 }; } const m = c.match(/[\d.]+/g); if (!m) return null; const [r, g, b, a = 1] = m.map(Number); return { r, g, b, a: c.startsWith("rgba") || m.length === 4 ? a : 1 }; };
      const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const blend = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
      const bgOf = (el) => { const layers = []; let hasImage = false; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage !== "none" && !cs.backgroundImage.startsWith("linear-gradient(rgba(0, 0, 0, 0)")) hasImage = true; const c = parse(cs.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } } let base = { r: 255, g: 255, b: 255, a: 1 }; for (const l of layers.reverse()) base = blend(l, base); return { bg: base, hasImage }; };
      const res = []; const seen = new Set();
      for (const el of document.querySelectorAll("body *")) {
        if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
        const cs = getComputedStyle(el); if (cs.visibility === "hidden" || +cs.opacity === 0) continue;
        if (el.closest("[disabled],[aria-disabled=true],.sr-only")) continue;
        const fg0 = parse(cs.color); const { bg, hasImage } = bgOf(el); if (hasImage) continue;
        const fg = blend(fg0, bg); const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
        const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700; const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
        if (ratio < need) { const key = el.className + "|" + el.textContent.trim().slice(0, 16); if (seen.has(key)) continue; seen.add(key); res.push(`${ratio.toFixed(2)} <${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 40)}"> "${el.textContent.trim().slice(0, 20)}" ${cs.color} on rgb(${bg.r|0},${bg.g|0},${bg.b|0})`); }
      }
      return res;
    });
    for (const x of bad) out.push(`${scheme} ${vp.width} ${path}: ${x}`);
  }
  await ctx.close();
}
await b.close(); console.log(out.length + " issues"); console.log(out.slice(0, 80).join("\n"));

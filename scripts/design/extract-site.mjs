// 参考サイトから色・文字・余白を取り出す（Dembrandt の代わり。Dembrandt を入れられる環境なら
// `npx dembrandt <url>` を使ってよい）。自分の PC で実行する：
//   npm i -D playwright && npx playwright install chromium
//   node scripts/design/extract-site.mjs https://example.com > docs/design/ref-example.json
// 出てきた値は「そのまま写す」ためではなく、palette.mjs の SEEDS や 00-tokens.css の段階を決める参考にする。
import { chromium } from "playwright";
const url = process.argv[2];
if (!url) { console.error("usage: node scripts/design/extract-site.mjs <url>"); process.exit(1); }
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.goto(url, { waitUntil: "networkidle" });
const data = await page.evaluate(() => {
  const count = (map, key, w = 1) => { if (key) map.set(key, (map.get(key) || 0) + w); };
  const colors = { text: new Map(), background: new Map(), border: new Map() };
  const fonts = new Map(), sizes = new Map(), spacing = new Map(), radius = new Map(), shadows = new Map();
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el); const area = Math.min(r.width * r.height, 200000) / 1000;
    if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
      count(colors.text, cs.color); count(fonts, cs.fontFamily.split(",")[0].trim()); count(sizes, cs.fontSize);
    }
    if (!/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) count(colors.background, cs.backgroundColor, area);
    if (parseFloat(cs.borderTopWidth) > 0) count(colors.border, cs.borderTopColor);
    for (const p of ["paddingTop", "paddingLeft", "marginBottom", "rowGap", "columnGap"]) { const v = cs[p]; if (v && v !== "0px" && v !== "normal") count(spacing, v); }
    if (cs.borderTopLeftRadius !== "0px") count(radius, cs.borderTopLeftRadius);
    if (cs.boxShadow !== "none") count(shadows, cs.boxShadow);
  }
  const top = (m, n = 12) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([value, weight]) => ({ value, weight: Math.round(weight) }));
  return { title: document.title, colors: { text: top(colors.text), background: top(colors.background), border: top(colors.border, 8) },
    fonts: top(fonts, 6), fontSizes: top(sizes, 14), spacing: top(spacing, 16), radius: top(radius, 8), shadows: top(shadows, 6) };
});
console.log(JSON.stringify({ url, extractedAt: new Date().toISOString(), ...data }, null, 2));
await browser.close();

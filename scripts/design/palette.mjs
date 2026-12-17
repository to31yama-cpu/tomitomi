// 配色を主色から計算して作る（明るい・暗いの2テーマ）。WCAG のコントラスト比も確かめ、AA（4.5:1）に満たなければ止まる。
//   node scripts/design/palette.mjs        … src/styles/00-palette.css と docs/design/contrast-report.md を作る
// 仕様では chroma.js / Leonardo を使う予定。この環境では入れられなかったため、同じ考え方（LCh で明るさの段階を作り、
// コントラスト比で段階を選ぶ）を d3-color で実装している。chroma.js を入れたら toLch / fromLch を置き換えればよい。
import { hcl, rgb } from "d3-color";
import { writeFileSync, mkdirSync } from "node:fs";

/** 主な色（ここを変えると全体が計算し直される） */
export const SEEDS = {
  primary: "#527455", // 緑：ブランドの基本色
  accent: "#d9603c",  // 朱：行動をうながすボタン
  neutral: "#8a7d6f", // 温かみのある灰色（紙・墨）
  ok: "#3f8a4c", ng: "#c2462a", warn: "#b8860b", info: "#3b6db3", cond: "#d9730d",
};
/** ロゴの色（ロゴ仕様書の指定どおり。計算で変えない） */
export const BRAND = { mark: "#0B6B43", spark: "#FF8A00" };
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const LIGHTNESS = { 50: 97, 100: 93, 200: 86, 300: 76, 400: 65, 500: 55, 600: 46, 700: 38, 800: 30, 900: 22, 950: 15 };

const clamp = (c) => { const r = rgb(c); return rgb(Math.max(0, Math.min(255, r.r)), Math.max(0, Math.min(255, r.g)), Math.max(0, Math.min(255, r.b))); };
/** 明るさの段階（LCh）：彩度は中間で最大、端で弱める */
function ramp(seed, { chromaScale = 1, neutral = false } = {}) {
  const base = hcl(seed);
  const out = {};
  for (const step of STEPS) {
    const l = LIGHTNESS[step];
    // 明るい段階（淡い面）は彩度を落として、蛍光っぽい色にしない
    const bell = (1 - Math.pow((l - 55) / 55, 2) * 0.75) * (l >= 90 ? 0.35 : l >= 80 ? 0.6 : 1);
    let c = (neutral ? Math.min(base.c, 7) : base.c) * chromaScale * bell;
    if (!Number.isFinite(c)) c = 0;
    let color = hcl(base.h, c, l);
    while (!color.displayable() && c > 0) { c -= 1; color = hcl(base.h, c, l); }
    out[step] = clamp(color).formatHex();
  }
  return out;
}
/** WCAG 2 のコントラスト比 */
export function contrast(a, b) {
  const lum = (hex) => { const { r, g, b: bl } = rgb(hex); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl); };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
/** 背景に対して目標の比を満たす、いちばん「元の段階に近い」色を選ぶ */
function pick(rampColors, background, target, from, direction) {
  const order = direction === "darker" ? STEPS.filter((s) => s >= from) : STEPS.filter((s) => s <= from).reverse();
  for (const step of order) if (contrast(rampColors[step], background) >= target) return { step, color: rampColors[step] };
  const last = order[order.length - 1];
  return { step: last, color: rampColors[last] };
}

const R = Object.fromEntries(Object.entries(SEEDS).map(([name, seed]) => [name, ramp(seed, { neutral: name === "neutral" })]));
// 紙の色（ほぼ白）と墨の色（ほぼ黒）は別に持つ
const paper = { light: hcl(hcl(SEEDS.neutral).h, 3, 99).formatHex(), dark: hcl(hcl(SEEDS.neutral).h, 4, 10).formatHex() };
const WHITE = "#ffffff";

function theme(mode) {
  const n = R.neutral; const dark = mode === "dark";
  const t = {};
  t.bg = dark ? hcl(hcl(SEEDS.neutral).h, 4, 8).formatHex() : hcl(hcl(SEEDS.neutral).h, 4, 97.5).formatHex();
  t.surface = dark ? paper.dark : paper.light;
  t["surface-2"] = dark ? n[900] : n[50];
  t["surface-3"] = dark ? n[800] : n[100];
  t.line = dark ? n[800] : n[100];
  t["line-strong"] = dark ? n[700] : n[200];
  t.text = pick(n, t.bg, 7, dark ? 50 : 900, dark ? "lighter" : "darker").color;
  t["text-muted"] = pick(n, t["surface-3"], 4.5, dark ? 300 : 600, dark ? "lighter" : "darker").color;
  t["text-subtle"] = pick(n, t["surface-3"], 4.5, dark ? 400 : 500, dark ? "lighter" : "darker").color;
  // 反転した面（フッターや写真の上の札など、どちらのテーマでも暗い面）
  t["inverse-bg"] = dark ? hcl(hcl(R.primary[900]).h, hcl(R.primary[900]).c * 0.6, 17).formatHex() : R.primary[900];
  t["inverse-text"] = R.neutral[50];
  t["inverse-text-muted"] = pick(R.neutral, t["inverse-bg"], 4.5, 300, "lighter").color;
  // ロゴ：明るいテーマは仕様の深緑そのもの。暗いテーマの文字（ロゴ名）は、同じ色相で背景に 4.5:1 以上の明るさ
  t["brand"] = dark ? pick(ramp(BRAND.mark), t.bg, 4.5, 300, "lighter").color : BRAND.mark;
  t["brand-spark"] = BRAND.spark;
  for (const fam of ["primary", "accent", "ok", "ng", "warn", "info", "cond"]) {
    const r = R[fam];
    // ボタンなどの塗り：白い文字が 4.5:1 以上になる段階
    const solid = pick(r, WHITE, 4.5, fam === "warn" ? 600 : 500, "darker");
    t[`${fam}-solid`] = solid.color;
    t[`${fam}-solid-hover`] = r[Math.min(950, solid.step + 100)] || solid.color;
    t[`on-${fam}`] = WHITE;
    t[`${fam}-soft`] = dark ? hcl(hcl(r[800]).h, hcl(r[800]).c * 0.55, 20).formatHex() : r[50];
    t[`${fam}-soft-2`] = dark ? hcl(hcl(r[700]).h, hcl(r[700]).c * 0.6, 27).formatHex() : r[100];
    t[`${fam}-line`] = dark ? r[700] : r[200];
    // 文字：背景と、その色の淡い面の両方で 4.5:1 以上
    const onBg = pick(r, t.bg, 4.5, dark ? 300 : 700, dark ? "lighter" : "darker");
    const onSoft = pick(r, t[`${fam}-soft`], 4.5, onBg.step, dark ? "lighter" : "darker");
    t[`${fam}-text`] = onSoft.color;
  }
  return t;
}
const light = theme("light"); const dark = theme("dark");

// コントラストの確認（文字と背景の組み合わせ）
const PAIRS = [
  ["brand", "bg"], ["brand", "surface"], ["inverse-text", "inverse-bg"], ["inverse-text-muted", "inverse-bg"], ["text", "bg"], ["text", "surface"], ["text", "surface-2"], ["text-muted", "surface"], ["text-muted", "bg"], ["text-muted", "surface-3"], ["text-subtle", "surface"], ["text-subtle", "surface-3"],
  ...["primary", "accent", "ok", "ng", "warn", "info", "cond"].flatMap((f) => [[`on-${f}`, `${f}-solid`], [`${f}-text`, `${f}-soft`], [`${f}-text`, "bg"], [`${f}-text`, "surface"]]),
];
const report = []; let failed = 0;
for (const [mode, t] of [["light", light], ["dark", dark]]) for (const [fg, bg] of PAIRS) {
  const ratio = contrast(t[fg], t[bg]); const ok = ratio >= 4.5; if (!ok) failed += 1;
  report.push(`| ${mode} | --c-${fg} | --c-${bg} | ${ratio.toFixed(2)} | ${ok ? "AA 合格" : "不合格"} |`);
}

const vars = (t) => Object.entries(t).map(([k, v]) => `  --c-${k}: ${v};`).join("\n");
const ramps = Object.entries(R).map(([name, r]) => STEPS.map((s) => `  --${name}-${s}: ${r[s]};`).join("\n")).join("\n");
const css = `/* 自動生成：scripts/design/palette.mjs（手で書き換えず、主色を変えて作り直す） */
/* 段階（参考用。画面では下の意味つきの色 --c-* を使う） */
:root {
${ramps}
}
/* 明るいテーマ */
:root {
  color-scheme: light dark;
${vars(light)}
  --shadow-color: 30 20% 25%;
  --shadow-strength: 2%;
}
/* 暗いテーマ（端末の設定に合わせる） */
@media (prefers-color-scheme: dark) {
  :root {
${vars(dark).replace(/^/gm, "  ")}
    --shadow-color: 30 30% 3%;
    --shadow-strength: 30%;
  }
}
`;
const dir = new URL("../../", import.meta.url);
writeFileSync(new URL("src/styles/00-palette.css", dir), css);
mkdirSync(new URL("docs/design/", dir), { recursive: true });
writeFileSync(new URL("docs/design/contrast-report.md", dir), `# コントラスト比の確認（自動生成）\n\nWCAG 2.1 AA：通常の文字は 4.5:1 以上。\n\n| テーマ | 文字 | 背景 | 比 | 判定 |\n|---|---|---|---:|---|\n${report.join("\n")}\n\n不合格：${failed}件\n`);
console.log(`palette: ${Object.keys(light).length} tokens × 2 themes, contrast pairs ${report.length}, failed ${failed}`);
if (failed) process.exit(1);

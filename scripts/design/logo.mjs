// おうち掲示板のロゴ（ロゴ仕様書 docs/design/logo/source/ の原画像をなぞったベクター）を書き出す。
// 色：メイン #0B6B43（深緑）・アクセント #FF8A00（オレンジ）・背景 #FFFFFF。線の太さは全体の約12〜14%。
// 使い方：node scripts/design/logo.mjs → public/logo/*.svg と public/favicon.svg
import { writeFileSync } from "node:fs";
const GREEN = "#0B6B43", ORANGE = "#FF8A00", WHITE = "#FFFFFF";

/** マーク本体（原画像の座標系 392×420 のまま）。house は家と一覧の線、spark はオレンジの3本線 */
const house = (color) => `<g fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">
    <rect x="268" y="123" width="38" height="82" rx="3" fill="${color}" stroke="none"/>
    <path d="M67.5 240 V371.5 A26 26 0 0 0 93.5 397.5 H295 A26 26 0 0 0 321 371.5 V240" stroke-width="29"/>
    <path d="M40 250 L192 117 L344 250" stroke-width="44"/>
    <path d="M173 273 H270 M173 329 H270" stroke-width="24"/>
  </g>
  <g fill="${color}"><circle cx="128" cy="271" r="18"/><circle cx="128" cy="329" r="18"/></g>`;
const spark = `<path d="M290 38 L274 80 M340 63 L310 96 M370 110 L333 124" fill="none" stroke="${ORANGE}" stroke-width="20" stroke-linecap="round"/>`;
// マークの外形（余白なし）：x 17〜380、y 18〜412
const BOX = { x: 17, y: 18, w: 363, h: 394 };

const svg = (viewBox, body, label = "おうち掲示板") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img" aria-label="${label}">\n  ${body}\n</svg>\n`;

// 1. ロゴマーク（単体・透明背景）
writeFileSync(new URL("../../public/logo/ouchi-mark.svg", import.meta.url), svg(`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`, house(GREEN) + "\n  " + spark));
// 2. 白抜きマーク（深緑の上に置く用）
writeFileSync(new URL("../../public/logo/ouchi-mark-white.svg", import.meta.url), svg(`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`, house(WHITE) + "\n  " + spark));

/** 正方形のタイルにマークを置く（周囲の余白はロゴ高さの1/4以上） */
function tile(size, bg, color, radius) {
  const inner = size * 0.7, scale = inner / BOX.h;
  const tx = (size - BOX.w * scale) / 2 - BOX.x * scale, ty = (size - BOX.h * scale) / 2 - BOX.y * scale + size * 0.01;
  return svg(`0 0 ${size} ${size}`, `<rect width="${size}" height="${size}" rx="${radius}" fill="${bg}"/>\n  <g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(5)})">${house(color)}${spark}</g>`);
}
// 3. アプリアイコン（深緑のタイル・白い家）
writeFileSync(new URL("../../public/logo/ouchi-app-icon.svg", import.meta.url), tile(1024, GREEN, WHITE, 224));
// 4. ファビコン（白いタイル・深緑の家）。小さいので余白を少なめにする
const fav = (() => { const size = 64, inner = size * 0.78, scale = inner / BOX.h; const tx = (size - BOX.w * scale) / 2 - BOX.x * scale, ty = (size - BOX.h * scale) / 2 - BOX.y * scale;
  return svg(`0 0 ${size} ${size}`, `<rect width="${size}" height="${size}" rx="14" fill="${WHITE}"/>\n  <g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(5)})">${house(GREEN)}${spark}</g>`); })();
writeFileSync(new URL("../../public/favicon.svg", import.meta.url), fav);
console.log("wrote public/logo/ouchi-mark.svg, ouchi-mark-white.svg, ouchi-app-icon.svg, public/favicon.svg");

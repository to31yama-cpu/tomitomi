// 架空サンプル物件の外観イラスト（SVG）を、物件の種類ごとに描き分けて作る。
// 実在の写真ではないことが分かるよう、すべての絵に「サンプルイラスト（架空）」と入れる。
// 使い方：node scripts/design/sample-illustrations.mjs  → public/samples/sample-<n>-1.svg（昼）・-2.svg（夕方）
import { writeFileSync } from "node:fs";

const OUT = new URL("../../public/samples/", import.meta.url);
const LINE = "#5d5048";

/** 物件ごとの描き方。kind が構図、palette が色の組み合わせ。 */
const SCENES = {
  "sample-1": { kind: "hiraya", palette: 0, extra: "field" },
  "sample-2": { kind: "kominka", palette: 1, extra: "street" },
  "sample-3": { kind: "lot-with-house", palette: 2 },
  "sample-4": { kind: "small-house", palette: 3, extra: "sea" },
  "sample-5": { kind: "farmhouse", palette: 4 },
  "sample-6": { kind: "two-story", palette: 5, extra: "forest" },
  "sample-7": { kind: "hiraya", palette: 6, extra: "carport" },
  "sample-8": { kind: "two-story", palette: 7, extra: "mountain" },
  "sample-9": { kind: "shop-house", palette: 8 },
  "sample-10": { kind: "kominka", palette: 9, extra: "field" },
  "sample-11": { kind: "apartment", palette: 3, floors: 2, units: 4 },
  "sample-12": { kind: "hiraya", palette: 1, extra: "garden" },
  "sample-13": { kind: "share-house", palette: 5 },
  "sample-14": { kind: "apartment", palette: 8, floors: 2, units: 3, snow: true },
  "sample-15": { kind: "mansion", palette: 6, floors: 6 },
  "sample-16": { kind: "parking", palette: 2 },
  "sample-17": { kind: "storage", palette: 4, extra: "mountain" },
  "sample-18": { kind: "mansion", palette: 0, floors: 8 },
};

// [空, 地面, 壁, 屋根]
const PALETTES = [
  ["#cfe6f2", "#8fb37a", "#efe1c8", "#7d4b36"], ["#f6dcc4", "#9bb48a", "#e9dccb", "#4f433c"],
  ["#d9e8f5", "#b8c48f", "#f1e6d2", "#8a5a3c"], ["#c8e0ef", "#7fa56d", "#f3ede2", "#3f5a6b"],
  ["#f3e4cf", "#a9bf7f", "#e2cfae", "#6d4a3a"], ["#d4ecf0", "#89b28c", "#f4efe6", "#2f5d55"],
  ["#e7eef8", "#9cb98b", "#ddd6cc", "#8b4f3a"], ["#f5e1cd", "#a7bf90", "#f0e2cb", "#5b5047"],
  ["#dbe9f3", "#93b583", "#efe6d6", "#9a3f2f"], ["#efe2d1", "#a0b98a", "#e8d6bb", "#3d3a36"],
];

const rect = (x, y, w, h, fill, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const win = (x, y, w, h, lit) => rect(x, y, w, h, lit ? "#ffe3a3" : "#dbe9ee", `rx="3" stroke="${LINE}" stroke-width="3"`);
const tree = (x, y, r, color = "#6f9a62") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>${rect(x - r / 6, y + r * 0.3, r / 3, r, "#7a5a40")}`;
const label = `<rect x="350" y="580" width="200" height="30" rx="15" fill="#fff" opacity=".88"/><text x="450" y="600" font-family="sans-serif" font-size="15" text-anchor="middle" fill="${LINE}">サンプルイラスト（架空）</text>`;

function background([sky, ground], evening, extra, snow) {
  const top = evening ? "#f2b48c" : sky;
  let s = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="#fbf6ee"/></linearGradient></defs>`;
  s += rect(0, 0, 900, 620, "url(#sky)");
  s += `<circle cx="${evening ? 160 : 760}" cy="${evening ? 190 : 100}" r="40" fill="${evening ? "#f08a5d" : "#fff3c4"}" opacity=".9"/>`;
  if (extra === "mountain") s += `<path d="M0 380 L180 210 L330 330 L520 160 L740 330 L900 250 V620 H0Z" fill="#9fb3a3" opacity=".7"/>`;
  else if (extra === "sea") s += rect(0, 330, 900, 70, "#8ec1d6") + `<path d="M0 330 H900" stroke="#6aa3bd" stroke-width="3"/>`;
  else if (extra === "forest") s += [60, 150, 240, 660, 760, 850].map((x, i) => `<path d="M${x} ${400 - (i % 2) * 40} l-45 90 h90z" fill="#5e8a63"/>`).join("");
  else s += `<path d="M0 370 Q200 290 420 350 T900 330 V620 H0Z" fill="${ground}" opacity=".5"/>`;
  s += rect(0, 450, 900, 170, snow ? "#eef3f6" : ground);
  if (extra === "field") s += [0, 1, 2, 3].map((i) => `<path d="M${40 + i * 30} 620 L${150 + i * 18} 470" stroke="#7d9a5d" stroke-width="6"/>`).join("");
  return s;
}

function building(scene, [, , wall, roof], evening) {
  const lit = evening;
  switch (scene.kind) {
    case "hiraya": return rect(250, 320, 420, 155, wall, `stroke="${LINE}" stroke-width="4"`) + `<path d="M220 320 L460 230 L700 320Z" fill="${roof}" stroke="${LINE}" stroke-width="4" stroke-linejoin="round"/>`
      + win(290, 360, 90, 60, lit) + win(540, 360, 90, 60, lit) + rect(425, 370, 70, 105, "#a77a55", `stroke="${LINE}" stroke-width="3"`)
      + (scene.extra === "carport" ? rect(690, 380, 150, 8, "#8c8c8c") + rect(700, 388, 6, 87, "#8c8c8c") + rect(826, 388, 6, 87, "#8c8c8c") : "")
      + (scene.extra === "garden" ? [700, 740, 780].map((x) => `<circle cx="${x}" cy="455" r="14" fill="#e59a8a"/>`).join("") + rect(690, 465, 120, 10, "#8a6a4a") : "");
    case "kominka": return rect(200, 330, 500, 145, wall, `stroke="${LINE}" stroke-width="4"`) + `<path d="M150 335 L300 215 H600 L750 335Z" fill="${roof}" stroke="${LINE}" stroke-width="4" stroke-linejoin="round"/>`
      + [0, 1, 2, 3, 4].map((i) => rect(225 + i * 92, 360, 70, 80, lit ? "#ffe3a3" : "#efe4cf", `stroke="${LINE}" stroke-width="3"`) + `<path d="M${260 + i * 92} 360 V440 M${225 + i * 92} 400 H${295 + i * 92}" stroke="${LINE}" stroke-width="2"/>`).join("")
      + rect(190, 470, 520, 14, "#8a6a4a") + (scene.extra === "street" ? rect(0, 520, 900, 100, "#c9c2b6") + `<path d="M0 570 H900" stroke="#fff" stroke-width="5" stroke-dasharray="40 30"/>` : "");
    case "lot-with-house": return `<path d="M60 470 H840" stroke="#8a6a4a" stroke-width="5"/>` + [80, 200, 320, 440, 560, 680, 800].map((x) => rect(x, 440, 8, 40, "#8a6a4a")).join("")
      + rect(600, 330, 200, 120, wall, `stroke="${LINE}" stroke-width="4"`) + `<path d="M585 330 L700 270 L815 330Z" fill="${roof}" stroke="${LINE}" stroke-width="4"/>` + win(630, 360, 50, 40, lit)
      + `<text x="300" y="540" font-family="sans-serif" font-size="22" fill="${LINE}" opacity=".6" text-anchor="middle">空き地</text>`;
    case "small-house": return rect(330, 350, 240, 125, wall, `stroke="${LINE}" stroke-width="4"`) + `<path d="M310 350 L450 270 L590 350Z" fill="${roof}" stroke="${LINE}" stroke-width="4"/>` + win(360, 385, 60, 45, lit) + rect(470, 390, 55, 85, "#a77a55", `stroke="${LINE}" stroke-width="3"`);
    case "farmhouse": return rect(160, 330, 360, 145, wall, `stroke="${LINE}" stroke-width="4"`) + `<path d="M130 330 L340 240 L550 330Z" fill="${roof}" stroke="${LINE}" stroke-width="4"/>` + win(200, 370, 80, 55, lit) + win(390, 370, 80, 55, lit)
      + rect(590, 360, 190, 115, "#b07a52", `stroke="${LINE}" stroke-width="4"`) + `<path d="M575 360 L685 300 L795 360Z" fill="#6a4a3a" stroke="${LINE}" stroke-width="4"/>` + rect(650, 400, 70, 75, "#7a5236");
    case "two-story": return rect(300, 220, 300, 255, wall, `stroke="${LINE}" stroke-width="4"`) + `<path d="M275 222 L450 140 L625 222Z" fill="${roof}" stroke="${LINE}" stroke-width="4"/>`
      + win(330, 255, 70, 55, lit) + win(500, 255, 70, 55, lit) + win(330, 360, 70, 55, lit) + rect(490, 370, 70, 105, "#a77a55", `stroke="${LINE}" stroke-width="3"`);
    case "shop-house": return rect(260, 250, 380, 225, wall, `stroke="${LINE}" stroke-width="4"`) + rect(240, 225, 420, 30, roof, `stroke="${LINE}" stroke-width="4"`)
      + `<path d="M270 330 H630 L610 370 H290Z" fill="#c8553d" stroke="${LINE}" stroke-width="3"/>` + rect(290, 370, 320, 105, lit ? "#ffe3a3" : "#d7dfe2", `stroke="${LINE}" stroke-width="3"`)
      + win(300, 270, 80, 45, lit) + win(520, 270, 80, 45, lit) + rect(395, 268, 110, 40, "#f3ead8", `stroke="${LINE}" stroke-width="2"`);
    case "apartment": {
      const floors = scene.floors || 2, units = scene.units || 4, w = units * 120, x0 = 450 - w / 2, h = floors * 100;
      let s = rect(x0, 475 - h, w, h, wall, `stroke="${LINE}" stroke-width="4"`) + rect(x0 - 10, 465 - h, w + 20, 14, roof);
      for (let f = 0; f < floors; f++) for (let u = 0; u < units; u++) {
        const y = 475 - (f + 1) * 100; s += rect(x0 + u * 120 + 15, y + 25, 34, 70, "#9c7a5e", `stroke="${LINE}" stroke-width="2"`) + win(x0 + u * 120 + 60, y + 30, 46, 36, lit && (u + f) % 2 === 0);
        if (f > 0) s += rect(x0, y + 96, w, 6, "#8c8c8c");
      }
      s += `<path d="M${x0 + w} 475 L${x0 + w + 70} 375" stroke="#8c8c8c" stroke-width="8"/>`;
      return s;
    }
    case "share-house": return rect(240, 210, 420, 265, wall, `stroke="${LINE}" stroke-width="4"`) + `<path d="M215 212 L450 120 L685 212Z" fill="${roof}" stroke="${LINE}" stroke-width="4"/>`
      + [0, 1, 2, 3].map((i) => win(270 + i * 95, 245, 60, 50, lit && i % 2 === 0) + win(270 + i * 95, 345, 60, 50, lit && i % 2 === 1)).join("") + rect(415, 410, 70, 65, "#a77a55", `stroke="${LINE}" stroke-width="3"`)
      + [250, 300, 600, 650].map((x) => rect(x, 455, 30, 20, "#c5c9cc")).join("");
    case "mansion": {
      const floors = scene.floors || 6, h = floors * 52, x0 = 330;
      let s = rect(x0, 475 - h, 240, h, wall, `stroke="${LINE}" stroke-width="4"`);
      for (let f = 0; f < floors; f++) for (let c = 0; c < 3; c++) s += win(x0 + 22 + c * 74, 475 - (f + 1) * 52 + 12, 50, 30, lit && (f * 3 + c) % 3 === 0) + rect(x0 + 15 + c * 74, 475 - (f + 1) * 52 + 44, 64, 5, "#8c8c8c");
      return s + rect(420, 435, 60, 40, "#9c7a5e", `stroke="${LINE}" stroke-width="2"`);
    }
    case "parking": {
      let s = rect(100, 440, 700, 130, "#b9b5ad") + [0, 1, 2, 3, 4, 5].map((i) => `<path d="M${140 + i * 120} 450 V560" stroke="#fff" stroke-width="6"/>`).join("");
      s += rect(275, 470, 90, 50, "#4f7da8", `rx="10"`) + rect(290, 455, 60, 25, "#4f7da8", `rx="8"`) + `<circle cx="295" cy="522" r="10" fill="#333"/><circle cx="345" cy="522" r="10" fill="#333"/>`;
      return s + rect(110, 380, 140, 50, "#f3ead8", `stroke="${LINE}" stroke-width="3"`) + `<text x="180" y="412" font-family="sans-serif" font-size="20" text-anchor="middle" fill="${LINE}">月極P</text>` + rect(176, 430, 8, 20, LINE);
    }
    case "storage": return rect(300, 300, 300, 175, "#c2c7c9", `stroke="${LINE}" stroke-width="4"`) + `<path d="M285 300 L450 250 L615 300Z" fill="#7d8a8f" stroke="${LINE}" stroke-width="4"/>`
      + rect(340, 340, 220, 135, "#e2e5e6", `stroke="${LINE}" stroke-width="3"`) + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path d="M340 ${356 + i * 15} H560" stroke="#a9b0b2" stroke-width="2"/>`).join("");
    default: return "";
  }
}

function render(id, evening) {
  const scene = SCENES[id]; const p = PALETTES[scene.palette];
  const trees = scene.kind === "parking" || scene.kind === "mansion" ? tree(80, 420, 34) : tree(120, 410, 48) + tree(800, 420, 40, "#7ea56e");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 620" width="900" height="620" role="img" aria-label="サンプルイラスト（架空）">
${background(p, evening, scene.extra, scene.snow)}${trees}${building(scene, p, evening)}${label}
</svg>
`;
}

for (const id of Object.keys(SCENES)) {
  writeFileSync(new URL(`${id}-1.svg`, OUT), render(id, false));
  writeFileSync(new URL(`${id}-2.svg`, OUT), render(id, true));
}
console.log(`wrote ${Object.keys(SCENES).length * 2} illustrations`);

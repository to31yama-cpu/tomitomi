// 00-palette.css の色を、tweakcn（https://tweakcn.com）や shadcn/ui が読む変数名に書き出す。
// 出力：docs/design/tweakcn-theme.css → tweakcn の「Import」に貼ると、そのまま調整できる。
// 調整した結果を戻すときは、tweakcn で決めた primary の色を scripts/design/palette.mjs の SEEDS に入れ直して
// `npm run design:palette` を実行する（直接 CSS を書き換えない。コントラスト確認が外れるため）。
import { readFileSync, writeFileSync } from "node:fs";
const css = readFileSync(new URL("../../src/styles/00-palette.css", import.meta.url), "utf8");
const block = (marker) => {
  const start = css.indexOf(marker); const open = css.indexOf("{", css.indexOf(":root", start)); const close = css.indexOf("}", open);
  return Object.fromEntries([...css.slice(open + 1, close).matchAll(/--c-([a-z0-9-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
};
const light = block("/* 明るいテーマ */"); const dark = block("/* 暗いテーマ");
const map = (t) => ({
  background: t.bg, foreground: t.text, card: t.surface, "card-foreground": t.text, popover: t.surface, "popover-foreground": t.text,
  primary: t["primary-solid"], "primary-foreground": t["on-primary"], secondary: t["surface-3"], "secondary-foreground": t.text,
  muted: t["surface-2"], "muted-foreground": t["text-muted"], accent: t["primary-soft"], "accent-foreground": t["primary-text"],
  destructive: t["ng-solid"], "destructive-foreground": t["on-ng"], border: t["line-strong"], input: t["line-strong"], ring: t["primary-solid"],
  "chart-1": t["primary-solid"], "chart-2": t["accent-solid"], "chart-3": t["info-solid"], "chart-4": t["warn-solid"], "chart-5": t["cond-solid"],
});
const lines = (o) => Object.entries(map(o)).map(([k, v]) => `  --${k}: ${v};`).join("\n");
const out = `/* 自動生成：scripts/design/export-tweakcn.mjs。tweakcn に貼って調整する用 */\n:root {\n${lines(light)}\n  --radius: 0.75rem;\n  --font-sans: "DM Sans", "Noto Sans JP", sans-serif;
  --font-serif: "Shippori Mincho", "Noto Serif JP", serif;\n}\n\n.dark {\n${lines(dark)}\n}\n`;
writeFileSync(new URL("../../docs/design/tweakcn-theme.css", import.meta.url), out);
console.log("wrote docs/design/tweakcn-theme.css");

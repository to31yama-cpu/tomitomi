// E2Eテストの実行：本番と同じサーバー（server.mjs --production）を一時データで起動し、tests/e2e/*.test.mjs を順に流す。
//   準備：npm run build（dist/ を作る） と Playwright（npm i -D playwright && npx playwright install chromium）
//   実行：npm run test:e2e
//   Playwright を別の場所に入れている場合は PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs を付ける。
import { spawn } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import net from "node:net";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
if (!fs.existsSync(path.join(root, "dist/index.html"))) { console.error("dist/ がありません。先に npm run build を実行してください。"); process.exit(1); }
const playwright = process.env.PLAYWRIGHT_MODULE || "playwright";
try { await import(playwright); } catch { console.error("Playwright が見つかりません。npm i -D playwright && npx playwright install chromium を実行するか、PLAYWRIGHT_MODULE を指定してください。"); process.exit(1); }

const port = await new Promise((resolve) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "ouchi-e2e-"));
const adminPassword = "e2e-admin-" + Math.random().toString(36).slice(2, 10);
const server = spawn(process.execPath, ["server.mjs", "--production"], { cwd: root, env: { ...process.env, PORT: String(port), DATA_FILE: path.join(dataDir, "data.json"), ADMIN_PASSWORD: adminPassword }, stdio: ["ignore", "pipe", "pipe"] });
let serverLog = ""; server.stdout.on("data", (d) => { serverLog += d; }); server.stderr.on("data", (d) => { serverLog += d; });
const base = `http://127.0.0.1:${port}`;
let up = false;
for (let i = 0; i < 60 && !up; i++) { try { up = (await fetch(base + "/api/health")).ok; } catch { await new Promise((r) => setTimeout(r, 250)); } }
if (!up) { console.error("サーバーが起動しませんでした。\n" + serverLog); server.kill(); process.exit(1); }

const files = fs.readdirSync(path.join(root, "tests/e2e")).filter((f) => f.endsWith(".test.mjs")).sort().map((f) => path.join("tests/e2e", f));
const only = process.argv.slice(2); const targets = only.length ? files.filter((f) => only.some((o) => f.includes(o))) : files;
const code = await new Promise((resolve) => {
  const t = spawn(process.execPath, ["--test", "--test-concurrency=1", ...targets], { cwd: root, stdio: "inherit", env: { ...process.env, E2E_BASE_URL: base, E2E_ADMIN_PASSWORD: adminPassword, PLAYWRIGHT_MODULE: playwright } });
  t.on("exit", resolve);
});
server.kill(); fs.rmSync(dataDir, { recursive: true, force: true });
process.exit(code ?? 1);

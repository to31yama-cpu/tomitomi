// 画面とAPIを1つのNode.jsサーバーで動かす入口。中身は server/ フォルダーに分けています。
//   server/config.mjs      設定・環境変数
//   server/store.mjs       JSONファイルへの保存
//   server/validation.mjs  送信内容の検査・整形
//   server/security.mjs    コード照合・回数制限・運営者ログイン
//   server/api.mjs         /api/ の振り分け（各APIは server/routes/）
//   server/static.mjs      本番モードの画面配信
import { createServer } from "node:http";
import path from "node:path";
import { createServer as createViteServer } from "vite";
import { dataFile, demoAdminEnabled, port, production, root } from "./server/config.mjs";
import { handleApi } from "./server/api.mjs";
import { securityHeaders } from "./server/headers.mjs";
import { sendJson } from "./server/http.mjs";
import { serveProductionFile } from "./server/static.mjs";
import { whenIdle } from "./server/store.mjs";
import { startJobs } from "./server/jobs.mjs";

let vite = null;
const server = createServer(async (request, response) => {
  for (const [name, value] of Object.entries(securityHeaders)) response.setHeader(name, value);
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) await handleApi(request, response, url);
    else if (production) await serveProductionFile(request, response, url);
    else vite.middlewares(request, response, (error) => {
      if (error) { console.error(error); if (!response.headersSent) sendJson(response, 500, { error: "画面の表示に失敗しました。" }); }
      else if (!response.writableEnded) sendJson(response, 404, { error: "ページが見つかりません。" });
    });
  } catch (error) {
    console.error("Request failed:", error?.message || error);
    if (!response.headersSent) sendJson(response, error?.status || 500, { error: error?.status ? error.message : "処理に失敗しました。時間をおいて再度お試しください。" });
    else response.destroy();
  }
});

// Share the app's HTTP server for HMR so the WebSocket goes through the same proxied port as the page.
if (!production) vite = await createViteServer({ server: { middlewareMode: true, hmr: { server } }, appType: "spa" });

startJobs();

server.listen(port, "0.0.0.0", () => {
  console.log(`Marketplace ${production ? "production" : "development"} server listening on port ${port}`);
  if (demoAdminEnabled) console.log("Development admin password: demo-admin (set ADMIN_PASSWORD in .env to change it)");
  console.log(`Marketplace data file: ${path.relative(root, dataFile) || path.basename(dataFile)}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    server.close();
    await vite?.close();
    await whenIdle();
    process.exit(0);
  });
}

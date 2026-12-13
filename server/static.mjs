// 本番モードで dist/ のビルド済み画面を配信する。見つからないURLは index.html を返す（画面側で振り分け）。
import { createReadStream } from "node:fs";
import { access } from "node:fs/promises";
import path from "node:path";
import { distDirectory } from "./config.mjs";
import { sendJson } from "./http.mjs";

const CONTENT_TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".json": "application/json; charset=utf-8", ".woff2": "font/woff2" };

const contentType = (filePath) => CONTENT_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";

export async function serveProductionFile(request, response, url) {
  let requested = decodeURIComponent(url.pathname);
  if (requested === "/") requested = "/index.html";
  const candidate = path.resolve(distDirectory, `.${requested}`);
  if (!candidate.startsWith(distDirectory + path.sep) && candidate !== path.join(distDirectory, "index.html")) return sendJson(response, 400, { error: "不正なパスです。" });
  let filePath = candidate;
  try { await access(filePath); }
  catch {
    if (path.extname(requested)) return sendJson(response, 404, { error: "ファイルが見つかりません。" });
    filePath = path.join(distDirectory, "index.html");
  }
  response.writeHead(200, { "Content-Type": contentType(filePath), "Cache-Control": filePath.endsWith("index.html") ? "no-cache" : "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" });
  createReadStream(filePath).pipe(response);
}

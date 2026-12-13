// だれでも呼べるAPI：稼働確認、公開物件一覧、写真のアップロードと配信。
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { adminPassword, demoAdminEnabled, maxImageBytes, production, uploadsDirectory } from "../config.mjs";
import { clientIp, httpError, readBuffer, sendJson } from "../http.mjs";
import { allowRequest, imageFileType } from "../security.mjs";
import { stripImageMetadata } from "../imageMetadata.mjs";
import { currentStore } from "../store.mjs";
import { publicProperty } from "../validation.mjs";

export const publicRoutes = [
  { method: "GET", path: "/api/health", handler: ({ response }) =>
    sendJson(response, 200, { ok: true, mode: production ? "production" : "development", adminLoginConfigured: Boolean(adminPassword), demoAdminEnabled, storage: "json-file" }) },

  { method: "GET", path: "/api/properties", handler: ({ response }) => {
    const properties = currentStore().properties.filter((property) => property.status === "public").map(publicProperty);
    return sendJson(response, 200, { properties });
  } },

  { method: "GET", path: /^\/api\/uploads\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/, handler: async ({ response, params }) => {
    const fileName = params[1];
    const filePath = path.join(uploadsDirectory, fileName);
    try { await access(filePath); }
    catch { return sendJson(response, 404, { error: "画像が見つかりません。" }); }
    const type = fileName.endsWith(".jpg") ? "image/jpeg" : fileName.endsWith(".png") ? "image/png" : "image/webp";
    response.writeHead(200, { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Cross-Origin-Resource-Policy": "same-origin" });
    createReadStream(filePath).pipe(response);
  } },

  { method: "POST", path: "/api/uploads", handler: async ({ request, response }) => {
    if (!allowRequest(`image-upload:${clientIp(request)}`, 12, 15 * 60 * 1000)) return sendJson(response, 429, { error: "画像の送信回数が多すぎます。15分後にもう一度お試しください。" });
    const data = await readBuffer(request, maxImageBytes);
    if (data.length === 0) return sendJson(response, 400, { error: "画像ファイルを選んでください。" });
    const fileType = imageFileType(request.headers["content-type"], data);
    let cleaned;
    try { cleaned = stripImageMetadata(data, fileType.extension); }
    catch { throw httpError("画像ファイルを読み取れませんでした。別の画像でお試しください。", 415); }
    const fileName = `${randomUUID()}.${fileType.extension}`;
    await mkdir(uploadsDirectory, { recursive: true });
    await writeFile(path.join(uploadsDirectory, fileName), cleaned, { flag: "wx", mode: 0o600 });
    return sendJson(response, 201, { url: `/api/uploads/${fileName}` });
  } },
];

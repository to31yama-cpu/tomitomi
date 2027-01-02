// だれでも呼べるAPI：稼働確認、公開物件一覧、写真のアップロードと配信。
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { adminPassword, demoAdminEnabled, maxImageBytes, production, uploadsDirectory } from "../config.mjs";
import { clientIp, httpError, readBuffer, readJson, sendJson } from "../http.mjs";
import { allowRequest, imageFileType } from "../security.mjs";
import { stripImageMetadata } from "../imageMetadata.mjs";
import { changeStore, currentStore } from "../store.mjs";
import { effectiveStatus, LISTED_STATUSES, publicProperty } from "../validation.mjs";
import { badgesOf } from "../auth.mjs";
import { ownerLink } from "../profiles.mjs";

export const publicRoutes = [
  { method: "GET", path: "/api/health", handler: ({ response }) =>
    sendJson(response, 200, { ok: true, mode: production ? "production" : "development", adminLoginConfigured: Boolean(adminPassword), demoAdminEnabled, storage: "json-file" }) },

  { method: "GET", path: "/api/properties", handler: ({ response }) => {
    // 掲載中に加えて、掲載休止中・成約済みも一覧に出す（詳細は見られない形で）
    const store = currentStore();
    const ownerOf = (property) => property.ownerUserId ? store.users.find((user) => user.id === property.ownerUserId) : null;
    const badgesFor = (property) => badgesOf(ownerOf(property));
    // 成約済みは成約から90日だけ一覧に出す（未決定事項13の推奨案）
    const soldVisible = (property) => property.status !== "sold" || !property.soldAt || Date.now() - Date.parse(property.soldAt) < 90 * 24 * 60 * 60 * 1000;
    const properties = store.properties.filter((property) => LISTED_STATUSES.has(effectiveStatus(property)) && soldVisible(property)).map((property) => ({ ...publicProperty(property, badgesFor(property)), ownerProfile: ownerLink(ownerOf(property)) }));
    return sendJson(response, 200, { properties });
  } },

  // 閲覧数：同じ人（IP）が同じ物件を1時間以内に何度開いても1回と数える
  { method: "POST", path: /^\/api\/properties\/([^/]+)\/view$/, handler: async ({ request, response, params }) => {
    const id = decodeURIComponent(params[1]);
    const property = currentStore().properties.find((entry) => entry.id === id && effectiveStatus(entry) === "public");
    if (!property) return sendJson(response, 404, { error: "物件が見つかりません。" });
    if (!allowRequest(`view:${clientIp(request)}:${id}`, 1, 60 * 60 * 1000)) return sendJson(response, 200, { views: Number(property.views) || 0 });
    const views = await changeStore((next) => {
      const target = next.properties.find((entry) => entry.id === id);
      target.views = (Number(target.views) || 0) + 1;
      return target.views;
    });
    return sendJson(response, 200, { views });
  } },

  // いいね：ブラウザーごとの匿名ID（ハッシュ化して保存）で1物件1回まで
  { method: "POST", path: /^\/api\/properties\/([^/]+)\/like$/, handler: async ({ request, response, params }) => {
    if (!allowRequest(`like:${clientIp(request)}`, 120, 10 * 60 * 1000)) return sendJson(response, 429, { error: "操作が多すぎます。少し時間をおいてください。" });
    const id = decodeURIComponent(params[1]);
    const body = await readJson(request, 4 * 1024);
    const clientId = typeof body.clientId === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(body.clientId) ? body.clientId : "";
    if (!clientId) return sendJson(response, 400, { error: "いいねを記録できませんでした。" });
    if (!currentStore().properties.some((entry) => entry.id === id && effectiveStatus(entry) === "public")) return sendJson(response, 404, { error: "物件が見つかりません。" });
    const hash = createHash("sha256").update(`like:${clientId}`).digest("hex");
    const likes = await changeStore((next) => {
      const target = next.properties.find((entry) => entry.id === id);
      const likedBy = new Set(Array.isArray(target.likedBy) ? target.likedBy : []);
      if (body.liked === false) likedBy.delete(hash); else likedBy.add(hash);
      target.likedBy = [...likedBy];
      return likedBy.size;
    });
    return sendJson(response, 200, { likes });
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
    if (!allowRequest(`image-upload:${clientIp(request)}`, 60, 15 * 60 * 1000)) return sendJson(response, 429, { error: "画像の送信回数が多すぎます。15分後にもう一度お試しください。" });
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

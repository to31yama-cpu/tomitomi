// 運営者向けAPI。/api/admin/login と /logout 以外は、api.mjs 側でログイン確認を済ませてから呼ばれる。
import { adminPassword, allowedAvailability, allowedInquiryStatus, allowedPropertyStatus } from "../config.mjs";
import { clientIp, readJson, sendJson } from "../http.mjs";
import { allowRequest, issueAdminToken, passwordMatches, revokeAdminToken, tokenFor } from "../security.mjs";
import { changeStore, cleanupOrphanUploads, currentStore } from "../store.mjs";
import { adminProperty } from "../validation.mjs";
import { ownerContactRequestView } from "./contactRequests.mjs";

/** ログイン確認が不要な運営者API（ログイン・ログアウト）。 */
export const adminSessionRoutes = [
  { method: "POST", path: "/api/admin/login", handler: async ({ request, response }) => {
    if (!allowRequest(`login:${clientIp(request)}`, 8, 15 * 60 * 1000)) return sendJson(response, 429, { error: "ログイン試行が多すぎます。15分後にもう一度お試しください。" });
    const body = await readJson(request);
    if (!adminPassword) return sendJson(response, 503, { error: "管理者パスワードが未設定です。環境変数 ADMIN_PASSWORD を設定してください。" });
    if (!passwordMatches(body.password, adminPassword)) return sendJson(response, 401, { error: "パスワードが違います。" });
    return sendJson(response, 200, issueAdminToken());
  } },
  { method: "POST", path: "/api/admin/logout", handler: ({ request, response }) => {
    const token = tokenFor(request);
    if (token) revokeAdminToken(token);
    return sendJson(response, 200, { ok: true });
  } },
];

export const adminRoutes = [
  { method: "GET", path: "/api/admin/data", handler: ({ response }) => {
    const store = currentStore();
    return sendJson(response, 200, {
      properties: store.properties.map(adminProperty),
      inquiries: store.inquiries,
      wishes: store.wishes,
      reports: store.reports,
      contactRequests: (store.contactRequests || []).map(ownerContactRequestView),
    });
  } },

  { method: "POST", path: "/api/admin/reset", handler: async ({ response }) => {
    await changeStore((next) => { next.properties = []; next.inquiries = []; next.wishes = []; next.reports = []; next.contactRequests = []; next.chatMessages = []; });
    await cleanupOrphanUploads();
    return sendJson(response, 200, { ok: true });
  } },

  { method: "PATCH", path: /^\/api\/admin\/properties\/([^/]+)$/, handler: async ({ request, response, params }) => {
    const body = await readJson(request);
    const id = decodeURIComponent(params[1]);
    const updated = await changeStore((next) => {
      const property = next.properties.find((entry) => entry.id === id);
      if (!property) return null;
      if (allowedPropertyStatus.includes(body.status)) property.status = body.status;
      if (allowedAvailability.has(body.availability)) property.availability = body.availability;
      return property;
    });
    return updated ? sendJson(response, 200, { property: adminProperty(updated) }) : sendJson(response, 404, { error: "物件が見つかりません。" });
  } },

  { method: "DELETE", path: /^\/api\/admin\/properties\/([^/]+)$/, handler: async ({ response, params }) => {
    const id = decodeURIComponent(params[1]);
    const removed = await changeStore((next) => {
      const index = next.properties.findIndex((entry) => entry.id === id);
      if (index < 0) return null;
      // 物件を消すときは、その物件への連絡先開示申請とトークも一緒に消す（個人情報を残さない）。
      const requestIds = new Set((next.contactRequests || []).filter((entry) => entry.propertyId === id).map((entry) => entry.id));
      next.contactRequests = (next.contactRequests || []).filter((entry) => !requestIds.has(entry.id));
      next.chatMessages = (next.chatMessages || []).filter((entry) => !requestIds.has(entry.requestId));
      return next.properties.splice(index, 1)[0];
    });
    if (removed) await cleanupOrphanUploads(removed.images || []);
    return removed ? sendJson(response, 200, { ok: true }) : sendJson(response, 404, { error: "物件が見つかりません。" });
  } },

  { method: "PATCH", path: /^\/api\/admin\/(inquiries|wishes|reports)\/([^/]+)$/, handler: async ({ request, response, params }) => {
    const [, collection, rawId] = params;
    const id = decodeURIComponent(rawId);
    const body = await readJson(request);
    const updated = await changeStore((next) => {
      const row = next[collection].find((entry) => entry.id === id);
      if (!row) return null;
      if (collection === "reports" && typeof body.handled === "boolean") row.handled = body.handled;
      if (collection !== "reports" && allowedInquiryStatus.has(body.status)) row.status = body.status;
      return row;
    });
    return updated ? sendJson(response, 200, { [collection.slice(0, -1)]: updated }) : sendJson(response, 404, { error: "データが見つかりません。" });
  } },
];

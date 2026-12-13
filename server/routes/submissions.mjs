// 利用者からの新規送信：物件の掲載申請、問い合わせ、希望条件、報告。
import { randomUUID } from "node:crypto";
import { clientIp, readJson, sendJson } from "../http.mjs";
import { allowRequest } from "../security.mjs";
import { requireUser } from "../auth.mjs";
import { changeStore } from "../store.mjs";
import { adminProperty, cleanText, isEmail, propertyInput } from "../validation.mjs";

/** 掲載申請・問い合わせ等で共通の回数制限（10分間に30回まで）。 */
function allowSubmission(request, response) {
  if (allowRequest(`submission:${clientIp(request)}`, 30, 10 * 60 * 1000)) return true;
  sendJson(response, 429, { error: "送信回数が多すぎます。時間をおいて再度お試しください。" });
  return false;
}

export const submissionRoutes = [
  // 物件の掲載（会員登録・メール確認が必要。本人確認は不要）
  { method: "POST", path: "/api/properties", handler: async ({ request, response }) => {
    if (!allowSubmission(request, response)) return;
    const user = requireUser(request, response, { emailVerified: true });
    if (!user) return;
    const body = await readJson(request);
    const property = propertyInput(body, {}, { hasAccount: true });
    const now = new Date().toISOString();
    const record = { ...property, id: randomUUID(), ownerUserId: user.id, status: "pending", isSample: false, editCode: "", createdAt: now, views: 0, reviewHistory: [{ at: now, action: "submitted", by: "owner", note: "" }] };
    await changeStore((next) => { next.properties.unshift(record); });
    return sendJson(response, 201, { property: adminProperty(record) });
  } },

  // 運営者への問い合わせ（ログインが必要）
  { method: "POST", path: "/api/inquiries", handler: async ({ request, response }) => {
    if (!allowSubmission(request, response)) return;
    const user = requireUser(request, response);
    if (!user) return;
    const body = await readJson(request);
    const email = cleanText(body.email, 254) || user.email;
    const phone = cleanText(body.phone, 60);
    const name = cleanText(body.name, 120) || user.name || "会員";
    const message = cleanText(body.message, 4000);
    if (!name || (!email && !phone) || !message || (email && !isEmail(email))) return sendJson(response, 400, { error: "お名前・連絡先・お問い合わせ内容を確認してください。" });
    const record = { id: randomUUID(), userId: user.id, propertyId: cleanText(body.propertyId, 100), propertyTitle: cleanText(body.propertyTitle, 200), name, email, phone, message, status: "new", createdAt: new Date().toISOString(), kind: ["property", "wish-application", "general"].includes(body.kind) ? body.kind : "general" };
    await changeStore((next) => { next.inquiries.unshift(record); });
    return sendJson(response, 201, { inquiry: record });
  } },


  { method: "POST", path: "/api/reports", handler: async ({ request, response }) => {
    if (!allowSubmission(request, response)) return;
    const body = await readJson(request);
    const propertyId = cleanText(body.propertyId, 100);
    const reason = cleanText(body.reason, 120);
    if (!propertyId || !reason) return sendJson(response, 400, { error: "物件と報告理由を確認してください。" });
    const record = { id: randomUUID(), propertyId, reason, message: cleanText(body.message, 2000), createdAt: new Date().toISOString(), handled: false };
    await changeStore((next) => { next.reports.unshift(record); });
    return sendJson(response, 201, { report: record });
  } },
];

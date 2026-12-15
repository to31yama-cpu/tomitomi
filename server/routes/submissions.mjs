// 利用者からの新規送信：物件の掲載申請、問い合わせ、希望条件、報告。
import { randomUUID } from "node:crypto";
import { clientIp, readJson, sendJson } from "../http.mjs";
import { allowRequest } from "../security.mjs";
import { requireUser } from "../auth.mjs";
import { changeStore, currentStore } from "../store.mjs";
import { adminProperty, cleanText, isEmail, propertyInput } from "../validation.mjs";

/** 掲載申請・問い合わせ等で共通の回数制限（10分間に30回まで）。 */
function allowSubmission(request, response) {
  if (allowRequest(`submission:${clientIp(request)}`, 30, 10 * 60 * 1000)) return true;
  sendJson(response, 429, { error: "送信回数が多すぎます。時間をおいて再度お試しください。" });
  return false;
}

/*
 * 重複投稿の防止（ジモティーで目立つ「同じ物件の連続投稿」を防ぐ）。
 * 同じアカウントで、掲載中・審査中の物件と「市区町村・種類・価格・間取り（または面積）」が同じもの、
 * または市区町村とタイトルが同じものは、新しく載せずに既存の掲載の編集をお願いする。
 */
const ACTIVE = new Set(["pending", "public", "revision", "expired", "hidden"]);
const squash = (text) => String(text || "").normalize("NFKC").replace(/[\s【】\[\]（）()!！☆★♪🉐]/g, "").toLowerCase();
export function ownDuplicate(properties, record) {
  return properties.find((other) => other.ownerUserId === record.ownerUserId && ACTIVE.has(other.status) && other.municipality === record.municipality && (
    squash(other.title) === squash(record.title) ||
    (other.category === record.category && Number(other.price) === Number(record.price) && other.propertyType === record.propertyType
      && (record.floorPlan ? other.floorPlan === record.floorPlan : true) && (record.buildingArea || record.landArea ? other.buildingArea === record.buildingArea && other.landArea === record.landArea : true))));
}
/** 1アカウントの1日の新規掲載の上限（業者の大量投稿を抑える）。 */
const DAILY_LIMIT = 30;

export const submissionRoutes = [
  // 物件の掲載（会員登録・メール確認が必要。本人確認は不要）
  { method: "POST", path: "/api/properties", handler: async ({ request, response }) => {
    if (!allowSubmission(request, response)) return;
    const user = requireUser(request, response, { emailVerified: true });
    if (!user) return;
    const body = await readJson(request);
    const property = propertyInput(body, {}, { hasAccount: true });
    const now = new Date().toISOString();
    if (!allowRequest(`daily-listing:${user.id}`, DAILY_LIMIT, 24 * 60 * 60 * 1000)) return sendJson(response, 429, { error: `新しい掲載は1日${DAILY_LIMIT}件までです。` });
    const record = { ...property, id: randomUUID(), ownerUserId: user.id, status: "pending", isSample: false, editCode: "", createdAt: now, views: 0, reviewHistory: [{ at: now, action: "submitted", by: "owner", note: "" }] };
    const duplicate = ownDuplicate(currentStore().properties, record);
    if (duplicate) return sendJson(response, 409, { error: `同じ物件がすでに掲載（または審査中）です：「${duplicate.title}」。新しく載せ直さず、マイページから掲載中の物件を編集してください。`, code: "duplicate", duplicateId: duplicate.id });
    await changeStore((next) => { next.properties.unshift(record); });
    return sendJson(response, 201, { property: adminProperty(record) });
  } },

  // CSV などからの一括登録（1回50件まで、1日200件まで）。各物件は通常の掲載と同じく審査待ちになる
  { method: "POST", path: "/api/properties/bulk", handler: async ({ request, response }) => {
    const user = requireUser(request, response, { emailVerified: true });
    if (!user) return;
    if (!allowRequest(`bulk-submission:${user.id}`, 4, 24 * 60 * 60 * 1000)) return sendJson(response, 429, { error: "一括登録は1日4回（合計200件）までです。" });
    const body = await readJson(request, 2 * 1024 * 1024);
    const rows = Array.isArray(body.properties) ? body.properties.slice(0, 50) : [];
    if (!rows.length) return sendJson(response, 400, { error: "登録する物件がありません。" });
    const now = new Date().toISOString();
    const results = [];
    const records = [];
    for (const [index, row] of rows.entries()) {
      const property = propertyInput(row, {}, { hasAccount: true });
      if (!property.municipality || !property.propertyType) { results.push({ index, ok: false, error: "市区町村と物件種別が必要です。" }); continue; }
      const record = { ...property, id: randomUUID(), ownerUserId: user.id, status: "pending", isSample: false, editCode: "", createdAt: now, views: 0, entryMethod: "csv", reviewHistory: [{ at: now, action: "submitted", by: "owner", note: "一括登録" }] };
      const duplicate = ownDuplicate([...currentStore().properties, ...records], record);
      if (duplicate) { results.push({ index, ok: false, error: `同じ物件がすでにあります（「${duplicate.title}」）` }); continue; }
      records.push(record);
      results.push({ index, ok: true, id: record.id, title: record.title });
    }
    if (records.length) await changeStore((next) => { next.properties.unshift(...records); });
    return sendJson(response, 201, { results });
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

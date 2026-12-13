// 連絡先開示の申請（申請者）と、承認・見送り（掲載者）。
import { randomUUID } from "node:crypto";
import { allowedContactPurposes, allowedContactTimings, contactRequestLifetimeMs } from "../config.mjs";
import { clientIp, readJson, sendJson } from "../http.mjs";
import { allowOwnerEditAttempt, recordOwnerEditFailure, allowRequest, issueCode, verifyEditCode, verifyRequestCode } from "../security.mjs";
import { changeStore, currentStore } from "../store.mjs";
import { cleanText, isEmail } from "../validation.mjs";

/** 掲載者に見せる申請情報。承認前は申請者の連絡先を掲載者にも見せない。承認で双方の連絡先が開示される。 */
export function ownerContactRequestView(record) {
  const view = { id: record.id, propertyId: record.propertyId, name: record.name, purpose: record.purpose, timing: record.timing, status: record.status, createdAt: record.createdAt };
  if (record.status === "approved") { view.email = record.email; view.phone = record.phone; }
  return view;
}

export const contactRequestRoutes = [
  { method: "POST", path: /^\/api\/properties\/([^/]+)\/contact-requests$/, handler: async ({ request, response, params }) => {
    if (!allowRequest(`contact-request:${clientIp(request)}`, 10, 10 * 60 * 1000)) return sendJson(response, 429, { error: "申請回数が多すぎます。時間をおいて再度お試しください。" });
    const propertyId = decodeURIComponent(params[1]);
    const property = currentStore().properties.find((entry) => entry.id === propertyId && entry.status === "public");
    if (!property) return sendJson(response, 404, { error: "物件が見つかりません。" });
    if ((property.availability || "open") !== "open") return sendJson(response, 409, { error: "現在、この物件は連絡先開示の申請を受け付けていません。" });
    const body = await readJson(request);
    const name = cleanText(body.name, 120);
    const email = cleanText(body.email, 254);
    const phone = cleanText(body.phone, 60);
    const purpose = cleanText(body.purpose, 40);
    const timing = cleanText(body.timing, 40);
    if (!name || !email || !isEmail(email)) return sendJson(response, 400, { error: "お名前とメールアドレスを確認してください。" });
    if (!allowedContactPurposes.has(purpose) || !allowedContactTimings.has(timing)) return sendJson(response, 400, { error: "連絡の目的と時期を選択してください。" });
    const requestCode = await issueCode();
    const record = { id: randomUUID(), propertyId, name, email, phone, purpose, timing, status: "pending", createdAt: new Date().toISOString(), decidedAt: "", requestCodeSalt: requestCode.salt, requestCodeHash: requestCode.hash, requestCodeAlgorithm: requestCode.algorithm };
    await changeStore((next) => { next.contactRequests = Array.isArray(next.contactRequests) ? next.contactRequests : []; next.contactRequests.unshift(record); });
    return sendJson(response, 201, { requestId: record.id, requestCode: requestCode.code, status: record.status });
  } },

  { method: "POST", path: /^\/api\/contact-requests\/([^/]+)\/status$/, handler: async ({ request, response, params }) => {
    if (!allowRequest(`contact-status:${clientIp(request)}`, 30, 15 * 60 * 1000)) return sendJson(response, 429, { error: "確認回数が多すぎます。15分後にもう一度お試しください。" });
    const body = await readJson(request);
    const store = currentStore();
    const record = (store.contactRequests || []).find((entry) => entry.id === decodeURIComponent(params[1]));
    if (!record || !(await verifyRequestCode(record, body.requestCode))) return sendJson(response, 403, { error: "申請コードが一致しません。" });
    const property = store.properties.find((entry) => entry.id === record.propertyId);
    const expired = record.status === "pending" && Date.now() - Date.parse(record.createdAt) > contactRequestLifetimeMs;
    const result = { status: expired ? "declined" : record.status, propertyTitle: property?.title || "" };
    if (record.status === "approved" && property) result.contact = { name: property.contactName || "", email: property.contactEmail || "", phone: property.contactPhone || "" };
    return sendJson(response, 200, result);
  } },

  { method: "POST", path: /^\/api\/properties\/([^/]+)\/contact-requests\/list$/, handler: async ({ request, response, params }) => {
    if (!allowOwnerEditAttempt(request, response, decodeURIComponent(params[1]))) return;
    const body = await readJson(request);
    const propertyId = decodeURIComponent(params[1]);
    const store = currentStore();
    const property = store.properties.find((entry) => entry.id === propertyId);
    if (!property || !(await verifyEditCode(property, body.editCode))) {
      recordOwnerEditFailure(request, decodeURIComponent(params[1]));
      return property ? sendJson(response, 403, { error: "編集コードが一致しません。" }) : sendJson(response, 404, { error: "物件が見つかりません。" });
    }
    const requests = (store.contactRequests || []).filter((entry) => entry.propertyId === propertyId).map(ownerContactRequestView);
    return sendJson(response, 200, { requests });
  } },

  { method: "POST", path: /^\/api\/properties\/([^/]+)\/contact-requests\/([^/]+)\/decision$/, handler: async ({ request, response, params }) => {
    if (!allowOwnerEditAttempt(request, response, decodeURIComponent(params[1]))) return;
    const body = await readJson(request);
    const propertyId = decodeURIComponent(params[1]);
    const requestId = decodeURIComponent(params[2]);
    const property = currentStore().properties.find((entry) => entry.id === propertyId);
    if (!property || !(await verifyEditCode(property, body.editCode))) {
      recordOwnerEditFailure(request, decodeURIComponent(params[1]));
      return property ? sendJson(response, 403, { error: "編集コードが一致しません。" }) : sendJson(response, 404, { error: "物件が見つかりません。" });
    }
    if (!["approved", "declined"].includes(body.decision)) return sendJson(response, 400, { error: "承認または見送りを選択してください。" });
    const updated = await changeStore((next) => {
      next.contactRequests = Array.isArray(next.contactRequests) ? next.contactRequests : [];
      const record = next.contactRequests.find((entry) => entry.id === requestId && entry.propertyId === propertyId);
      if (!record) return null;
      if (record.status === "pending") { record.status = body.decision; record.decidedAt = new Date().toISOString(); }
      return record;
    });
    if (!updated) return sendJson(response, 404, { error: "申請が見つかりません。" });
    return sendJson(response, 200, { request: ownerContactRequestView(updated) });
  } },
];

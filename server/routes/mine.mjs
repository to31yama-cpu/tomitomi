// マイページ：自分が掲載した物件の管理（仕様書 v0.2 の 8・11 章）。
import { listingPeriodMs } from "../config.mjs";
import { readJson, sendJson } from "../http.mjs";
import { allowOwnerEditAttempt, recordOwnerEditFailure, verifyEditCode } from "../security.mjs";
import { requireUser } from "../auth.mjs";
import { changeStore, cleanupOrphanUploads, currentStore } from "../store.mjs";
import { adminProperty, effectiveStatus, propertyInput } from "../validation.mjs";

/** 掲載者に見せる物件（運営者からの修正依頼メモを含む）。 */
function ownerView(property) {
  const view = adminProperty(property);
  const lastReview = [...(property.reviewHistory || [])].reverse().find((entry) => ["revision", "rejected", "hidden"].includes(entry.action));
  const { reviewHistory, reminders, ...rest } = view;
  return { ...rest, reviewNote: lastReview?.note || "", reviewAction: lastReview?.action || "" };
}

function ownedProperty(user, id) {
  return currentStore().properties.find((entry) => entry.id === id && entry.ownerUserId === user.id) || null;
}

export const mineRoutes = [
  { method: "GET", path: "/api/me/properties", handler: ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const properties = currentStore().properties.filter((entry) => entry.ownerUserId === user.id).map(ownerView);
    return sendJson(response, 200, { properties });
  } },

  // 物件情報の編集。掲載中・修正依頼中の物件は、編集後にもう一度審査を受ける
  { method: "PATCH", path: /^\/api\/me\/properties\/([^/]+)$/, handler: async ({ request, response, params }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const id = decodeURIComponent(params[1]);
    const existing = ownedProperty(user, id);
    if (!existing) return sendJson(response, 404, { error: "物件が見つかりません。" });
    if (["sold", "closed", "rejected"].includes(existing.status)) return sendJson(response, 409, { error: "この物件は編集できません。" });
    const body = await readJson(request);
    const updates = propertyInput(body.property || {}, existing, { hasAccount: true });
    const updated = await changeStore((next) => {
      const property = next.properties.find((entry) => entry.id === id);
      Object.assign(property, updates);
      if (["public", "revision", "expired", "hidden"].includes(property.status) || property.status === "pending") {
        property.status = "pending";
        property.reviewHistory = [...(property.reviewHistory || []), { at: new Date().toISOString(), action: "edited", by: "owner", note: "" }];
      }
      return property;
    });
    await cleanupOrphanUploads(existing.images || []);
    return sendJson(response, 200, { property: ownerView(updated) });
  } },

  // 掲載の更新（無料）。今日からさらに90日間掲載する。休止中なら再び掲載中に戻る
  { method: "POST", path: /^\/api\/me\/properties\/([^/]+)\/renew$/, handler: async ({ request, response, params }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const id = decodeURIComponent(params[1]);
    const existing = ownedProperty(user, id);
    if (!existing) return sendJson(response, 404, { error: "物件が見つかりません。" });
    if (!["public", "expired"].includes(effectiveStatus(existing))) return sendJson(response, 409, { error: "掲載中または掲載休止中の物件だけ更新できます。" });
    const updated = await changeStore((next) => {
      const property = next.properties.find((entry) => entry.id === id);
      property.status = "public";
      property.expiresAt = new Date(Date.now() + listingPeriodMs).toISOString();
      property.reminders = {};
      property.reviewHistory = [...(property.reviewHistory || []), { at: new Date().toISOString(), action: "renewed", by: "owner", note: "" }];
      return property;
    });
    return sendJson(response, 200, { property: ownerView(updated) });
  } },

  // 状態の変更：成約済みにする／掲載を終了する／交渉中（表示は変わらない）
  { method: "POST", path: /^\/api\/me\/properties\/([^/]+)\/status$/, handler: async ({ request, response, params }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const id = decodeURIComponent(params[1]);
    const existing = ownedProperty(user, id);
    if (!existing) return sendJson(response, 404, { error: "物件が見つかりません。" });
    const body = await readJson(request);
    const action = ["sold", "closed", "negotiating", "not-negotiating"].includes(body.action) ? body.action : "";
    if (!action) return sendJson(response, 400, { error: "操作を選んでください。" });
    if (["sold", "closed", "rejected"].includes(existing.status)) return sendJson(response, 409, { error: "この物件の状態は変更できません。" });
    const updated = await changeStore((next) => {
      const property = next.properties.find((entry) => entry.id === id);
      if (action === "sold" || action === "closed") property.status = action;
      if (action === "negotiating") property.negotiating = true;
      if (action === "not-negotiating") property.negotiating = false;
      property.reviewHistory = [...(property.reviewHistory || []), { at: new Date().toISOString(), action, by: "owner", note: "" }];
      // 成約・掲載終了したら、進行中のトークは読むだけにする
      if (action === "sold" || action === "closed") for (const talk of next.talks) if (talk.propertyId === id && talk.status === "open") { talk.status = "closed"; talk.closedAt = new Date().toISOString(); }
      return property;
    });
    return sendJson(response, 200, { property: ownerView(updated) });
  } },

  // 以前の方式（編集コード）で掲載した物件を、自分のアカウントに引き継ぐ
  { method: "POST", path: "/api/me/properties/claim", handler: async ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const body = await readJson(request);
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!allowOwnerEditAttempt(request, response, id)) return;
    const property = currentStore().properties.find((entry) => entry.id === id);
    if (!property || property.ownerUserId || !(await verifyEditCode(property, body.editCode))) {
      recordOwnerEditFailure(request, id);
      return sendJson(response, 403, { error: "物件IDまたは編集コードが一致しません（すでに引き継ぎ済みの場合も引き継げません）。" });
    }
    const updated = await changeStore((next) => {
      const target = next.properties.find((entry) => entry.id === id);
      target.ownerUserId = user.id;
      for (const talk of next.talks) if (talk.propertyId === id) talk.ownerUserId = user.id;
      target.reviewHistory = [...(target.reviewHistory || []), { at: new Date().toISOString(), action: "claimed", by: "owner", note: "" }];
      return target;
    });
    return sendJson(response, 200, { property: ownerView(updated) });
  } },
];

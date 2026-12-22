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

/** 掲載中のまま反映してよい変更か（所在地・種別・譲渡のかたち・価格の大きな変更は再審査）。 */
const FIELD_LABELS = { roadWidth: "前面道路の幅", roadDirection: "接道方向", setback: "セットバック", legalRestrictions: "法令上の制限", repairHistory: "修繕履歴", electricity: "電気", verifications: "確認状況", floors: "階数", floorTilt: "床の傾き", exteriorWall: "外壁の劣化", roofCondition: "屋根の劣化", plumbing: "水回りの状態", repairNeed: "修繕の必要性", roadAccess: "接道状況", removalCostNote: "残置物の撤去費用", otherCostNote: "その他の条件付き費用", imageLabels: "写真の撮影場所", deposit: "敷金", keyMoney: "礼金", otherInitialCost: "その他の初期費用", managementFee: "共益費", features: "こだわり条件", availableFrom: "入居時期", contractTerm: "契約期間", leaseType: "契約の種類", recontract: "再契約の考え方", repairTerms: "修繕の分担", diyNote: "DIYの範囲・退去時の扱い", walkMinutes: "駅徒歩", title: "タイトル", description: "物件説明", condition: "状態", images: "写真", price: "価格", ownerContribution: "所有者の費用負担", landArea: "土地面積", buildingArea: "建物面積", floorPlan: "間取り", builtYear: "築年", notes: "備考", parking: "駐車場", utilities: "設備", access: "交通" };
function majorChange(before, after) {
  if (["prefecture", "municipality", "propertyType", "category", "leaseType"].some((key) => String(before[key] ?? "") !== String(after[key] ?? ""))) return true;
  const a = Number(before.price) || 0, b = Number(after.price) || 0;
  if (a !== b && (a === 0 || b === 0 || Math.abs(b - a) / a > 0.3)) return true;
  // 賃貸：初期費用・共益費の値上げは、おとり広告にならないよう再審査する（値下げはそのまま反映）。
  const initial = (p) => ["deposit", "keyMoney", "otherInitialCost", "managementFee"].reduce((sum, key) => sum + (Number(p[key]) || 0), 0);
  if (initial(after) > initial(before)) return true;
  return false;
}
function changedFields(before, after) {
  return Object.keys(after).filter((key) => !["reviewHistory", "liveEdit", "listingStage", "updatedAt"].includes(key) && JSON.stringify(before[key] ?? "") !== JSON.stringify(after[key] ?? "")).map((key) => FIELD_LABELS[key] || "その他の項目");
}

const BULK_ACTIONS = ["renew", "pause", "resume", "negotiating", "not-negotiating", "sold", "closed"];
/** まとめて操作できない理由（できるなら空文字）。 */
function bulkBlocked(action, property, status) {
  if (["sold", "closed", "rejected", "withdrawn"].includes(property.status)) return "成約済み・掲載終了の物件です";
  if (action === "renew") return ["public", "expired"].includes(status) ? "" : "掲載中・休止中の物件だけ更新できます";
  if (action === "pause" || action === "resume" || action === "negotiating" || action === "not-negotiating") return status === "public" ? "" : "掲載中の物件だけ変更できます";
  return "";
}

export const mineRoutes = [
  { method: "GET", path: "/api/me/properties", handler: ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const store = currentStore();
    // 物件ごとのトーク数・未読数（たくさん掲載している人が、反応のある物件をすぐ見つけられるように）
    const talkStats = new Map();
    const ownTalks = (store.talks || []).filter((talk) => talk.ownerUserId === user.id);
    const talkIds = new Set(ownTalks.map((talk) => talk.id));
    const messagesByTalk = new Map();
    for (const message of store.chatMessages || []) if (talkIds.has(message.talkId)) (messagesByTalk.get(message.talkId) || messagesByTalk.set(message.talkId, []).get(message.talkId)).push(message);
    for (const talk of ownTalks) {
      const readAt = talk.lastRead?.owner || "";
      const unread = (messagesByTalk.get(talk.id) || []).filter((message) => message.sender === "requester" && message.createdAt > readAt).length;
      const stat = talkStats.get(talk.propertyId) || { talkCount: 0, talkUnread: 0, lastTalkAt: "" };
      stat.talkCount += 1; stat.talkUnread += unread;
      const last = (messagesByTalk.get(talk.id) || []).at(-1)?.createdAt || talk.createdAt || "";
      if (last > stat.lastTalkAt) stat.lastTalkAt = last;
      talkStats.set(talk.propertyId, stat);
    }
    const properties = store.properties.filter((entry) => entry.ownerUserId === user.id)
      .map((entry) => ({ ...ownerView(entry), ...(talkStats.get(entry.id) || { talkCount: 0, talkUnread: 0, lastTalkAt: "" }) }));
    return sendJson(response, 200, { properties });
  } },

  // 物件情報の編集。
  // 掲載中の物件の小さな変更（説明・写真・面積など）はそのまま公開を続け、運営者が後から確認する（事後確認）。
  // 所在地・種別・譲渡のかたちの変更や、価格の大きな変更（3割を超える）は、もう一度審査を受ける。
  // 修正依頼中・掲載休止中・非公開の物件は、編集後に審査へ回る。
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
      const before = { ...property };
      Object.assign(property, updates);
      if (property.status === "public" && !majorChange(before, property)) {
        const changed = changedFields(before, property);
        if (changed.length) {
          property.liveEdit = { at: new Date().toISOString(), fields: [...new Set([...(property.liveEdit?.fields || []), ...changed])] };
          property.reviewHistory = [...(property.reviewHistory || []), { at: new Date().toISOString(), action: "edited-live", by: "owner", note: changed.join("・") }];
        }
      } else if (["public", "revision", "expired", "hidden"].includes(property.status) || property.status === "pending") {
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
      if (action === "sold" || action === "closed") { property.status = action; property[action === "sold" ? "soldAt" : "closedAt"] = new Date().toISOString(); property.liveEdit = null; }
      if (action === "negotiating") property.negotiating = true;
      if (action === "not-negotiating") property.negotiating = false;
      property.reviewHistory = [...(property.reviewHistory || []), { at: new Date().toISOString(), action, by: "owner", note: "" }];
      // 成約・掲載終了したら、進行中のトークは読むだけにする
      if (action === "sold" || action === "closed") for (const talk of next.talks) if (talk.propertyId === id && talk.status === "open") { talk.status = "closed"; talk.closedAt = new Date().toISOString(); }
      return property;
    });
    return sendJson(response, 200, { property: ownerView(updated) });
  } },

  // まとめて操作（たくさん掲載している人向け）：掲載の更新・受付の一時停止/再開・交渉中・成約済み・掲載終了。
  // 1件ずつ条件を確かめ、できないものは理由つきで返す（全部まとめて失敗にはしない）。
  { method: "POST", path: "/api/me/properties/bulk", handler: async ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const body = await readJson(request);
    const action = BULK_ACTIONS.includes(body.action) ? body.action : "";
    if (!action) return sendJson(response, 400, { error: "操作を選んでください。" });
    const ids = Array.isArray(body.ids) ? [...new Set(body.ids.filter((id) => typeof id === "string" && id.length <= 100))] : [];
    if (!ids.length) return sendJson(response, 400, { error: "物件を選んでください。" });
    if (ids.length > 200) return sendJson(response, 400, { error: "一度に操作できるのは200件までです。" });
    const now = new Date().toISOString();
    const skipped = [];
    const updated = await changeStore((next) => {
      const done = [];
      for (const id of ids) {
        const property = next.properties.find((entry) => entry.id === id && entry.ownerUserId === user.id);
        if (!property) { skipped.push({ id, reason: "見つかりません" }); continue; }
        const status = effectiveStatus(property);
        const reason = bulkBlocked(action, property, status);
        if (reason) { skipped.push({ id, title: property.title, reason }); continue; }
        if (action === "renew") { property.status = "public"; property.expiresAt = new Date(Date.now() + listingPeriodMs).toISOString(); property.reminders = {}; }
        if (action === "pause") property.availability = "paused";
        if (action === "resume") property.availability = "open";
        if (action === "negotiating") property.negotiating = true;
        if (action === "not-negotiating") property.negotiating = false;
        if (action === "sold" || action === "closed") {
          property.status = action; property[action === "sold" ? "soldAt" : "closedAt"] = now; property.liveEdit = null;
          for (const talk of next.talks) if (talk.propertyId === id && talk.status === "open") { talk.status = "closed"; talk.closedAt = now; }
        }
        property.reviewHistory = [...(property.reviewHistory || []), { at: now, action: action === "renew" ? "renewed" : action, by: "owner", note: "まとめて操作" }];
        done.push(property);
      }
      return done;
    });
    return sendJson(response, 200, { properties: updated.map(ownerView), skipped });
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

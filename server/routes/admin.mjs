// 運営者向けAPI。/api/admin/login と /logout 以外は、api.mjs 側でログイン確認を済ませてから呼ばれる。
import { adminPassword, allowedAvailability, allowedInquiryStatus, allowedPropertyStatus, appBaseUrl, listingPeriodMs } from "../config.mjs";
import { clientIp, readJson, sendJson } from "../http.mjs";
import { allowRequest, issueAdminToken, passwordMatches, revokeAdminToken, tokenFor } from "../security.mjs";
import { changeStore, cleanupOrphanUploads, currentStore } from "../store.mjs";
import { adminProperty, cleanText, VERIFY_KEYS, ANSWER_VERIFY_KEYS, SELF_ONLY_VERIFY_KEYS, expertVerification } from "../validation.mjs";
import { appendAudit } from "../audit.mjs";
import { badgesOf, userView } from "../auth.mjs";
import { runListingJobs, runRetentionJobs } from "../jobs.mjs";
import { sendMail } from "../mailer.mjs";
import { reviewChecks } from "../review.mjs";
import { talkSummary } from "./talks.mjs";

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
    const owners = new Map(store.users.map((user) => [user.id, user]));
    return sendJson(response, 200, {
      properties: store.properties.map((property) => {
        const owner = property.ownerUserId ? owners.get(property.ownerUserId) : null;
        return { ...adminProperty(property), checks: reviewChecks(property, store.properties), owner: owner ? { id: owner.id, email: owner.email, name: owner.name, badges: badgesOf(owner) } : null };
      }),
      inquiries: store.inquiries,
      reports: store.reports,
      // トークは件数と状態だけ。内容は運営者にも表示しない（通報されたメッセージだけ個別に確認できる）。
      talks: (store.talks || []).map((talk) => talkSummary(talk, store.chatMessages || [])),
      users: store.users.filter((user) => !user.deletedAt).map((user) => ({ ...userView(user), identity: user.identity || { status: "none" }, suspended: Boolean(user.suspendedAt), propertyCount: store.properties.filter((property) => property.ownerUserId === user.id).length })),
      // 事業者の外部リンク（登録者と通報の有無つき）
      profileLinks: (store.profileLinks || []).map((link) => { const owner = owners.get(link.userId); return { ...link, ownerName: owner?.company?.name || owner?.name || "", ownerEmail: owner?.email || "", profileId: owner?.profileId || "", reported: store.reports.filter((r) => r.kind === "link" && r.linkId === link.id && !r.handled).length }; }),
      outbox: store.outbox.slice(0, 100),
      auditLog: store.auditLog.slice(0, 300),
    });
  } },

  // 審査：公開承認・修正依頼・却下・掲載停止・成約済み・掲載再開
  { method: "POST", path: /^\/api\/admin\/properties\/([^/]+)\/review$/, handler: async ({ request, response, params }) => {
    const id = decodeURIComponent(params[1]);
    const body = await readJson(request);
    const action = ["approve", "revision", "reject", "stop", "sold", "restore", "ack", "ownership", "ownership-clear"].includes(body.action) ? body.action : "";
    if (!action) return sendJson(response, 400, { error: "操作を選んでください。" });
    const note = cleanText(body.note, 1000);
    if ((action === "revision" || action === "reject") && !note) return sendJson(response, 400, { error: "修正依頼・却下の理由を入力してください。" });
    const statusFor = { approve: "public", revision: "revision", reject: "rejected", stop: "hidden", sold: "sold", restore: "public" };
    const updated = await changeStore((next) => {
      const property = next.properties.find((entry) => entry.id === id);
      if (!property) return null;
      // 所有者・売却権限の資料（登記事項証明書・委任状・相続関係資料・共有者の同意など）を確認した印。本人確認とは別。状態は変えない
      if (action === "ownership" || action === "ownership-clear") {
        property.ownershipVerified = action === "ownership";
        property.reviewHistory = [...(property.reviewHistory || []), { at: new Date().toISOString(), action: action === "ownership" ? "ownership-verified" : "ownership-cleared", by: "admin", note }];
        appendAudit(next, { actor: "admin", action: `property.${action}`, target: id, detail: note });
        return property;
      }
      // 掲載中のまま反映された変更（事後確認）を確認済みにする。状態は変えない
      if (action === "ack") {
        property.liveEdit = null;
        property.reviewHistory = [...(property.reviewHistory || []), { at: new Date().toISOString(), action: "acknowledged", by: "admin", note }];
        appendAudit(next, { actor: "admin", action: "property.ack", target: id, detail: note });
        return property;
      }
      property.status = statusFor[action];
      property.liveEdit = null;
      if (action === "sold") property.soldAt = property.soldAt || new Date().toISOString();
      if (action === "approve" || (action === "restore" && !property.expiresAt)) { property.publishedAt = property.publishedAt || new Date().toISOString(); property.expiresAt = new Date(Date.now() + listingPeriodMs).toISOString(); property.reminders = {}; }
      property.reviewHistory = [...(property.reviewHistory || []), { at: new Date().toISOString(), action: action === "approve" ? "approved" : action === "reject" ? "rejected" : action === "stop" ? "hidden" : action, by: "admin", note }];
      appendAudit(next, { actor: "admin", action: `property.${action}`, target: id, detail: note });
      return property;
    });
    if (!updated) return sendJson(response, 404, { error: "物件が見つかりません。" });
    const owner = updated.ownerUserId ? currentStore().users.find((user) => user.id === updated.ownerUserId && user.emailVerified && !user.deletedAt) : null;
    const messages = { approve: "掲載が公開されました（掲載期間は90日です）。", revision: "運営者から修正のお願いがあります。マイページで内容を確認し、修正してください。", reject: "掲載を見送りました。", stop: "運営者により掲載が停止されました。" };
    if (owner && messages[action]) await sendMail({ to: owner.email, subject: `【おうち掲示板】${updated.title}`, text: `${messages[action]}${note ? `\n\n運営者からのメモ：\n${note}` : ""}\n\n${appBaseUrl}/mypage` });
    return sendJson(response, 200, { property: adminProperty(updated) });
  } },

  // 専門家による確認（宅建士・役所・測量など、資料で確かめた内容）を登録する。掲載者の申告とは区別して表示される
  { method: "POST", path: /^\/api\/admin\/properties\/([^/]+)\/verification$/, handler: async ({ request, response, params }) => {
    const id = decodeURIComponent(params[1]);
    const body = await readJson(request);
    const answerKey = ANSWER_VERIFY_KEYS.includes(body.key);
    if ((!VERIFY_KEYS.includes(body.key) && !answerKey) || SELF_ONLY_VERIFY_KEYS.includes(body.key)) return sendJson(response, 400, { error: "その項目は確認済みにできません。" });
    const entry = expertVerification(answerKey ? { ...body, status: "ok" } : body);
    if (!entry) return sendJson(response, 400, { error: "状態を選んでください。" });
    if (entry.status === "conditional" && !["rebuild", "roadAccess"].includes(body.key)) return sendJson(response, 400, { error: "「条件付き」は再建築・接道だけで選べます。" });
    if (["ok", "conditional", "ng"].includes(entry.status) && (!entry.basis || !entry.by)) return sendJson(response, 400, { error: "確認済みにするときは、確認根拠と確認者を入力してください。" });
    const updated = await changeStore((next) => {
      const property = next.properties.find((item) => item.id === id);
      if (!property) return null;
      if (answerKey && !property[body.key]) return { error: "掲載者の回答がない項目は確認済みにできません。" };
      property.verifications = { ...(property.verifications || {}), [body.key]: answerKey ? { ...entry, answer: property[body.key] } : entry };
      property.reviewHistory = [...(property.reviewHistory || []), { at: new Date().toISOString(), action: "expert-verified", by: "admin", note: `${body.key}：${entry.status}（${entry.by}）` }];
      appendAudit(next, { actor: "admin", action: "property.verification", target: id, detail: `${body.key}:${entry.status}` });
      return property;
    });
    if (!updated) return sendJson(response, 404, { error: "物件が見つかりません。" });
    if (updated.error) return sendJson(response, 400, { error: updated.error });
    return sendJson(response, 200, { property: adminProperty(updated) });
  } },

  // 会員の本人確認・宅建業者確認・利用停止
  { method: "POST", path: /^\/api\/admin\/users\/([^/]+)\/(identity|company|suspend)$/, handler: async ({ request, response, params }) => {
    const [, rawId, kind] = params;
    const id = decodeURIComponent(rawId);
    const body = await readJson(request);
    const updated = await changeStore((next) => {
      const user = next.users.find((entry) => entry.id === id && !entry.deletedAt);
      if (!user) return null;
      if (kind === "identity" && ["verified", "rejected"].includes(body.decision)) user.identity = { ...(user.identity || {}), status: body.decision, decidedAt: new Date().toISOString() };
      if (kind === "company" && user.company && ["verified", "rejected"].includes(body.decision)) user.company = { ...user.company, status: body.decision, decidedAt: new Date().toISOString() };
      if (kind === "suspend") {
        user.suspendedAt = body.suspended ? new Date().toISOString() : "";
        if (body.suspended) next.sessions = next.sessions.filter((session) => session.userId !== id);
      }
      appendAudit(next, { actor: "admin", action: `user.${kind}`, target: id, detail: kind === "suspend" ? String(Boolean(body.suspended)) : String(body.decision || "") });
      return user;
    });
    return updated ? sendJson(response, 200, { user: userView(updated) }) : sendJson(response, 404, { error: "会員が見つかりません。" });
  } },

  // 通報されたメッセージの確認（この操作は操作履歴に残る）
  { method: "GET", path: /^\/api\/admin\/reports\/([^/]+)\/message$/, handler: async ({ response, params }) => {
    const id = decodeURIComponent(params[1]);
    const store = currentStore();
    const report = store.reports.find((entry) => entry.id === id && entry.kind === "message");
    const message = report && store.chatMessages.find((entry) => entry.id === report.messageId);
    if (!message) return sendJson(response, 404, { error: "通報されたメッセージが見つかりません。" });
    await changeStore((next) => appendAudit(next, { actor: "admin", action: "report.view-message", target: id, detail: report.talkId }));
    return sendJson(response, 200, { message: { sender: message.sender, text: message.text, createdAt: message.createdAt, attachments: message.attachments || [] } });
  } },

  // 掲載期限の処理をすぐ実行する（通常は1時間ごと）
  { method: "POST", path: "/api/admin/jobs/run", handler: async ({ response }) => sendJson(response, 200, { ...(await runListingJobs()), retention: await runRetentionJobs() }) },

  { method: "POST", path: "/api/admin/reset", handler: async ({ response }) => {
    await changeStore((next) => { next.properties = []; next.inquiries = []; next.wishes = []; next.reports = []; next.talks = []; next.chatMessages = []; next.attachments = []; next.outbox = []; appendAudit(next, { actor: "admin", action: "data.reset", target: "all" }); });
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
      if (property.status === "public" && !property.expiresAt) { property.publishedAt = property.publishedAt || new Date().toISOString(); property.expiresAt = new Date(Date.now() + listingPeriodMs).toISOString(); }
      if (allowedAvailability.has(body.availability)) property.availability = body.availability;
      appendAudit(next, { actor: "admin", action: "property.update", target: id, detail: JSON.stringify({ status: body.status, availability: body.availability }) });
      return property;
    });
    return updated ? sendJson(response, 200, { property: adminProperty(updated) }) : sendJson(response, 404, { error: "物件が見つかりません。" });
  } },

  { method: "DELETE", path: /^\/api\/admin\/properties\/([^/]+)$/, handler: async ({ response, params }) => {
    const id = decodeURIComponent(params[1]);
    const removed = await changeStore((next) => {
      const index = next.properties.findIndex((entry) => entry.id === id);
      if (index < 0) return null;
      // 物件を消すときは、その物件のトークとメッセージも一緒に消す（個人情報を残さない）。
      const talkIds = new Set((next.talks || []).filter((entry) => entry.propertyId === id).map((entry) => entry.id));
      next.talks = (next.talks || []).filter((entry) => !talkIds.has(entry.id));
      next.chatMessages = (next.chatMessages || []).filter((entry) => !talkIds.has(entry.talkId));
      next.attachments = (next.attachments || []).filter((entry) => !talkIds.has(entry.talkId));
      appendAudit(next, { actor: "admin", action: "property.delete", target: id });
      return next.properties.splice(index, 1)[0];
    });
    if (removed) await cleanupOrphanUploads(removed.images || []);
    return removed ? sendJson(response, 200, { ok: true }) : sendJson(response, 404, { error: "物件が見つかりません。" });
  } },

  { method: "PATCH", path: /^\/api\/admin\/(inquiries|reports)\/([^/]+)$/, handler: async ({ request, response, params }) => {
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

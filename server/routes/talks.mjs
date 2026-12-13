// 掲載者と検討者のトーク。連絡先は開示せず、やり取りはすべてサイト内のトークで行います。
//   1. 検討者が物件ページから最初のメッセージを送るとトークが始まる（トークIDとトークコードを発行）
//   2. 入室：掲載者は編集コード、検討者はトークコードで本人確認し、短時間だけ有効なトーク用トークンを受け取る
//   3. 以降の読み込み・送信・終了はトークンで行う（コードを何度も送らない）
// メッセージはデータファイルごと暗号化して保存されます。運営者画面には内容を表示しません。
import { randomBytes, randomUUID } from "node:crypto";
import { clientIp, readJson, sendJson } from "../http.mjs";
import { allowOwnerEditAttempt, allowRequest, issueCode, recordOwnerEditFailure, verifyEditCode, verifyRequestCode } from "../security.mjs";
import { changeStore, currentStore } from "../store.mjs";
import { cleanText } from "../validation.mjs";

const SESSION_LIFETIME_MS = 2 * 60 * 60 * 1000;
const MAX_MESSAGE_LENGTH = 1000;
const MAX_MESSAGES_PER_TALK = 1000;
const sessions = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [token, session] of sessions) if (session.expiresAt <= now) sessions.delete(token);
}, 10 * 60 * 1000).unref();

const findTalk = (talkId) => {
  const store = currentStore();
  const talk = (store.talks || []).find((entry) => entry.id === talkId);
  if (!talk) return null;
  const property = store.properties.find((entry) => entry.id === talk.propertyId);
  return property ? { talk, property } : null;
};

/** Authorization: Bearer のトーク用トークンを確認し、このトークの参加者なら役割（owner / requester）を返す。 */
function sessionFor(request, talkId) {
  const authorization = request.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const session = sessions.get(token);
  if (!session || session.expiresAt <= Date.now() || session.talkId !== talkId) return null;
  return { ...session, token };
}

function openSession(talkId, role) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + SESSION_LIFETIME_MS;
  sessions.set(token, { talkId, role, expiresAt });
  return { token, expiresAt };
}

const messageView = (message) => ({ id: message.id, sender: message.sender, text: message.text, createdAt: message.createdAt });

/** 掲載者の一覧に出すトークの概要（相手の表示名と最新の動きだけ。連絡先は含めない）。 */
export function talkSummary(talk, messages) {
  const own = messages.filter((message) => message.talkId === talk.id);
  const last = own.at(-1);
  return { id: talk.id, propertyId: talk.propertyId, name: talk.name, status: talk.status, createdAt: talk.createdAt, messageCount: own.length, lastMessageAt: last?.createdAt || talk.createdAt, lastSender: last?.sender || "" };
}

function cleanMessage(value) {
  const text = cleanText(value, MAX_MESSAGE_LENGTH + 1);
  if (!text) return { error: "メッセージを入力してください。" };
  if (text.length > MAX_MESSAGE_LENGTH) return { error: `メッセージは${MAX_MESSAGE_LENGTH}文字以内で入力してください。` };
  return { text };
}

export const talkRoutes = [
  // トークを始める（検討者）
  { method: "POST", path: /^\/api\/properties\/([^/]+)\/talks$/, handler: async ({ request, response, params }) => {
    if (!allowRequest(`talk-start:${clientIp(request)}`, 10, 10 * 60 * 1000)) return sendJson(response, 429, { error: "送信回数が多すぎます。時間をおいて再度お試しください。" });
    const propertyId = decodeURIComponent(params[1]);
    const property = currentStore().properties.find((entry) => entry.id === propertyId && entry.status === "public");
    if (!property) return sendJson(response, 404, { error: "物件が見つかりません。" });
    if ((property.availability || "open") !== "open") return sendJson(response, 409, { error: "現在、この物件はトークを受け付けていません。" });
    const body = await readJson(request);
    const name = cleanText(body.name, 40);
    if (!name) return sendJson(response, 400, { error: "表示名を入力してください。" });
    const first = cleanMessage(body.message);
    if (first.error) return sendJson(response, 400, { error: first.error });
    const code = await issueCode();
    const now = new Date().toISOString();
    const talk = { id: randomUUID(), propertyId, name, status: "open", createdAt: now, closedAt: "", requestCodeSalt: code.salt, requestCodeHash: code.hash, requestCodeAlgorithm: code.algorithm };
    const message = { id: randomUUID(), talkId: talk.id, sender: "requester", text: first.text, createdAt: now };
    await changeStore((next) => {
      next.talks = Array.isArray(next.talks) ? next.talks : [];
      next.chatMessages = Array.isArray(next.chatMessages) ? next.chatMessages : [];
      next.talks.unshift(talk);
      next.chatMessages.push(message);
    });
    return sendJson(response, 201, { talkId: talk.id, talkCode: code.code, ...openSession(talk.id, "requester"), propertyTitle: property.title || "", counterpartName: "掲載者", status: "open" });
  } },

  // 掲載者のトーク一覧
  { method: "POST", path: /^\/api\/properties\/([^/]+)\/talks\/list$/, handler: async ({ request, response, params }) => {
    const propertyId = decodeURIComponent(params[1]);
    if (!allowOwnerEditAttempt(request, response, propertyId)) return;
    const body = await readJson(request);
    const store = currentStore();
    const property = store.properties.find((entry) => entry.id === propertyId);
    if (!property || !(await verifyEditCode(property, body.editCode))) {
      recordOwnerEditFailure(request, propertyId);
      return property ? sendJson(response, 403, { error: "編集コードが一致しません。" }) : sendJson(response, 404, { error: "物件が見つかりません。" });
    }
    const talks = (store.talks || []).filter((entry) => entry.propertyId === propertyId).map((talk) => talkSummary(talk, store.chatMessages || []))
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    return sendJson(response, 200, { talks });
  } },

  // 入室（掲載者は編集コード、検討者はトークコード）
  { method: "POST", path: /^\/api\/talks\/([^/]+)\/session$/, handler: async ({ request, response, params }) => {
    const talkId = decodeURIComponent(params[1]);
    const body = await readJson(request);
    const role = body.role === "owner" ? "owner" : body.role === "requester" ? "requester" : "";
    if (!role) return sendJson(response, 400, { error: "参加者の種類を確認してください。" });
    const found = findTalk(talkId);
    if (role === "owner") {
      const targetId = found?.property.id ?? talkId;
      if (!allowOwnerEditAttempt(request, response, targetId)) return;
      if (!found || !(await verifyEditCode(found.property, body.code))) {
        recordOwnerEditFailure(request, targetId);
        return sendJson(response, 403, { error: "トークを開けません。編集コードを確認してください。" });
      }
    } else {
      const allowed = allowRequest(`talk-session:${clientIp(request)}`, 30, 15 * 60 * 1000) && allowRequest(`talk-session-target:${talkId}`, 40, 15 * 60 * 1000);
      if (!allowed) return sendJson(response, 429, { error: "確認回数が多すぎます。15分後にもう一度お試しください。" });
      if (!found || !(await verifyRequestCode(found.talk, body.code))) return sendJson(response, 403, { error: "トークを開けません。トークIDとトークコードを確認してください。" });
    }
    return sendJson(response, 200, {
      ...openSession(talkId, role), role,
      propertyTitle: found.property.title || "",
      // 連絡先は開示しない。検討者には掲載者の名前も出さない。
      counterpartName: role === "owner" ? found.talk.name : "掲載者",
      status: found.talk.status,
    });
  } },

  { method: "GET", path: /^\/api\/talks\/([^/]+)\/messages$/, handler: ({ request, response, params, url }) => {
    const talkId = decodeURIComponent(params[1]);
    const session = sessionFor(request, talkId);
    if (!session) return sendJson(response, 401, { error: "トークの有効期限が切れました。もう一度開いてください。" });
    if (!allowRequest(`talk-read:${session.token}`, 400, 15 * 60 * 1000)) return sendJson(response, 429, { error: "読み込みが多すぎます。少し時間をおいてください。" });
    const found = findTalk(talkId);
    if (!found) return sendJson(response, 404, { error: "このトークは見つかりません。" });
    const after = url.searchParams.get("after") || "";
    const messages = (currentStore().chatMessages || [])
      .filter((message) => message.talkId === talkId && (!after || message.createdAt >= after))
      .map(messageView);
    return sendJson(response, 200, { messages, status: found.talk.status });
  } },

  { method: "POST", path: /^\/api\/talks\/([^/]+)\/messages$/, handler: async ({ request, response, params }) => {
    const talkId = decodeURIComponent(params[1]);
    const session = sessionFor(request, talkId);
    if (!session) return sendJson(response, 401, { error: "トークの有効期限が切れました。もう一度開いてください。" });
    if (!allowRequest(`talk-send:${session.token}`, 20, 60 * 1000)) return sendJson(response, 429, { error: "続けて送信しすぎています。1分ほど待ってから送ってください。" });
    const body = await readJson(request, 16 * 1024);
    const cleaned = cleanMessage(body.text);
    if (cleaned.error) return sendJson(response, 400, { error: cleaned.error });
    const found = findTalk(talkId);
    if (!found) return sendJson(response, 404, { error: "このトークは見つかりません。" });
    if (found.talk.status !== "open") return sendJson(response, 409, { error: "このトークは終了しています。" });
    const message = { id: randomUUID(), talkId, sender: session.role, text: cleaned.text, createdAt: new Date().toISOString() };
    const saved = await changeStore((next) => {
      next.chatMessages = Array.isArray(next.chatMessages) ? next.chatMessages : [];
      if (next.chatMessages.filter((entry) => entry.talkId === talkId).length >= MAX_MESSAGES_PER_TALK) return null;
      next.chatMessages.push(message);
      return message;
    });
    if (!saved) return sendJson(response, 409, { error: "このトークのメッセージ数が上限に達しました。" });
    return sendJson(response, 201, { message: messageView(saved) });
  } },

  // トークを終了（どちらからでも）。終了後も読むことはできるが、送信はできない。
  { method: "POST", path: /^\/api\/talks\/([^/]+)\/close$/, handler: async ({ request, response, params }) => {
    const talkId = decodeURIComponent(params[1]);
    const session = sessionFor(request, talkId);
    if (!session) return sendJson(response, 401, { error: "トークの有効期限が切れました。もう一度開いてください。" });
    const updated = await changeStore((next) => {
      const talk = (next.talks || []).find((entry) => entry.id === talkId);
      if (!talk) return null;
      if (talk.status === "open") { talk.status = "closed"; talk.closedAt = new Date().toISOString(); }
      return talk;
    });
    if (!updated) return sendJson(response, 404, { error: "このトークは見つかりません。" });
    return sendJson(response, 200, { status: updated.status });
  } },
];

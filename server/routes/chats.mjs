// マッチした人同士のトーク。連絡先開示の申請を掲載者が「承認」したペアだけが使えます。
//   1. 入室：掲載者は編集コード、申請者は申請コードで本人確認し、短時間だけ有効なトーク用トークンを受け取る
//   2. 以降の読み込み・送信はトークンで行う（コードを何度も送らない）
// メッセージはデータファイルごと暗号化して保存されます。運営者画面には表示しません。
import { randomBytes, randomUUID } from "node:crypto";
import { clientIp, readJson, sendJson } from "../http.mjs";
import { allowOwnerEditAttempt, allowRequest, recordOwnerEditFailure, verifyEditCode, verifyRequestCode } from "../security.mjs";
import { changeStore, currentStore } from "../store.mjs";
import { cleanText } from "../validation.mjs";

const SESSION_LIFETIME_MS = 2 * 60 * 60 * 1000;
const MAX_MESSAGE_LENGTH = 1000;
const MAX_MESSAGES_PER_CHAT = 1000;
const sessions = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [token, session] of sessions) if (session.expiresAt <= now) sessions.delete(token);
}, 10 * 60 * 1000).unref();

/** トークを開ける状態か（申請が承認済みで、物件が残っている）。 */
function chatTarget(requestId) {
  const store = currentStore();
  const record = (store.contactRequests || []).find((entry) => entry.id === requestId);
  if (!record || record.status !== "approved") return null;
  const property = store.properties.find((entry) => entry.id === record.propertyId);
  if (!property) return null;
  return { record, property };
}

/** Authorization: Bearer のトーク用トークンを確認し、このトークの参加者なら役割（owner / requester）を返す。 */
function sessionFor(request, requestId) {
  const authorization = request.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const session = sessions.get(token);
  if (!session || session.expiresAt <= Date.now() || session.requestId !== requestId) return null;
  return { ...session, token };
}

const messageView = (message) => ({ id: message.id, sender: message.sender, text: message.text, createdAt: message.createdAt });

export const chatRoutes = [
  { method: "POST", path: /^\/api\/chats\/([^/]+)\/session$/, handler: async ({ request, response, params }) => {
    const requestId = decodeURIComponent(params[1]);
    const body = await readJson(request);
    const role = body.role === "owner" ? "owner" : body.role === "requester" ? "requester" : "";
    if (!role) return sendJson(response, 400, { error: "参加者の種類を確認してください。" });
    const target = chatTarget(requestId);
    if (role === "owner") {
      const targetId = target?.property.id ?? requestId;
      if (!allowOwnerEditAttempt(request, response, targetId)) return;
      if (!target || !(await verifyEditCode(target.property, body.code))) {
        recordOwnerEditFailure(request, targetId);
        return sendJson(response, 403, { error: "トークを開けません。編集コードと申請の状態を確認してください。" });
      }
    } else {
      const allowed = allowRequest(`chat-session:${clientIp(request)}`, 30, 15 * 60 * 1000) && allowRequest(`chat-session-target:${requestId}`, 40, 15 * 60 * 1000);
      if (!allowed) return sendJson(response, 429, { error: "確認回数が多すぎます。15分後にもう一度お試しください。" });
      if (!target || !(await verifyRequestCode(target.record, body.code))) return sendJson(response, 403, { error: "トークを開けません。申請コードと申請の状態を確認してください。" });
    }
    const token = randomBytes(32).toString("base64url");
    const expiresAt = Date.now() + SESSION_LIFETIME_MS;
    sessions.set(token, { requestId, role, expiresAt });
    return sendJson(response, 200, {
      token, expiresAt, role,
      propertyTitle: target.property.title || "",
      counterpartName: role === "owner" ? target.record.name : (target.property.contactName || "掲載者"),
    });
  } },

  { method: "GET", path: /^\/api\/chats\/([^/]+)\/messages$/, handler: ({ request, response, params, url }) => {
    const requestId = decodeURIComponent(params[1]);
    const session = sessionFor(request, requestId);
    if (!session) return sendJson(response, 401, { error: "トークの有効期限が切れました。もう一度開いてください。" });
    if (!allowRequest(`chat-read:${session.token}`, 400, 15 * 60 * 1000)) return sendJson(response, 429, { error: "読み込みが多すぎます。少し時間をおいてください。" });
    if (!chatTarget(requestId)) return sendJson(response, 404, { error: "このトークは終了しました。" });
    const after = url.searchParams.get("after") || "";
    const messages = (currentStore().chatMessages || [])
      .filter((message) => message.requestId === requestId && (!after || message.createdAt >= after))
      .map(messageView);
    return sendJson(response, 200, { messages });
  } },

  { method: "POST", path: /^\/api\/chats\/([^/]+)\/messages$/, handler: async ({ request, response, params }) => {
    const requestId = decodeURIComponent(params[1]);
    const session = sessionFor(request, requestId);
    if (!session) return sendJson(response, 401, { error: "トークの有効期限が切れました。もう一度開いてください。" });
    if (!allowRequest(`chat-send:${session.token}`, 20, 60 * 1000)) return sendJson(response, 429, { error: "続けて送信しすぎています。1分ほど待ってから送ってください。" });
    const body = await readJson(request, 16 * 1024);
    const text = cleanText(body.text, MAX_MESSAGE_LENGTH + 1);
    if (!text) return sendJson(response, 400, { error: "メッセージを入力してください。" });
    if (text.length > MAX_MESSAGE_LENGTH) return sendJson(response, 400, { error: `メッセージは${MAX_MESSAGE_LENGTH}文字以内で入力してください。` });
    if (!chatTarget(requestId)) return sendJson(response, 404, { error: "このトークは終了しました。" });
    const message = { id: randomUUID(), requestId, sender: session.role, text, createdAt: new Date().toISOString() };
    const saved = await changeStore((next) => {
      next.chatMessages = Array.isArray(next.chatMessages) ? next.chatMessages : [];
      if (next.chatMessages.filter((entry) => entry.requestId === requestId).length >= MAX_MESSAGES_PER_CHAT) return null;
      next.chatMessages.push(message);
      return message;
    });
    if (!saved) return sendJson(response, 409, { error: "このトークのメッセージ数が上限に達しました。メールや電話で直接やり取りしてください。" });
    return sendJson(response, 201, { message: messageView(saved) });
  } },
];

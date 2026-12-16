// 購入希望者と掲載者のトーク（仕様書 v0.2 の 12・13 章）。連絡先は開示せず、やり取りはサイト内で行う。
//   - 会員のトーク：ログイン＋本人確認済みで最初のメッセージを送れる。返信も本人確認済みの会員だけ
//   - 以前の方式（トークコード／編集コード）で始まったトークも、そのコードで引き続き開ける
//   - 未読・既読、新着メール通知（未読のあいだは1通だけ・読んだら次の新着でまた送る）、メッセージの通報、ファイル添付
// メッセージはデータファイルごと暗号化して保存する。運営者は、通報されたメッセージだけを確認できる。
import { randomBytes, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { appBaseUrl, attachmentsDirectory, maxAttachmentBytes } from "../config.mjs";
import { clientIp, readBuffer, readJson, sendJson } from "../http.mjs";
import { sendMail } from "../mailer.mjs";
import { allowOwnerEditAttempt, allowRequest, recordOwnerEditFailure, verifyEditCode, verifyRequestCode } from "../security.mjs";
import { badgesOf, currentUser, requireUser } from "../auth.mjs";
import { attachmentType, scanAttachment } from "../attachments.mjs";
import { stripImageMetadata } from "../imageMetadata.mjs";
import { changeStore, currentStore } from "../store.mjs";
import { cleanText, effectiveStatus } from "../validation.mjs";

const SESSION_LIFETIME_MS = 2 * 60 * 60 * 1000;
const MAX_MESSAGE_LENGTH = 1000;
const MAX_MESSAGES_PER_TALK = 1000;
const MAX_FILES_PER_MESSAGE = 5;
const RENOTIFY_AFTER_MS = 24 * 60 * 60 * 1000;
const codeSessions = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [token, session] of codeSessions) if (session.expiresAt <= now) codeSessions.delete(token);
}, 10 * 60 * 1000).unref();

const findTalk = (talkId) => {
  const store = currentStore();
  const talk = (store.talks || []).find((entry) => entry.id === talkId);
  if (!talk) return null;
  const property = store.properties.find((entry) => entry.id === talk.propertyId);
  return property ? { talk, property } : null;
};
const userById = (id) => id ? currentStore().users.find((user) => user.id === id && !user.deletedAt) : null;

/**
 * このトークでの自分の役割（owner / requester）。会員はログインで、以前の方式はコードで得た Bearer トークンで判定する。
 * 返信できるのは本人確認済みの会員だけ（以前の方式のトークは従来どおり）。
 */
function participantOf(request, talk) {
  const authorization = request.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (token) {
    const session = codeSessions.get(token);
    if (session && session.expiresAt > Date.now() && session.talkId === talk.id) return { role: session.role, user: null, legacy: true };
    return null;
  }
  const user = currentUser(request);
  if (!user) return null;
  if (talk.requesterUserId === user.id) return { role: "requester", user, legacy: false };
  if (talk.ownerUserId === user.id) return { role: "owner", user, legacy: false };
  return null;
}

const messageView = (message) => ({ id: message.id, sender: message.sender, text: message.text, createdAt: message.createdAt, attachments: message.attachments || [], attachmentsRemoved: message.attachmentsRemoved || 0 });

/** トークの概要（一覧用）。相手の表示名・バッジ・未読数。連絡先は含めない。 */
export function talkSummary(talk, messages, role) {
  const store = currentStore();
  const own = messages.filter((message) => message.talkId === talk.id);
  const last = own.at(-1);
  const readAt = role ? talk.lastRead?.[role] || "" : "";
  const other = role === "owner" ? "requester" : "owner";
  const property = store.properties.find((entry) => entry.id === talk.propertyId);
  const counterpart = role === "owner" ? userById(talk.requesterUserId) : role === "requester" ? userById(talk.ownerUserId) : null;
  return {
    id: talk.id, propertyId: talk.propertyId, propertyTitle: property?.title || "", name: talk.name, status: talk.status, createdAt: talk.createdAt,
    messageCount: own.length, lastMessageAt: last?.createdAt || talk.createdAt, lastSender: last?.sender || "",
    unread: role ? own.filter((message) => message.sender === other && message.createdAt > readAt).length : 0,
    role: role || "", counterpartName: counterpart?.deletedAt ? "退会したユーザー" : role === "owner" ? talk.name : "掲載者", counterpartBadges: badgesOf(counterpart),
    legacy: !talk.requesterUserId,
    // 一覧に出す最新メッセージの冒頭と、物件の写真（掲載中の物件だけ）
    lastMessagePreview: last ? (last.text ? last.text.replace(/\s+/g, " ").slice(0, 60) : "📎 ファイルが送信されました") : "",
    propertyImage: property && effectiveStatus(property) === "public" && Array.isArray(property.images) ? property.images[0] || "" : "",
  };
}

function cleanMessage(value, allowEmpty = false) {
  const text = cleanText(value, MAX_MESSAGE_LENGTH + 1);
  if (!text && !allowEmpty) return { error: "メッセージを入力してください。" };
  if (text.length > MAX_MESSAGE_LENGTH) return { error: `メッセージは${MAX_MESSAGE_LENGTH}文字以内で入力してください。` };
  return { text };
}

/**
 * 相手に「新着メッセージがあります」とメールで知らせる。本文は送らない。
 * 相手がまだ読んでいない新着について、すでに知らせている場合は重ねて送らない（読んだあとの次の新着でまた送る）。
 * 相手がマイページで通知メールをオフにしている場合は送らない。
 */
async function notifyCounterpart(talk, senderRole) {
  const recipientId = senderRole === "requester" ? talk.ownerUserId : talk.requesterUserId;
  const recipient = userById(recipientId);
  if (!recipient?.emailVerified || recipient.notifyEmail === false) return;
  const key = senderRole === "requester" ? "owner" : "requester";
  const current = currentStore().talks.find((entry) => entry.id === talk.id) || talk;
  const notified = current.notifiedAt?.[key] || "";
  const readAt = current.lastRead?.[key] || "";
  // 未読のまま知らせ済みなら送らない（ただし1日たっても未読なら、もう一度だけ知らせる）
  if (notified && notified > readAt && Date.now() - Date.parse(notified) < RENOTIFY_AFTER_MS) return;
  await changeStore((next) => {
    const target = next.talks.find((entry) => entry.id === talk.id);
    target.notifiedAt = { ...(target.notifiedAt || {}), [key]: new Date().toISOString() };
  });
  const property = currentStore().properties.find((entry) => entry.id === talk.propertyId);
  const from = senderRole === "requester" ? `${talk.name || "購入希望者"}さん` : "掲載者";
  await sendMail({
    to: recipient.email,
    subject: "【おうち掲示板】新着メッセージがあります",
    text: `${recipient.name || "会員"}さん\n\n「${property?.title || "物件"}」のトークに、${from}から新着メッセージがあります。\n下のリンクからログインして確認してください。\n\n${appBaseUrl}/talks?t=${talk.id}\n\n※ メッセージの内容は、安全のためメールには載せていません。\n※ 通知メールはマイページの「アカウント」で止められます。`,
  });
}

async function addMessage(talkId, role, text, attachmentIds = []) {
  return changeStore((next) => {
    const talk = next.talks.find((entry) => entry.id === talkId);
    if (!talk || talk.status !== "open") return { error: "このトークは終了しています。", status: 409 };
    if (next.chatMessages.filter((entry) => entry.talkId === talkId).length >= MAX_MESSAGES_PER_TALK) return { error: "このトークのメッセージ数が上限に達しました。", status: 409 };
    const files = attachmentIds.map((id) => next.attachments.find((file) => file.id === id && file.talkId === talkId && file.uploaderRole === role && !file.messageId)).filter(Boolean);
    if (files.length !== attachmentIds.length) return { error: "添付ファイルを確認してください。", status: 400 };
    const message = { id: randomUUID(), talkId, sender: role, text, createdAt: new Date().toISOString(), attachments: files.map((file) => ({ id: file.id, name: file.name, type: file.type, size: file.size })) };
    for (const file of files) file.messageId = message.id;
    next.chatMessages.push(message);
    talk.lastRead = { ...(talk.lastRead || {}), [role]: message.createdAt };
    return { message, talk };
  });
}

export const talkRoutes = [
  // トークを始める（ログイン＋本人確認済みの会員。自分の物件には送れない）
  { method: "POST", path: /^\/api\/properties\/([^/]+)\/talks$/, handler: async ({ request, response, params }) => {
    if (!allowRequest(`talk-start:${clientIp(request)}`, 10, 10 * 60 * 1000)) return sendJson(response, 429, { error: "送信回数が多すぎます。時間をおいて再度お試しください。" });
    const user = requireUser(request, response, { emailVerified: true, identity: true });
    if (!user) return;
    const propertyId = decodeURIComponent(params[1]);
    const property = currentStore().properties.find((entry) => entry.id === propertyId && effectiveStatus(entry) === "public");
    if (!property) return sendJson(response, 404, { error: "物件が見つからないか、現在は問い合わせできません。" });
    if ((property.availability || "open") !== "open") return sendJson(response, 409, { error: "現在、この物件はトークを受け付けていません。" });
    if (property.ownerUserId === user.id) return sendJson(response, 400, { error: "自分の物件にはメッセージを送れません。" });
    const existing = currentStore().talks.find((talk) => talk.propertyId === propertyId && talk.requesterUserId === user.id && talk.status === "open");
    if (existing) return sendJson(response, 409, { error: "この物件とのトークはすでにあります。", talkId: existing.id });
    const body = await readJson(request);
    const first = cleanMessage(body.message);
    if (first.error) return sendJson(response, 400, { error: first.error });
    const now = new Date().toISOString();
    const talk = { id: randomUUID(), propertyId, name: user.name || "購入希望者", requesterUserId: user.id, ownerUserId: property.ownerUserId || "", status: "open", createdAt: now, closedAt: "", lastRead: { requester: now } };
    await changeStore((next) => {
      next.talks.unshift(talk);
      next.chatMessages.push({ id: randomUUID(), talkId: talk.id, sender: "requester", text: first.text, createdAt: now, attachments: [] });
    });
    await notifyCounterpart(talk, "requester");
    return sendJson(response, 201, { talk: talkSummary(talk, currentStore().chatMessages, "requester") });
  } },

  // 自分のトーク一覧（購入希望者として・掲載者として）
  { method: "GET", path: "/api/me/talks", handler: ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const store = currentStore();
    const talks = store.talks.filter((talk) => talk.requesterUserId === user.id || talk.ownerUserId === user.id)
      .map((talk) => talkSummary(talk, store.chatMessages, talk.requesterUserId === user.id ? "requester" : "owner"))
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    return sendJson(response, 200, { talks, unread: talks.reduce((sum, talk) => sum + talk.unread, 0) });
  } },

  // 以前の方式：掲載者が編集コードでトーク一覧を見る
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
    const talks = store.talks.filter((entry) => entry.propertyId === propertyId).map((talk) => talkSummary(talk, store.chatMessages, "owner"))
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    return sendJson(response, 200, { talks });
  } },

  // 以前の方式の入室（掲載者は編集コード、購入希望者はトークコード）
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
    const token = randomBytes(32).toString("base64url");
    const expiresAt = Date.now() + SESSION_LIFETIME_MS;
    codeSessions.set(token, { talkId, role, expiresAt });
    return sendJson(response, 200, { token, expiresAt, role, propertyTitle: found.property.title || "", counterpartName: role === "owner" ? found.talk.name : "掲載者", status: found.talk.status });
  } },

  // メッセージを読む（読んだら既読にする）
  { method: "GET", path: /^\/api\/talks\/([^/]+)\/messages$/, handler: async ({ request, response, params, url }) => {
    const talkId = decodeURIComponent(params[1]);
    const found = findTalk(talkId);
    const me = found && participantOf(request, found.talk);
    if (!me) return sendJson(response, 401, { error: "このトークを開く権限がありません。ログインし直してください。" });
    if (!allowRequest(`talk-read:${me.user?.id || clientIp(request)}:${talkId}`, 400, 15 * 60 * 1000)) return sendJson(response, 429, { error: "読み込みが多すぎます。少し時間をおいてください。" });
    const after = url.searchParams.get("after") || "";
    const all = currentStore().chatMessages.filter((message) => message.talkId === talkId);
    const messages = all.filter((message) => !after || message.createdAt >= after).map(messageView);
    const last = all.at(-1);
    if (last && (found.talk.lastRead?.[me.role] || "") < last.createdAt) {
      await changeStore((next) => { const talk = next.talks.find((entry) => entry.id === talkId); talk.lastRead = { ...(talk.lastRead || {}), [me.role]: last.createdAt }; });
    }
    const other = me.role === "owner" ? "requester" : "owner";
    const counterpart = userById(me.role === "owner" ? found.talk.requesterUserId : found.talk.ownerUserId);
    // 既読の表示はお互いさま：どちらかがオフにしていれば、どちらにも出さない
    const readStatusShared = me.user?.shareReadStatus !== false && counterpart?.shareReadStatus !== false;
    return sendJson(response, 200, {
      messages, status: found.talk.status, role: me.role,
      // 相手がどこまで読んだか（自分のメッセージの「既読」表示に使う）
      counterpartReadAt: readStatusShared ? found.talk.lastRead?.[other] || "" : "",
      readStatusShared,
      propertyTitle: found.property.title || "", counterpartName: counterpart?.deletedAt ? "退会したユーザー" : me.role === "owner" ? found.talk.name : "掲載者", counterpartBadges: badgesOf(counterpart),
      canSend: found.talk.status === "open" && (me.legacy || me.user?.identity?.status === "verified"),
    });
  } },

  { method: "POST", path: /^\/api\/talks\/([^/]+)\/messages$/, handler: async ({ request, response, params }) => {
    const talkId = decodeURIComponent(params[1]);
    const found = findTalk(talkId);
    const me = found && participantOf(request, found.talk);
    if (!me) return sendJson(response, 401, { error: "このトークに送信する権限がありません。ログインし直してください。" });
    if (!me.legacy && me.user.identity?.status !== "verified") return sendJson(response, 403, { error: "返信するには本人確認が必要です。", code: "identity_required" });
    if (!allowRequest(`talk-send:${me.user?.id || clientIp(request)}`, 20, 60 * 1000)) return sendJson(response, 429, { error: "続けて送信しすぎています。1分ほど待ってから送ってください。" });
    const body = await readJson(request, 16 * 1024);
    const attachmentIds = Array.isArray(body.attachmentIds) ? body.attachmentIds.filter((id) => typeof id === "string").slice(0, MAX_FILES_PER_MESSAGE + 1) : [];
    if (attachmentIds.length > MAX_FILES_PER_MESSAGE) return sendJson(response, 400, { error: `添付は1回に${MAX_FILES_PER_MESSAGE}件までです。` });
    if (attachmentIds.length && me.legacy) return sendJson(response, 403, { error: "ファイルの送受信は本人確認済みの会員だけが使えます。" });
    const cleaned = cleanMessage(body.text, attachmentIds.length > 0);
    if (cleaned.error) return sendJson(response, 400, { error: cleaned.error });
    const result = await addMessage(talkId, me.role, cleaned.text, attachmentIds);
    if (result.error) return sendJson(response, result.status, { error: result.error });
    await notifyCounterpart(result.talk, me.role);
    return sendJson(response, 201, { message: messageView(result.message) });
  } },

  // ファイル添付（本人確認済みの会員だけ）。送信前にアップロードし、メッセージ送信時に ID を付ける
  { method: "POST", path: /^\/api\/talks\/([^/]+)\/attachments$/, handler: async ({ request, response, params }) => {
    const talkId = decodeURIComponent(params[1]);
    const found = findTalk(talkId);
    const me = found && participantOf(request, found.talk);
    if (!me || me.legacy) return sendJson(response, 403, { error: "ファイルの送受信は本人確認済みの会員だけが使えます。" });
    if (me.user.identity?.status !== "verified") return sendJson(response, 403, { error: "ファイルを送るには本人確認が必要です。", code: "identity_required" });
    if (found.talk.status !== "open") return sendJson(response, 409, { error: "このトークは終了しています。" });
    if (!allowRequest(`talk-file:${me.user.id}`, 30, 60 * 60 * 1000)) return sendJson(response, 429, { error: "添付が多すぎます。時間をおいてください。" });
    const name = cleanText(decodeURIComponent(String(request.headers["x-file-name"] || "file")), 120).replace(/[\\/:*?"<>|]/g, "_") || "file";
    const data = await readBuffer(request, maxAttachmentBytes);
    if (!data.length) return sendJson(response, 400, { error: "ファイルが空です。" });
    const type = attachmentType(name, data);
    if (!type) return sendJson(response, 415, { error: "添付できるのは JPG・PNG・WebP・PDF・Excel・Word のファイルです。" });
    if (!(await scanAttachment(data, type))) return sendJson(response, 422, { error: "このファイルは安全性を確認できなかったため添付できません。" });
    const stored = type.image ? stripImageMetadata(data, type.extension) : data;
    const id = randomUUID();
    await mkdir(attachmentsDirectory, { recursive: true, mode: 0o700 });
    await writeFile(path.join(attachmentsDirectory, id), stored, { flag: "wx", mode: 0o600 });
    const record = { id, talkId, uploaderRole: me.role, uploaderUserId: me.user.id, name, type: type.mime, size: stored.length, createdAt: new Date().toISOString(), messageId: "" };
    await changeStore((next) => { next.attachments.push(record); });
    return sendJson(response, 201, { attachment: { id, name, type: record.type, size: record.size } });
  } },

  // 添付ファイルのダウンロード（このトークの参加者だけ）
  { method: "GET", path: /^\/api\/talks\/([^/]+)\/attachments\/([0-9a-f-]{36})$/, handler: ({ request, response, params, url }) => {
    const talkId = decodeURIComponent(params[1]);
    const found = findTalk(talkId);
    const me = found && participantOf(request, found.talk);
    if (!me) return sendJson(response, 403, { error: "このファイルを開く権限がありません。" });
    const file = currentStore().attachments.find((entry) => entry.id === params[2] && entry.talkId === talkId && entry.messageId);
    if (!file) return sendJson(response, 404, { error: "ファイルが見つかりません。" });
    const inline = url.searchParams.get("inline") === "1" && file.type.startsWith("image/");
    response.writeHead(200, {
      "Content-Type": file.type, "Content-Length": file.size, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox", "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    });
    createReadStream(path.join(attachmentsDirectory, file.id)).pipe(response);
  } },

  // メッセージの通報（運営者が通報されたメッセージだけを確認できる）
  { method: "POST", path: /^\/api\/talks\/([^/]+)\/messages\/([^/]+)\/report$/, handler: async ({ request, response, params }) => {
    const talkId = decodeURIComponent(params[1]);
    const messageId = decodeURIComponent(params[2]);
    const found = findTalk(talkId);
    const me = found && participantOf(request, found.talk);
    if (!me) return sendJson(response, 403, { error: "通報する権限がありません。" });
    const message = currentStore().chatMessages.find((entry) => entry.id === messageId && entry.talkId === talkId);
    if (!message || message.sender === me.role) return sendJson(response, 400, { error: "相手のメッセージだけを通報できます。" });
    const body = await readJson(request);
    const reason = cleanText(body.reason, 120) || "不適切なメッセージ";
    await changeStore((next) => { next.reports.unshift({ id: randomUUID(), kind: "message", propertyId: found.property.id, talkId, messageId, reason, message: cleanText(body.message, 1000), reporterRole: me.role, createdAt: new Date().toISOString(), handled: false }); });
    return sendJson(response, 201, { ok: true });
  } },

  // トークを終了（どちらからでも）。終了後も読むことはできる
  { method: "POST", path: /^\/api\/talks\/([^/]+)\/close$/, handler: async ({ request, response, params }) => {
    const talkId = decodeURIComponent(params[1]);
    const found = findTalk(talkId);
    const me = found && participantOf(request, found.talk);
    if (!me) return sendJson(response, 401, { error: "このトークを操作する権限がありません。" });
    const updated = await changeStore((next) => {
      const talk = next.talks.find((entry) => entry.id === talkId);
      if (talk.status === "open") { talk.status = "closed"; talk.closedAt = new Date().toISOString(); }
      return talk;
    });
    return sendJson(response, 200, { status: updated.status });
  } },
];

// マイページの「通知」：サイト内通知の一覧。保存済みの記録（トーク・掲載の審査・掲載期限・本人確認）から組み立てる。
// 新しい保存場所は作らず、既読は「最後に通知を開いた日時」だけを会員に記録する。
import { sendJson } from "../http.mjs";
import { requireUser } from "../auth.mjs";
import { changeStore, currentStore } from "../store.mjs";
import { effectiveStatus } from "../validation.mjs";
import { talkSummary } from "./talks.mjs";

const DAY = 24 * 60 * 60 * 1000;

export function notificationsFor(store, user, now = Date.now()) {
  const items = [];
  const push = (item) => items.push(item);
  for (const talk of store.talks.filter((t) => t.requesterUserId === user.id || t.ownerUserId === user.id)) {
    const role = talk.requesterUserId === user.id ? "requester" : "owner";
    const summary = talkSummary(talk, store.chatMessages, role);
    if (summary.unread > 0) push({ id: `talk-${talk.id}-${summary.lastMessageAt}`, kind: "talk", at: summary.lastMessageAt, title: `新しいメッセージが${summary.unread}件あります`, text: `${summary.counterpartName}：${summary.propertyTitle}`, link: `/mypage?tab=talks&talk=${encodeURIComponent(talk.id)}`, important: true });
  }
  for (const property of store.properties.filter((p) => p.ownerUserId === user.id)) {
    const status = effectiveStatus(property, now);
    const last = (property.reviewHistory || []).at(-1);
    const link = `/mypage/properties/${encodeURIComponent(property.id)}`;
    if (status === "revision") push({ id: `rev-${property.id}-${last?.at || ""}`, kind: "review", at: last?.at || property.updatedAt || property.createdAt, title: "運営者から修正のお願いがあります", text: property.title + (last?.note ? `：${last.note}` : ""), link, important: true });
    if (status === "rejected") push({ id: `rej-${property.id}-${last?.at || ""}`, kind: "review", at: last?.at || property.createdAt, title: "掲載を見送りました", text: property.title, link });
    if (property.publishedAt && now - Date.parse(property.publishedAt) < 30 * DAY && status === "public") push({ id: `pub-${property.id}-${property.publishedAt}`, kind: "review", at: property.publishedAt, title: "掲載が公開されました", text: property.title, link: `/properties/${encodeURIComponent(property.id)}` });
    if (status === "public" && property.expiresAt) {
      const days = Math.ceil((Date.parse(property.expiresAt) - now) / DAY);
      if (days <= 30) push({ id: `exp-${property.id}-${days <= 0 ? 0 : days <= 7 ? 7 : 30}`, kind: "expiry", at: new Date(Date.parse(property.expiresAt) - (days <= 7 ? 7 : 30) * DAY).toISOString(), title: days <= 0 ? "今日で掲載期限です" : `掲載期限まであと${days}日です`, text: `${property.title}（更新すると無料でさらに90日掲載できます）`, link: "/mypage?tab=listings", important: days <= 7 });
    }
    if (status === "expired") push({ id: `expd-${property.id}-${property.expiresAt}`, kind: "expiry", at: property.expiresAt, title: "掲載期限が過ぎ、掲載を休止しました", text: `${property.title}（更新すると再開できます）`, link: "/mypage?tab=listings", important: true });
  }
  if (user.identity?.decidedAt && now - Date.parse(user.identity.decidedAt) < 60 * DAY) {
    push({ id: `idv-${user.identity.decidedAt}`, kind: "account", at: user.identity.decidedAt, title: user.identity.status === "verified" ? "本人確認が完了しました" : "本人確認の書類を確認できませんでした", text: user.identity.status === "verified" ? "トークでメッセージを送れるようになりました。" : "アカウント設定から、もう一度書類を送ってください。", link: "/mypage?tab=account", important: user.identity.status !== "verified" });
  }
  const seenAt = user.notificationsSeenAt || "";
  return items.map((item) => ({ ...item, unread: !seenAt || String(item.at) > seenAt }))
    .sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 100);
}

export const notificationRoutes = [
  { method: "GET", path: "/api/me/notifications", handler: ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const items = notificationsFor(currentStore(), user);
    return sendJson(response, 200, { notifications: items, unread: items.filter((item) => item.unread).length });
  } },
  { method: "POST", path: "/api/me/notifications/seen", handler: async ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const at = new Date().toISOString();
    await changeStore((next) => { const entry = next.users.find((u) => u.id === user.id); if (entry) entry.notificationsSeenAt = at; return null; });
    return sendJson(response, 200, { ok: true });
  } },
];

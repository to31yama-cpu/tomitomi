/**
 * 見学モード（開発中だけ）。ログインしていなくても、ログインが必要な画面（マイページ・トーク・掲載フォーム・
 * 物件の編集など）を、架空の「見学用の会員」として見られるようにする。
 *
 * - 見るだけ：画面が読む情報（自分の物件・トーク・通知など）は、このファイルの架空のデータを返す。
 * - 送信・保存はしない：書き込み（メッセージ送信・掲載・編集・設定の変更など）はサーバーに送らず、案内を出して止める。
 * - サーバー側の守りはそのまま：サーバーは今まで通りログインを確かめるので、本物の会員のデータは見えない。
 *
 * 本公開の前に OPEN_PREVIEW を false にする（それだけで元のログイン必須に戻る）。
 */
import type { ChatMessage, Member, MemberTalk, Property } from "../domain/types";
import { SAMPLE_PROPERTIES } from "../domain/samples";
import { RENT_ONLY_MODE } from "../domain/scope";

/** 見学用のやり取りに出す架空の物件（自分の掲載・問い合わせ先） */
const MINE = RENT_ONLY_MODE ? "sample-21" : "sample-19";
const THEIRS = RENT_ONLY_MODE ? "sample-22" : "sample-1";

/** ★ 見学モードを使うか。本公開の前に false にする ★ */
export const OPEN_PREVIEW = true;

const OFF_KEY = "ib-preview-off";
/** この端末で見学モードを止めているか（「見学をやめる」を押したとき） */
export const previewTurnedOff = () => { try { return localStorage.getItem(OFF_KEY) === "1"; } catch { return false; } };
export const setPreviewTurnedOff = (off: boolean) => { try { if (off) localStorage.setItem(OFF_KEY, "1"); else localStorage.removeItem(OFF_KEY); } catch { /* 保存できなくても困らない */ } };

/** いま見学中か（useAuth が見学用の会員を使っているあいだ true） */
let active = false;
export const previewActive = () => active;
export const setPreviewActive = (value: boolean) => { active = value; };

export const PREVIEW_MEMBER_ID = "preview-visitor";
export const PREVIEW_MEMBER: Member = {
  id: PREVIEW_MEMBER_ID, email: "preview@example.invalid", emailVerified: true, name: "見学ユーザー", accountType: "general",
  identityStatus: "verified", company: null, hasPassword: true, googleLinked: false, favorites: [], createdAt: "2026-12-01T00:00:00.000Z",
  notifyEmail: true, shareReadStatus: true, profileId: "sample-c",
  profile: { nickname: "見学ユーザー", bio: "見学モードの架空の会員です。", area: "茨城県", hidden: false },
};

export const PREVIEW_BLOCKED_MESSAGE = "見学モードのため、送信・保存はできません。ログインすると使えます。";

const iso = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();

/** 見学用の「自分の物件」：架空の掲載者（水戸の古家オーナー）のサンプルを、いろいろな状態にして見せる */
function myProperties(): Property[] {
  const ids = RENT_ONLY_MODE ? ["sample-21", "sample-23", "sample-26", "sample-27"] : ["sample-19", "sample-2", "sample-3", "sample-6", "sample-7", "sample-8"];
  const states: Partial<Property>[] = [
    { status: "public" }, { status: "public", negotiating: true }, { status: "pending" },
    { status: "public", availability: "paused" }, { status: "revision" }, { status: "sold" },
  ];
  return ids.map((id, i) => {
    const base = SAMPLE_PROPERTIES.find((p) => p.id === id);
    return base ? { ...base, ...states[i], expiresAt: new Date(Date.now() + (30 - i * 8) * 86_400_000).toISOString() } as Property : null;
  }).filter((p): p is Property => Boolean(p));
}

type DemoTalk = MemberTalk & { messages: ChatMessage[] };
function talks(): DemoTalk[] {
  const p = (id: string) => SAMPLE_PROPERTIES.find((x) => x.id === id);
  const mk = (id: string, propertyId: string, role: "owner" | "requester", counterpartName: string, unread: number, messages: [("owner" | "requester"), string, number][]): DemoTalk => {
    const property = p(propertyId);
    const list = messages.map(([sender, text, ago], i) => ({ id: `${id}-m${i}`, sender, text, createdAt: iso(ago) }));
    const last = list[list.length - 1];
    return {
      id, propertyId, name: counterpartName, status: "open", createdAt: list[0].createdAt, messageCount: list.length,
      lastMessageAt: last.createdAt, lastSender: last.sender, propertyTitle: property?.title || "物件", unread, role,
      counterpartName, counterpartBadges: ["メール確認済み"], legacy: false, lastMessagePreview: last.text.slice(0, 40),
      propertyImage: property?.images?.[0] || "", messages: list,
    };
  };
  return [
    mk("preview-talk-1", MINE, "owner", "つくばの検討者", 1, [
      ["requester", "はじめまして。掲載を見て連絡しました。内見はできますか？（架空のやり取りです）", 180],
      ["owner", "お問い合わせありがとうございます。土日でしたらご案内できます。", 150],
      ["requester", "では今週の土曜の午前はいかがでしょうか。", 20],
    ]),
    mk("preview-talk-2", THEIRS, "requester", "掲載者", 0, [
      ["requester", RENT_ONLY_MODE ? "5年のあと、再契約の相談はできますか？（架空のやり取りです）" : "境界の確定状況について教えてください。（架空のやり取りです）", 2000],
      ["owner", RENT_ONLY_MODE ? "まだ決めていません。親族と話して、決まりしだいお返事します。" : "境界標は一部ありますが、確定測量はしていません。", 1900],
    ]),
  ];
}

const title = (id: string) => SAMPLE_PROPERTIES.find((p) => p.id === id)?.title ?? "物件";
const NOTIFICATIONS = () => [
  { id: "pn-1", kind: "talk", at: iso(20), title: "新しいメッセージ", text: `「${title(MINE)}」につくばの検討者さんからメッセージが届きました（架空）`, link: "/mypage?tab=talks", unread: true },
  { id: "pn-2", kind: "review", at: iso(600), title: "掲載の確認中", text: `「${title(RENT_ONLY_MODE ? "sample-26" : "sample-3")}」の内容を運営者が確認しています（架空）`, link: "/mypage", unread: true },
  { id: "pn-3", kind: "expiry", at: iso(3000), title: "掲載期限が近づいています", text: "掲載期限の7日前です。更新すると期限がのびます（架空）", link: "/mypage", unread: false },
];

/**
 * 見学中のサーバーへの問い合わせの代わり。
 * 返り値：undefined なら本物のサーバーに送る（公開の物件一覧など）。それ以外は見学用の結果。
 * 書き込み（GET 以外）で会員の情報に関わるものは、PreviewBlocked を投げて止める。
 */
export class PreviewBlocked extends Error { constructor() { super(PREVIEW_BLOCKED_MESSAGE); this.name = "PreviewBlocked"; } }

export function previewResponse(path: string, method: string): unknown {
  const url = new URL(path, "http://preview.invalid");
  const p = url.pathname;
  const isGet = method === "GET";
  const memberArea = p === "/api/me" || p.startsWith("/api/me/") || p.startsWith("/api/talks/") || p === "/api/uploads" || p.startsWith("/api/import/")
    || /^\/api\/properties\/[^/]+\/talks/.test(p) || (p === "/api/properties" && !isGet) || p === "/api/properties/bulk" || p === "/api/inquiries" || p === "/api/contact";
  if (!memberArea) return undefined;
  if (!isGet) throw new PreviewBlocked();
  if (p === "/api/me/properties") return { properties: myProperties() };
  if (p === "/api/me/talks") { const list = talks().map(({ messages: _messages, ...talk }) => talk); return { talks: list, unread: list.reduce((sum, t) => sum + t.unread, 0) }; }
  const messages = p.match(/^\/api\/talks\/([^/]+)\/messages$/);
  if (messages) {
    const talk = talks().find((t) => t.id === decodeURIComponent(messages[1]));
    if (!talk) return { messages: [], status: "open", role: "requester", counterpartReadAt: "", propertyTitle: "", counterpartName: "", counterpartBadges: [], canSend: false };
    const after = url.searchParams.get("after") || "";
    return { messages: after ? [] : talk.messages, status: talk.status, role: talk.role, counterpartReadAt: talk.messages[talk.messages.length - 1].createdAt, propertyTitle: talk.propertyTitle, counterpartName: talk.counterpartName, counterpartBadges: talk.counterpartBadges, canSend: true };
  }
  if (p === "/api/me/notifications") { const list = NOTIFICATIONS(); return { notifications: list, unread: list.filter((n) => n.unread).length }; }
  if (p === "/api/me/links") return { links: [], allowed: false };
  return {};
}

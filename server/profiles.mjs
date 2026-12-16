// 公開プロフィール：物件の詳細から「この掲載者のほかの物件」を見られるようにする。
// 公開するのは、会員が自分で決めたニックネーム・自己紹介・活動地域と、運営者が確かめた印（本人確認など）だけ。
// 氏名・メールアドレス・電話番号・会員の内部IDは出さない。
import { badgesOf } from "./auth.mjs";

const PREFECTURES = new Set("北海道,青森県,岩手県,宮城県,秋田県,山形県,福島県,茨城県,栃木県,群馬県,埼玉県,千葉県,東京都,神奈川県,新潟県,富山県,石川県,福井県,山梨県,長野県,岐阜県,静岡県,愛知県,三重県,滋賀県,京都府,大阪府,兵庫県,奈良県,和歌山県,鳥取県,島根県,岡山県,広島県,山口県,徳島県,香川県,愛媛県,高知県,福岡県,佐賀県,長崎県,熊本県,大分県,宮崎県,鹿児島県,沖縄県".split(","));
export const NICKNAME_MAX = 20;
export const BIO_MAX = 500;

/** 自己紹介やニックネームに連絡先を書いていないか（連絡はトークで行う決まり）。 */
export function containsContact(text) {
  const t = String(text || "").normalize("NFKC");
  return /[\w.+-]+@[\w-]+\.[\w.-]+/.test(t) || /0\d{1,4}[-\s(]?\d{1,4}[-\s)]?\d{3,4}/.test(t) || /https?:\/\//i.test(t) || /(line\s*(id)?|ライン\s*id)\s*[:：@]/i.test(t);
}

/** PATCH /api/me の profile を検証して、保存する形にする。問題があればエラー文を返す。 */
export function profileInput(source, current = {}) {
  const next = { ...current };
  if (typeof source.nickname === "string") {
    const nickname = source.nickname.normalize("NFKC").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, NICKNAME_MAX);
    if (/(おうち掲示板|アキマッチ|運営|公式|管理者|admin)/i.test(nickname)) return { error: "そのニックネームは使えません（運営者と間違えられるため）。" };
    if (containsContact(nickname)) return { error: "ニックネームに連絡先は書けません。" };
    next.nickname = nickname;
  }
  if (typeof source.bio === "string") {
    const bio = source.bio.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").trim().slice(0, BIO_MAX);
    if (containsContact(bio)) return { error: "自己紹介に電話番号・メールアドレス・URLなどの連絡先は書けません。連絡はサイト内のトークで行います。" };
    next.bio = bio;
  }
  if (typeof source.area === "string") next.area = PREFECTURES.has(source.area) ? source.area : "";
  if (typeof source.hidden === "boolean") next.hidden = source.hidden;
  return { profile: next };
}

const companyVerified = (user) => user?.company?.status === "verified";

/** 公開しているか（退会・停止・非公開は出さない）。 */
export const profileVisible = (user) => Boolean(user && user.profileId && !user.deletedAt && !user.suspendedAt && !user.profile?.hidden);

/** 表示名：自分で決めたニックネーム → 確認済みの不動産会社名 → 立場だけ。 */
export function displayNameOf(user) {
  const nickname = user?.profile?.nickname?.trim();
  if (nickname) return nickname;
  if (companyVerified(user)) return user.company.name;
  return user?.accountType === "company" ? "不動産会社の掲載者" : "個人の掲載者";
}

/** 物件の一覧・詳細に添える、掲載者への短いリンク情報。 */
export function ownerLink(user) {
  if (!profileVisible(user)) return null;
  return { id: user.profileId, name: displayNameOf(user), business: user.accountType === "company" };
}

/** プロフィールページに出す情報。 */
export function profileCard(user) {
  const since = user.createdAt ? user.createdAt.slice(0, 7) : "";
  return {
    id: user.profileId,
    name: displayNameOf(user),
    business: user.accountType === "company",
    companyName: companyVerified(user) ? user.company.name : "",
    licenseNumber: companyVerified(user) ? user.company.licenseNumber || "" : "",
    badges: badgesOf(user),
    since,
    area: user.profile?.area || "",
    bio: user.profile?.bio || "",
  };
}

/**
 * 返信の早さ：最近90日に受けた問い合わせのうち、24時間以内に返信した割合。
 * 3件未満では数字がぶれるので出さない。
 */
export function replyStats(store, user) {
  const since = Date.now() - 90 * 24 * 60 * 60 * 1000;
  const talks = (store.talks || []).filter((talk) => talk.ownerUserId === user.id && Date.parse(talk.createdAt || 0) >= since);
  if (talks.length < 3) return null;
  const byTalk = new Map();
  for (const message of store.chatMessages || []) if (talks.some((t) => t.id === message.talkId)) (byTalk.get(message.talkId) || byTalk.set(message.talkId, []).get(message.talkId)).push(message);
  let quick = 0;
  for (const talk of talks) {
    const messages = (byTalk.get(talk.id) || []).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const first = messages.find((m) => m.sender === "requester");
    const reply = first && messages.find((m) => m.sender === "owner" && m.createdAt > first.createdAt);
    if (reply && Date.parse(reply.createdAt) - Date.parse(first.createdAt) <= 24 * 60 * 60 * 1000) quick += 1;
  }
  return { total: talks.length, within24h: Math.round((quick / talks.length) * 100) };
}

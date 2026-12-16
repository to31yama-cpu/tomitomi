// 仕様書「SNS・外部リンク連携」：事業者のプロフィールに公式サイト・SNSのURLを載せる（API連携はしない。URLを登録するだけ）。
// 個人の会員は登録できない（連絡先を開示せずトークでやり取りする方針のため）。
import { randomUUID } from "node:crypto";
import definitions from "../src/domain/profileLinks.json" with { type: "json" };
import { cleanText } from "./validation.mjs";

export const LINK_MAX = definitions.max;
const PLATFORMS = new Map(definitions.platforms.map((platform) => [platform.id, platform]));
export const canUseLinks = (user) => Boolean(user && user.accountType === "company" && !user.deletedAt && !user.suspendedAt);

/** URLを確かめる。http/https だけ、ログイン情報入り・空白入り・ホスト名なしは不可。 */
export function checkUrl(value) {
  const text = String(value ?? "").trim();
  if (!text) return { error: "URLを入力してください。" };
  if (text.length > 500) return { error: "URLが長すぎます（500文字まで）。" };
  if (/[\s<>"'`\\]/.test(text)) return { error: "URLに使えない文字が入っています。" };
  let url;
  try { url = new URL(text); } catch { return { error: "URLの形式が正しくありません（https:// から始めてください）。" }; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { error: "http:// か https:// から始まるURLだけ登録できます。" };
  if (url.username || url.password) return { error: "ログイン情報が入ったURLは登録できません。" };
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || host.endsWith(".") || /^[\d.]+$/.test(host) || host === "localhost") return { error: "公開されているサイトのURLを入力してください。" };
  return { url: url.toString(), host };
}

/** 重複を見分けるための形（大文字小文字・末尾のスラッシュ・www の違いを無視）。 */
const sameKey = (url) => { try { const u = new URL(url); return (u.hostname.replace(/^www\./, "") + u.pathname.replace(/\/+$/, "") + u.search).toLowerCase(); } catch { return url; } };

/** 選んだサービスとURLのドメインが合っているか（合わなければ警告だけ出す）。 */
export function domainWarning(platform, host) {
  const domains = PLATFORMS.get(platform)?.domains || [];
  if (!domains.length) return "";
  const bare = host.replace(/^www\.|^m\./, "");
  return domains.some((domain) => bare === domain || bare.endsWith("." + domain)) ? "" : `${PLATFORMS.get(platform).label}のURL（${domains[0]}）ではないようです。`;
}

/** 会員から届いた一覧を検証して保存する形にする。 */
export function cleanLinks(input, userId, existing = []) {
  if (!Array.isArray(input)) return { error: "リンクの形式が正しくありません。" };
  if (input.length > LINK_MAX) return { error: `外部リンクは${LINK_MAX}件まで登録できます。` };
  const now = new Date().toISOString();
  const seen = new Set();
  const links = []; const warnings = [];
  for (const [index, raw] of input.entries()) {
    const platform = PLATFORMS.has(raw?.platform) ? raw.platform : "";
    if (!platform) return { error: `${index + 1}件目：サービスを選んでください。` };
    const checked = checkUrl(raw.url);
    if (checked.error) return { error: `${index + 1}件目：${checked.error}` };
    const key = sameKey(checked.url);
    if (seen.has(key)) return { error: `${index + 1}件目：同じURLがすでに登録されています。` };
    seen.add(key);
    const before = existing.find((link) => link.id === raw.id && link.userId === userId);
    const warning = domainWarning(platform, checked.host);
    if (warning) warnings.push(`${index + 1}件目：${warning}`);
    links.push({
      id: before?.id || randomUUID(), userId, platform, url: checked.url,
      displayName: cleanText(raw.displayName, 40), isPublic: raw.isPublic !== false, sortOrder: index,
      hiddenByAdmin: Boolean(before?.hiddenByAdmin), createdAt: before?.createdAt || now, updatedAt: now,
    });
  }
  return { links, warnings };
}

/** 本人に返す形。 */
export const ownLinkView = (link) => ({ id: link.id, platform: link.platform, url: link.url, displayName: link.displayName, isPublic: link.isPublic, sortOrder: link.sortOrder, hiddenByAdmin: Boolean(link.hiddenByAdmin) });
/** 公開プロフィールに出す形（公開・運営が止めていない・事業者のものだけ）。 */
export function publicLinks(store, user) {
  if (!canUseLinks(user)) return [];
  return (store.profileLinks || []).filter((link) => link.userId === user.id && link.isPublic && !link.hiddenByAdmin)
    .sort((a, b) => a.sortOrder - b.sortOrder).map((link) => ({ id: link.id, platform: link.platform, url: link.url, displayName: link.displayName }));
}

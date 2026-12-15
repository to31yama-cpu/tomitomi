// 投稿のハッシュタグ：今ある情報（こだわり条件・種類・地域・間取り）から作る。押すとその条件で探せる。
import { FEATURES, KINDS, isRent, noDepositKey } from "./rent";
import type { Property } from "./types";

export type Hashtag = { label: string; query: Record<string, string> };

export function hashtagsOf(p: Property, limit = 6): Hashtag[] {
  const tags: Hashtag[] = [];
  const push = (label: string, query: Record<string, string>) => { if (label && !tags.some((t) => t.label === label)) tags.push({ label: label.replace(/[\s・／/]/g, ""), query }); };
  if (!isRent(p.category) && Number(p.price) === 0) push("0円物件", { group: "sale", maxPrice: "0" });
  if (noDepositKey(p) && p.category !== "space") push("敷金礼金0", { noDepositKey: "1" });
  for (const id of p.features || []) { const f = FEATURES.find((x) => x.id === id); if (f) push(f.label, { features: id }); }
  if (p.municipality) push(p.municipality, { prefecture: p.prefecture, municipality: p.municipality });
  const kind = KINDS.find((k) => k.id === p.category);
  if (kind && kind.group === "rent" && p.category !== "rent") push(kind.label, { group: p.category });
  if (p.propertyType === "古民家") push("古民家", { keyword: "古民家" });
  if (p.floorPlan) push(p.floorPlan, { keyword: p.floorPlan });
  return tags.slice(0, limit);
}

export const tagHref = (tag: Hashtag) => "/listings?" + new URLSearchParams(tag.query).toString();

/** 「3日前」のような投稿日の表示。 */
export function timeAgo(iso?: string, now = Date.now()): string {
  if (!iso) return "";
  const t = Date.parse(iso); if (Number.isNaN(t)) return "";
  const min = Math.floor((now - t) / 60000);
  if (min < 1) return "たった今"; if (min < 60) return `${min}分前`;
  const h = Math.floor(min / 60); if (h < 24) return `${h}時間前`;
  const d = Math.floor(h / 24); if (d < 7) return `${d}日前`;
  const dt = new Date(t); return `${dt.getMonth() + 1}月${dt.getDate()}日`;
}

/** 投稿者の表示（名前は公開していないので、立場と確認済みの印で表す）。 */
export function posterOf(p: Property): { initial: string; name: string; verified: string; business: boolean } {
  const badges = p.ownerBadges || [];
  const business = p.listingRole === "business";
  if (p.isSample) return { initial: "例", name: "掲載例", verified: "", business: false };
  return { initial: business ? "社" : "個", name: business ? "不動産会社の投稿" : "個人の投稿", verified: badges.includes("宅建業者確認済み") ? "宅建業者確認済み" : badges.includes("本人確認済み") ? "本人確認済み" : "", business };
}

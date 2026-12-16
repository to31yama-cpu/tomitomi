// 賃貸・シェアハウス・短期賃貸・貸地/駐車場/倉庫と、売買を同じ物件データで扱うための定義と計算。
// 定義は listingKinds.json にまとめ、サーバー（server/validation.mjs）と画面で共通に使う。
import kinds from "./listingKinds.json";
import type { Category, Property } from "./types";

export type KindDefinition = { id: Category; label: string; hint: string; group: "rent" | "sale"; priceLabel: string; unit: string; types: string[] };
export type FeatureDefinition = { id: string; label: string; for: string[] };

export const KINDS = kinds.categories as KindDefinition[];
export const FEATURES = kinds.features as FeatureDefinition[];
export const kindOf = (category: string) => KINDS.find((k) => k.id === category);
export const RENT_CATEGORIES = KINDS.filter((k) => k.group === "rent").map((k) => k.id);
export const SALE_CATEGORIES = KINDS.filter((k) => k.group === "sale").map((k) => k.id);
export const isRent = (category: string) => RENT_CATEGORIES.includes(category as Category);
export const featureLabel = (id: string) => FEATURES.find((f) => f.id === id)?.label ?? "";
export const featuresFor = (category: string) => FEATURES.filter((f) => f.for.includes(category));

/** 探す画面の大きな分類（種類のタブ）。 */
export const GROUP_TABS: { id: string; label: string; categories: Category[] }[] = [
  { id: "", label: "すべて", categories: [] },
  { id: "rent", label: "賃貸", categories: ["rent"] },
  { id: "share", label: "シェアハウス", categories: ["share"] },
  { id: "short-term", label: "短期賃貸", categories: ["short-term"] },
  { id: "space", label: "土地・駐車場・倉庫", categories: ["space"] },
  { id: "sale", label: "売買・譲渡", categories: ["free", "owner-pays", "bargain", "paid-transfer"] },
];

const n = (value: unknown) => { const v = Number(value); return Number.isFinite(v) && v > 0 ? v : 0; };

/** 初期費用（敷金・礼金・その他の合計。家賃は含まない）。 */
export const initialCost = (p: Pick<Property, "deposit" | "keyMoney" | "otherInitialCost">) => n(p.deposit) + n(p.keyMoney) + n(p.otherInitialCost);
/** 入居時に払う目安（初期費用＋最初の家賃・共益費1か月分）。 */
export const moveInTotal = (p: Pick<Property, "price" | "managementFee" | "deposit" | "keyMoney" | "otherInitialCost">) => initialCost(p) + n(p.price) + n(p.managementFee);
/** 敷金・礼金がどちらも0円の賃貸か。 */
export const noDepositKey = (p: Pick<Property, "category" | "deposit" | "keyMoney">) => isRent(p.category) && n(p.deposit) === 0 && n(p.keyMoney) === 0;

/** 駅・バス停からの徒歩分。walkMinutes がなければ交通の文章から読む（「徒歩15分」「歩いて8分」）。 */
export function walkMinutesOf(p: Pick<Property, "walkMinutes" | "access">): number | null {
  if (n(p.walkMinutes)) return n(p.walkMinutes);
  const match = String(p.access || "").normalize("NFKC").match(/(?:徒歩|歩いて)\s*(?:約)?\s*(\d{1,3})\s*分/);
  return match ? Number(match[1]) : null;
}

/** 金額の短い表示（1万円以上は「3.5万円」）。 */
export function shortYen(yen: number): string {
  if (!yen) return "0円";
  if (yen >= 10_000) { const man = yen / 10_000; return `${Number.isInteger(man) ? man : Math.round(man * 100) / 100}万円`; }
  return `${new Intl.NumberFormat("ja-JP").format(yen)}円`;
}

/** 一覧・詳細の価格表示（賃貸は「3.5万円/月」）。 */
export function priceText(p: Pick<Property, "category" | "price" | "rentUnit">): string {
  if (!isRent(p.category)) return shortYen(n(p.price)).replace(/^0円$/, "0円");
  return `${shortYen(n(p.price))}/${p.rentUnit || kindOf(p.category)?.unit || "月"}`;
}

/** 画面共通の価格表示：賃貸は「3.5万円/月」、売買は「1,500,000円」。 */
export function listPrice(p: Pick<Property, "category" | "price" | "rentUnit">): string {
  if (isRent(p.category)) return priceText(p);
  const v = n(p.price);
  return v === 0 ? "0円" : new Intl.NumberFormat("ja-JP").format(v) + "円";
}

/** 公開してよい所在地（都道府県・市区町村・町名やエリア名まで）。詳しい住所は使わない。 */
export const placeOf = (p: { prefecture: string; municipality: string; publicArea?: string }, sep = " ") => [p.prefecture, p.municipality + (p.publicArea ? sep + p.publicArea : "")].join(sep).trim();

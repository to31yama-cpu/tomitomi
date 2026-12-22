// 物件情報の充実度（仕様 v2）：入力されている情報から充実度（%）を計算する。掲載者本人と運営者だけが見る。
// 入力の量を表す目安で、情報の正確さや物件の安全性を保証するものではない。確認済みかどうかで点は変えない。
// 状態：入力済み（filled）／一部（partial：写真の枚数が足りない）／わからない・未確認（unknown：0点・未入力とは別）／該当なし（na：分母から外す）／未入力（empty）
// 固定資産税・税金・諸費用などは評価しない。配点は下の表を変えれば調整できる。
import type { Property } from "./types";
import { isUnknownValue } from "./unknown";
import { isRent } from "./rent";
import { verificationOf, legacyAnswer, type VerifyKey } from "./verification";
import { photoLabelOf } from "./photoGuide";

export type ItemState = "filled" | "partial" | "unknown" | "na" | "empty";
export type CompletenessItem = { key: string; label: string; category: string; weight: number; points: number; state: ItemState; field: string; photo?: boolean };
export type CompletenessCategory = { id: string; label: string; items: CompletenessItem[]; state: "full" | "partial" | "empty" };
export type Completeness = { percent: number; categories: CompletenessCategory[]; missing: CompletenessItem[]; unknown: CompletenessItem[] };

const NA = "該当なし";
const LAND_TYPES = ["土地", "空き地", "駐車場", "倉庫", "資材置き場", "畑・農地"];
type P = Partial<Property> & Record<string, unknown>;
type Score = { state: ItemState; ratio?: number };
const text = (p: P, key: string) => String(p[key] ?? "").trim();
const building = (p: P) => !LAND_TYPES.includes(text(p, "propertyType"));

function textState(value: string): Score {
  if (!value) return { state: "empty" };
  if (value === NA) return { state: "na" };
  if (isUnknownValue(value)) return { state: "unknown" };
  return { state: "filled" };
}
const either = (...scores: Score[]): Score => scores.find((s) => s.state === "filled") || scores.find((s) => s.state === "unknown") || scores[0];
/** 確認状況の項目：状態（可・条件付き・不可・問題なし・問題あり）か、掲載者の具体的な回答があれば入力済み。 */
function verifyState(p: P, key: VerifyKey): Score {
  const v = verificationOf(p, key);
  if (["ok", "conditional", "ng"].includes(v.status)) return { state: "filled" };
  const answer = legacyAnswer(p, key);
  if (answer && !isUnknownValue(answer)) return { state: "filled" };
  if (v.registered || answer) return { state: "unknown" };
  return { state: "empty" };
}
/** 物件説明：文字数だけでなく、同じ文字の繰り返しなどでない、具体的な説明か。 */
export function meaningfulDescription(value: string): boolean {
  const t = value.replace(/\s+/g, "");
  if (t.length < 30) return false;
  if (new Set([...t]).size < 12) return false;
  return /[぀-ヿ一-鿿]{4,}/.test(t);
}
/** 写真のカテゴリごとの枚数。種類を選んでいない写真しかなければ、1枚目を外観とみなす。 */
export function photoCounts(p: P): Map<string, number> {
  const images = Array.isArray(p.images) ? [...new Set(p.images as string[])] : [];
  const labels = (p.imageLabels || {}) as Record<string, string>;
  const counts = new Map<string, number>();
  for (const url of images) { const label = labels[url] ? photoLabelOf(labels[url]) : ""; if (label) counts.set(label, (counts.get(label) || 0) + 1); }
  if (images.length && !counts.has("外観") && !labels[images[0]]) counts.set("外観", 1);
  return counts;
}
/** 写真の点：1枚目と2枚目以上で点が変わる（同じカテゴリは上限まで）。 */
const photo = (one: number, two: number, ...kinds: string[]) => (p: P): Score => {
  const counts = photoCounts(p);
  const n = kinds.reduce((sum, k) => sum + (counts.get(k) || 0), 0);
  if (n === 0) return { state: "empty" };
  const got = n >= 2 ? two : one;
  return got >= two ? { state: "filled" } : { state: "partial", ratio: got / two };
};

type Def = { key: string; label: string; weight: number; field: string; score: (p: P) => Score; when?: (p: P) => boolean; photo?: boolean };
type Cat = { id: string; label: string; items: Def[] };
const has = (fn: (p: P) => boolean) => (p: P): Score => ({ state: fn(p) ? "filled" : "empty" });
const priceGiven = (p: P) => typeof p.price === "number" && Number.isFinite(p.price) && (p.price as number) >= 0 && Boolean(p.category);

/** 売買（空き家）の配点：合計100点。 */
export const SALE_WEIGHTS: Cat[] = [
  { id: "basic", label: "基本情報", items: [
    { key: "price", label: "価格・譲渡条件", weight: 10, field: "price", score: has(priceGiven) },
    { key: "location", label: "公開用所在地", weight: 7, field: "municipality", score: has((p) => Boolean(text(p, "prefecture") && text(p, "municipality"))) },
    { key: "propertyType", label: "物件種別", weight: 3, field: "propertyType", score: has((p) => Boolean(text(p, "propertyType"))) },
    { key: "title", label: "物件タイトル", weight: 2, field: "title", score: has((p) => Boolean(text(p, "title"))) },
    { key: "description", label: "物件説明文", weight: 5, field: "description", score: has((p) => meaningfulDescription(text(p, "description")) || meaningfulDescription(text(p, "condition"))) },
    { key: "occupancy", label: "現況・引き渡し条件", weight: 3, field: "occupancy", score: (p) => either(textState(text(p, "occupancy")), textState(text(p, "handover"))) },
  ] },
  { id: "spec", label: "土地・建物", items: [
    { key: "landArea", label: "土地面積", weight: 4, field: "landArea", score: (p) => textState(text(p, "landArea")) },
    { key: "buildingArea", label: "建物面積", weight: 4, field: "buildingArea", when: building, score: (p) => textState(text(p, "buildingArea")) },
    { key: "builtYear", label: "築年月", weight: 3, field: "builtYear", when: building, score: (p) => textState(text(p, "builtYear")) },
    { key: "structure", label: "建物構造", weight: 2, field: "structure", when: building, score: (p) => textState(text(p, "structure")) },
    { key: "floors", label: "階数", weight: 1, field: "cond-floors", when: building, score: (p) => textState(text(p, "floors")) },
    { key: "rights", label: "土地の権利関係", weight: 1, field: "rights", score: (p) => either(textState(/サンプル/.test(text(p, "rights")) ? "" : text(p, "rights")), textState(text(p, "registry"))) },
  ] },
  { id: "road", label: "接道・再建築", items: [
    // セットバックの有無は「再建築可否」（条件付きで可能）にまとめた
    { key: "rebuild", label: "再建築可否", weight: 8, field: "verify-rebuild", score: (p) => verifyState(p, "rebuild") },
    // 接道状況は 2026-12 に画面から外したので数えない
    // { key: "roadAccess", label: "接道状況", weight: 6, field: "verify-roadAccess", score: (p) => verifyState(p, "roadAccess") },
    { key: "roadWidth", label: "前面道路の幅", weight: 4, field: "cond-roadWidth", score: (p) => textState(text(p, "roadWidth")) },
    { key: "roadDirection", label: "接道方向", weight: 2, field: "cond-roadDirection", score: (p) => textState(text(p, "roadDirection")) },
  ] },
  { id: "condition", label: "建物状態・設備", items: [
    { key: "buildingState", label: "建物の状態", weight: 3, field: "cond-buildingState", when: building, score: (p) => textState(text(p, "buildingState") === "不明" ? "わからない" : text(p, "buildingState")) },
    { key: "roofLeak", label: "雨漏りの有無", weight: 2, field: "verify-roofLeak", when: building, score: (p) => verifyState(p, "roofLeak") },
    { key: "termite", label: "シロアリ被害の有無", weight: 1, field: "cond-termite", when: building, score: (p) => textState(text(p, "termite")) },
    { key: "water", label: "給排水設備", weight: 1, field: "verify-water", score: (p) => either(verifyState(p, "water"), verifyState(p, "sewer")) },
    { key: "power", label: "電気・ガス", weight: 1, field: "cond-electricity", when: building, score: (p) => either(textState(text(p, "electricity")), textState(text(p, "gas"))) },
    { key: "parking", label: "駐車場", weight: 1, field: "parking", score: (p) => textState(/サンプル/.test(text(p, "parking")) ? "" : text(p, "parking")) },
    { key: "leftovers", label: "残置物の有無", weight: 1, field: "cond-leftovers", score: (p) => textState(text(p, "leftovers")) },
  ] },
  { id: "photos", label: "写真", items: [
    { key: "photoExterior", label: "外観の写真", weight: 3, field: "photo-guide", photo: true, score: photo(2, 3, "外観") },
    { key: "photoLiving", label: "リビング・居室の写真", weight: 3, field: "photo-guide", photo: true, when: building, score: photo(2, 3, "リビング・居室") },
    { key: "photoKitchen", label: "キッチンの写真", weight: 2, field: "photo-guide", photo: true, when: building, score: photo(2, 2, "キッチン") },
    { key: "photoBath", label: "浴室の写真", weight: 2, field: "photo-guide", photo: true, when: building, score: photo(2, 2, "浴室") },
    { key: "photoToilet", label: "洗面所・トイレの写真", weight: 2, field: "photo-guide", photo: true, when: building, score: photo(2, 2, "洗面所", "トイレ") },
    { key: "photoOther", label: "その他の室内の写真", weight: 2, field: "photo-guide", photo: true, when: building, score: photo(1, 2, "その他の室内") },
    { key: "photoDamage", label: "損傷・劣化箇所の写真", weight: 2, field: "photo-guide", photo: true, when: building, score: photo(2, 2, "損傷・劣化箇所") },
    { key: "photoYard", label: "庭・駐車場・外構の写真", weight: 1, field: "photo-guide", photo: true, score: photo(1, 1, "庭・駐車場・外構") },
  ] },
  { id: "plan", label: "間取り図", items: [
    { key: "floorPlanImage", label: "間取り図", weight: 8, field: "photo-guide", photo: true, when: building, score: photo(8, 8, "間取り図") },
  ] },
];

/** 家を貸す掲載（シェアハウス・駐車場などを除く） */
const house = (p: P) => p.category === "rent" && building(p);
/** 賃貸の配点（売買用の項目は合わないため別に持つ）。 */
export const RENT_WEIGHTS: Cat[] = [
  { id: "basic", label: "基本情報", items: SALE_WEIGHTS[0].items.filter((d) => d.key !== "occupancy").map((d) => d.key === "price" ? { ...d, label: "家賃・賃料" } : d) },
  { id: "money", label: "費用・契約", items: [
    { key: "initialCostNote", label: "初期費用の内訳", weight: 4, field: "initialCostNote", score: has((p) => Boolean(text(p, "initialCostNote")) || Number(p.deposit) > 0 || Number(p.keyMoney) > 0 || Number(p.otherInitialCost) > 0) },
    { key: "leaseType", label: "契約の種類", weight: 6, field: "leaseType", when: house, score: (p) => textState(text(p, "leaseType")) },
    { key: "contractTerm", label: "契約期間", weight: 4, field: "contractTerm", score: (p) => textState(text(p, "contractTerm")) },
    { key: "availableFrom", label: "入居できる時期", weight: 4, field: "availableFrom", score: (p) => textState(text(p, "availableFrom")) },
    { key: "repairTerms", label: "修繕の分担", weight: 3, field: "repairTerms", when: house, score: (p) => textState(text(p, "repairTerms")) },
  ] },
  { id: "spec", label: "部屋・建物", items: [
    { key: "floorPlan", label: "間取り", weight: 4, field: "floorPlan", when: building, score: (p) => textState(text(p, "floorPlan")) },
    { key: "buildingArea", label: "広さ", weight: 4, field: "buildingArea", score: (p) => textState(text(p, "buildingArea") || text(p, "landArea")) },
    { key: "builtYear", label: "築年", weight: 3, field: "builtYear", when: building, score: (p) => textState(text(p, "builtYear")) },
    { key: "structure", label: "構造", weight: 2, field: "structure", when: building, score: (p) => textState(text(p, "structure")) },
    { key: "access", label: "駅・バス停から", weight: 4, field: "walkMinutesText", score: has((p) => Number(p.walkMinutes) > 0 || Boolean(text(p, "access"))) },
  ] },
  { id: "state", label: "建物の状態", items: [
    { key: "buildingState", label: "建物の状態", weight: 3, field: "cond-buildingState", when: house, score: (p) => textState(text(p, "buildingState") === "不明" ? "わからない" : text(p, "buildingState")) },
    { key: "roofLeak", label: "雨漏りの有無", weight: 3, field: "cond-roofLeak", when: house, score: (p) => textState(text(p, "roofLeak")) },
    { key: "plumbing", label: "水回りの状態", weight: 3, field: "cond-plumbing", when: house, score: (p) => textState(text(p, "plumbing")) },
    { key: "leftovers", label: "残置物の有無", weight: 2, field: "cond-leftovers", when: house, score: (p) => textState(text(p, "leftovers")) },
  ] },
  { id: "condition", label: "設備・条件", items: [
    { key: "features", label: "こだわり条件", weight: 4, field: "features", score: has((p) => Array.isArray(p.features) && (p.features as string[]).length > 0) },
    { key: "parking", label: "駐車場", weight: 2, field: "parking", score: (p) => textState(text(p, "parking")) },
    { key: "utilities", label: "水まわり・ガス", weight: 2, field: "utilities", when: building, score: (p) => either(textState(text(p, "utilities")), textState(text(p, "gas"))) },
  ] },
  { id: "photos", label: "写真", items: [
    { key: "photoExterior", label: "外観の写真", weight: 3, field: "photo-guide", photo: true, score: photo(2, 3, "外観") },
    { key: "photoLiving", label: "部屋の写真", weight: 4, field: "photo-guide", photo: true, when: building, score: photo(3, 4, "リビング・居室", "その他の室内") },
    { key: "photoWater", label: "キッチン・浴室・トイレの写真", weight: 3, field: "photo-guide", photo: true, when: building, score: photo(2, 3, "キッチン", "浴室", "洗面所", "トイレ") },
  ] },
  { id: "plan", label: "間取り図", items: [
    { key: "floorPlanImage", label: "間取り図", weight: 5, field: "photo-guide", photo: true, when: building, score: photo(5, 5, "間取り図") },
  ] },
];

export function completenessOf(p: P): Completeness {
  const defs = isRent(String(p.category || "")) ? RENT_WEIGHTS : SALE_WEIGHTS;
  const categories: CompletenessCategory[] = defs.map((cat) => {
    const items: CompletenessItem[] = cat.items.map((d) => {
      const s = d.when && !d.when(p) ? { state: "na" as ItemState } : d.score(p);
      const points = s.state === "filled" ? d.weight : s.state === "partial" ? d.weight * (s.ratio ?? 0) : 0;
      return { key: d.key, label: d.label, category: cat.label, weight: d.weight, points, state: s.state, field: d.field, photo: d.photo };
    });
    const counted = items.filter((i) => i.state !== "na");
    const full = counted.filter((i) => i.state === "filled").length;
    const any = counted.filter((i) => i.state === "filled" || i.state === "partial").length;
    return { id: cat.id, label: cat.label, items, state: (counted.length && full === counted.length ? "full" : any === 0 ? "empty" : "partial") as CompletenessCategory["state"] };
  }).filter((c) => c.items.some((i) => i.state !== "na"));
  const all = categories.flatMap((c) => c.items).filter((i) => i.state !== "na");
  const total = all.reduce((sum, i) => sum + i.weight, 0);
  const got = all.reduce((sum, i) => sum + i.points, 0);
  return {
    percent: total ? Math.round((got / total) * 100) : 0,
    categories,
    missing: all.filter((i) => i.state === "empty" || i.state === "partial"),
    unknown: all.filter((i) => i.state === "unknown"),
  };
}

/** 購入・入居を考える人に見せる「その他の物件情報」：未掲載と未確認の項目だけ（写真は1枚もないカテゴリだけ）。 */
export function missingForBuyers(p: P): { label: string; status: "未掲載" | "未確認" }[] {
  const result = completenessOf(p);
  return [
    ...result.categories.flatMap((c) => c.items).filter((i) => i.state === "empty").map((i) => ({ label: i.label, status: "未掲載" as const })),
    ...result.unknown.map((i) => ({ label: i.label, status: "未確認" as const })),
  ];
}

export const categoryStateText = { full: "入力済み", partial: "一部未入力", empty: "未入力" } as const;

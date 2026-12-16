// 仕様書「物件投稿情報の充実度」：入力されている情報から充実度（%）を計算する。
// 入力の量を表す目安で、情報の正確さや物件の安全性を保証するものではない。
// 状態：入力済み（filled）／わからない・未確認（unknown：点にしない・未入力とは別に表示）／該当なし（na：計算から外す）／未入力（empty）
import type { Property } from "./types";
import { isUnknownValue } from "./unknown";
import { isRent } from "./rent";
import { verificationOf, legacyAnswer, type VerifyKey } from "./verification";
import { LEGACY_PHOTO_LABELS } from "./photoGuide";

export type ItemState = "filled" | "unknown" | "na" | "empty";
export type CompletenessItem = { key: string; label: string; category: string; weight: number; important?: boolean; state: ItemState; field: string };
export type CompletenessCategory = { id: string; label: string; items: CompletenessItem[]; state: "full" | "partial" | "empty" };
export type Completeness = { percent: number; capped: boolean; categories: CompletenessCategory[]; missing: CompletenessItem[]; unknown: CompletenessItem[] };

const NA = "該当なし";
const LAND_TYPES = ["土地", "空き地", "駐車場", "倉庫", "資材置き場", "畑・農地"];
type P = Partial<Property> & Record<string, unknown>;
const text = (p: P, key: string) => String(p[key] ?? "").trim();
/** 文字の項目の状態。 */
function textState(value: string): ItemState {
  if (!value) return "empty";
  if (value === NA) return "na";
  if (isUnknownValue(value)) return "unknown";
  return "filled";
}
/** 確認状況の項目：確認済み（可・条件付き・不可）か、掲載者の具体的な回答があれば入力済み。 */
function verifyState(p: P, key: VerifyKey): ItemState {
  const v = verificationOf(p, key);
  if (["ok", "conditional", "ng"].includes(v.status)) return "filled";
  const answer = legacyAnswer(p, key);
  if (answer && !isUnknownValue(answer)) return "filled";
  if (v.registered || answer) return "unknown";
  return "empty";
}
/** 写真の撮影場所（種類）。同じ種類は何枚あっても1回だけ数える。 */
function photoKinds(p: P): Set<string> {
  const images = Array.isArray(p.images) ? p.images as string[] : [];
  const labels = (p.imageLabels || {}) as Record<string, string>;
  const kinds = new Set(images.map((url) => labels[url] ? LEGACY_PHOTO_LABELS[labels[url]] || labels[url] : "").filter(Boolean));
  // 種類を選んでいない写真しかないときは、1枚目を外観とみなす（撮影ガイドで1枚目は外観をすすめているため）
  if (images.length && !kinds.has("外観") && !labels[images[0]]) kinds.add("外観");
  return kinds;
}

type Def = { key: string; label: string; weight: number; important?: boolean; field: string; state: (p: P) => ItemState; when?: (p: P) => boolean };
const has = (fn: (p: P) => boolean) => (p: P): ItemState => fn(p) ? "filled" : "empty";
const building = (p: P) => !LAND_TYPES.includes(text(p, "propertyType"));
const photo = (...kinds: string[]) => (p: P): ItemState => { const k = photoKinds(p); return kinds.some((kind) => k.has(kind)) ? "filled" : "empty"; };
const priceGiven = (p: P) => typeof p.price === "number" && Number.isFinite(p.price) && (p.price as number) >= 0 && Boolean(p.category);

const SALE: { id: string; label: string; items: Def[] }[] = [
  { id: "basic", label: "基本情報", items: [
    { key: "title", label: "物件タイトル", weight: 4, field: "title", state: has((p) => Boolean(text(p, "title"))) },
    { key: "propertyType", label: "物件種別", weight: 4, field: "propertyType", state: has((p) => Boolean(text(p, "propertyType"))) },
    { key: "location", label: "所在地", weight: 5, field: "municipality", state: has((p) => Boolean(text(p, "prefecture") && text(p, "municipality"))) },
    { key: "price", label: "価格・譲渡条件", weight: 6, field: "price", state: has(priceGiven) },
    { key: "description", label: "物件説明", weight: 6, important: true, field: "description", state: has((p) => text(p, "description").length >= 20 || text(p, "condition").length >= 20) },
  ] },
  { id: "spec", label: "土地・建物", items: [
    { key: "landArea", label: "土地面積", weight: 4, field: "landArea", state: (p) => textState(text(p, "landArea")) },
    { key: "buildingArea", label: "建物面積", weight: 4, field: "buildingArea", when: building, state: (p) => textState(text(p, "buildingArea")) },
    { key: "floorPlan", label: "間取り", weight: 3, field: "floorPlan", when: building, state: (p) => textState(text(p, "floorPlan")) },
    { key: "builtYear", label: "築年", weight: 3, field: "builtYear", when: building, state: (p) => textState(text(p, "builtYear")) },
    { key: "structure", label: "構造", weight: 3, field: "structure", when: building, state: (p) => textState(text(p, "structure")) },
    { key: "floors", label: "階数", weight: 3, field: "cond-floors", when: building, state: (p) => textState(text(p, "floors")) },
  ] },
  { id: "road", label: "接道・再建築", items: [
    { key: "roadAccess", label: "接道状況", weight: 6, important: true, field: "verify-roadAccess", state: (p) => verifyState(p, "roadAccess") },
    { key: "roadWidth", label: "前面道路の幅", weight: 3, field: "cond-roadWidth", state: (p) => textState(text(p, "roadWidth")) },
    { key: "roadDirection", label: "接道方向", weight: 3, field: "cond-roadDirection", state: (p) => textState(text(p, "roadDirection")) },
    { key: "rebuild", label: "再建築可否", weight: 7, important: true, field: "verify-rebuild", state: (p) => verifyState(p, "rebuild") },
    { key: "setback", label: "セットバック", weight: 3, field: "cond-setback", state: (p) => textState(text(p, "setback")) },
    { key: "legal", label: "法令上の制限", weight: 3, field: "cond-legalRestrictions", state: (p) => { const s = textState(text(p, "legalRestrictions")); return s === "empty" && text(p, "zoning") && !/サンプル/.test(text(p, "zoning")) ? "filled" : s; } },
  ] },
  { id: "condition", label: "建物状態・設備", items: [
    { key: "buildingState", label: "建物の状態", weight: 3, important: true, field: "cond-buildingState", when: building, state: (p) => text(p, "buildingState") === "不明" ? "unknown" : textState(text(p, "buildingState")) },
    { key: "roofLeak", label: "雨漏り", weight: 3, important: true, field: "verify-roofLeak", when: building, state: (p) => verifyState(p, "roofLeak") },
    { key: "termite", label: "シロアリ", weight: 1.5, field: "cond-termite", when: building, state: (p) => textState(text(p, "termite")) },
    { key: "water", label: "上下水道", weight: 2, field: "verify-water", state: (p) => { const a = verifyState(p, "water"), b = verifyState(p, "sewer"); return a === "filled" || b === "filled" ? "filled" : a === "unknown" || b === "unknown" ? "unknown" : "empty"; } },
    { key: "power", label: "電気・ガス", weight: 1.5, field: "cond-electricity", when: building, state: (p) => { const a = textState(text(p, "electricity")), b = textState(text(p, "gas")); return a === "filled" || b === "filled" ? "filled" : a === "unknown" || b === "unknown" ? "unknown" : "empty"; } },
    { key: "parking", label: "駐車場", weight: 1, field: "parking", state: (p) => textState(/サンプル/.test(text(p, "parking")) ? "" : text(p, "parking")) },
    { key: "repairHistory", label: "修繕履歴", weight: 1.5, field: "cond-repairHistory", when: building, state: (p) => textState(text(p, "repairHistory")) },
    { key: "leftovers", label: "残置物", weight: 1.5, field: "cond-leftovers", state: (p) => textState(text(p, "leftovers")) },
  ] },
  { id: "photos", label: "写真・資料", items: [
    { key: "photoExterior", label: "外観の写真", weight: 4, important: true, field: "photo-guide", state: photo("外観", "屋根・外壁") },
    { key: "photoLiving", label: "リビング・居室の写真", weight: 1.5, important: true, field: "photo-guide", when: building, state: photo("リビング", "各部屋") },
    { key: "photoKitchen", label: "キッチンの写真", weight: 1, field: "photo-guide", when: building, state: photo("キッチン") },
    { key: "photoBath", label: "浴室・洗面所の写真", weight: 1, field: "photo-guide", when: building, state: photo("浴室・洗面所") },
    { key: "photoToilet", label: "トイレの写真", weight: 0.5, field: "photo-guide", when: building, state: photo("トイレ") },
    { key: "photoOther", label: "その他内観の写真", weight: 1, field: "photo-guide", when: building, state: photo("玄関", "傷んでいる所") },
    { key: "photoPlan", label: "間取り図", weight: 2, field: "photo-guide", when: building, state: photo("間取り図") },
    { key: "photoArea", label: "周辺環境の写真", weight: 2, field: "photo-guide", state: photo("周辺の様子", "庭", "駐車場") },
    { key: "photoDocs", label: "その他資料", weight: 2, field: "photo-guide", state: photo("資料（図面・書類）") },
  ] },
];

const RENT: { id: string; label: string; items: Def[] }[] = [
  { id: "basic", label: "基本情報", items: SALE[0].items.map((d) => d.key === "price" ? { ...d, label: "家賃・賃料" } : d) },
  { id: "money", label: "費用・契約", items: [
    { key: "initialCostNote", label: "初期費用の内訳", weight: 4, field: "initialCostNote", state: has((p) => Boolean(text(p, "initialCostNote")) || Number(p.deposit) > 0 || Number(p.keyMoney) > 0 || Number(p.otherInitialCost) > 0) },
    { key: "contractTerm", label: "契約期間", weight: 4, field: "contractTerm", state: (p) => textState(text(p, "contractTerm")) },
    { key: "availableFrom", label: "入居できる時期", weight: 4, field: "availableFrom", state: (p) => textState(text(p, "availableFrom")) },
  ] },
  { id: "spec", label: "部屋・建物", items: [
    { key: "floorPlan", label: "間取り", weight: 4, field: "floorPlan", when: building, state: (p) => textState(text(p, "floorPlan")) },
    { key: "buildingArea", label: "広さ", weight: 4, field: "buildingArea", state: (p) => textState(text(p, "buildingArea") || text(p, "landArea")) },
    { key: "builtYear", label: "築年", weight: 3, field: "builtYear", when: building, state: (p) => textState(text(p, "builtYear")) },
    { key: "structure", label: "構造", weight: 2, field: "structure", when: building, state: (p) => textState(text(p, "structure")) },
    { key: "access", label: "駅・バス停から", weight: 4, field: "walkMinutesText", state: has((p) => Number(p.walkMinutes) > 0 || Boolean(text(p, "access"))) },
  ] },
  { id: "condition", label: "設備・条件", items: [
    { key: "features", label: "こだわり条件", weight: 4, field: "features", state: has((p) => Array.isArray(p.features) && (p.features as string[]).length > 0) },
    { key: "parking", label: "駐車場", weight: 2, field: "parking", state: (p) => textState(text(p, "parking")) },
    { key: "utilities", label: "水まわり・ガス", weight: 2, field: "utilities", when: building, state: (p) => { const a = textState(text(p, "utilities")), b = textState(text(p, "gas")); return a === "filled" || b === "filled" ? "filled" : a === "unknown" || b === "unknown" ? "unknown" : "empty"; } },
    { key: "buildingState", label: "部屋の状態", weight: 2, field: "cond-buildingState", when: building, state: (p) => textState(text(p, "buildingState") === "不明" ? "わからない" : text(p, "buildingState")) },
  ] },
  { id: "photos", label: "写真", items: [
    { key: "photoExterior", label: "外観の写真", weight: 4, important: true, field: "photo-guide", state: photo("外観", "屋根・外壁") },
    { key: "photoInside", label: "室内の写真", weight: 6, important: true, field: "photo-guide", when: building, state: photo("リビング", "各部屋", "キッチン", "浴室・洗面所", "トイレ", "玄関") },
    { key: "photoPlan", label: "間取り図", weight: 3, field: "photo-guide", when: building, state: photo("間取り図") },
    { key: "photoArea", label: "周辺環境の写真", weight: 2, field: "photo-guide", state: photo("周辺の様子", "庭", "駐車場") },
  ] },
];

/** 重要な項目が入っていないときの上限（充実度が高く見えすぎないように）。 */
export const CAP_WHEN_IMPORTANT_MISSING = 80;

export function completenessOf(p: P): Completeness {
  const defs = isRent(String(p.category || "")) ? RENT : SALE;
  const categories: CompletenessCategory[] = defs.map((cat) => {
    const items = cat.items.filter((d) => !d.when || d.when(p)).map((d) => ({ key: d.key, label: d.label, category: cat.label, weight: d.weight, important: d.important, field: d.field, state: d.state(p) }));
    const counted = items.filter((i) => i.state !== "na");
    const filled = counted.filter((i) => i.state === "filled").length;
    return { id: cat.id, label: cat.label, items, state: filled === counted.length ? "full" : filled === 0 ? "empty" : "partial" };
  });
  const all = categories.flatMap((c) => c.items).filter((i) => i.state !== "na");
  const total = all.reduce((sum, i) => sum + i.weight, 0);
  const got = all.filter((i) => i.state === "filled").reduce((sum, i) => sum + i.weight, 0);
  let percent = total ? Math.round((got / total) * 100) : 0;
  const importantMissing = all.some((i) => i.important && i.state !== "filled");
  const capped = importantMissing && percent > CAP_WHEN_IMPORTANT_MISSING;
  if (capped) percent = CAP_WHEN_IMPORTANT_MISSING;
  return { percent, capped, categories, missing: all.filter((i) => i.state === "empty"), unknown: all.filter((i) => i.state === "unknown") };
}

export const completenessMessage = (percent: number) => percent >= 85 ? "入力情報が充実しています。" : percent >= 60 ? "主な情報は入っています。" : percent >= 35 ? "まだ載っていない情報があります。" : "載っている情報はまだ少なめです。";
export const categoryStateText = { full: "入力済み", partial: "一部未入力", empty: "未入力" } as const;

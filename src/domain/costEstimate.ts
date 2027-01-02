// 「実際にかかる費用の目安」の計算。物件価格のほかに、登記・税金・片付け・解体・リフォームの概算を足す。
// 数字はすべて目安。税率は 2026年12月時点の制度（下の RATES）にもとづく。制度が変わったらここを直す。
import type { Property } from "./types";

export const RATES = {
  /** 登録免許税（売買による所有権移転）。土地は特例 1.5%（2029年3月31日まで）、建物は本則 2% */
  registrationLand: 0.015,
  registrationBuilding: 0.02,
  /** 住宅用の家屋で条件（床面積50㎡以上、1982年以降の建築または耐震基準に適合 等）を満たすときの建物の軽減税率 */
  registrationBuildingReduced: 0.003,
  /** 不動産取得税。土地・住宅とも 3%（2027年3月31日まで）、宅地は評価額の2分の1が課税標準 */
  acquisitionLand: 0.03,
  acquisitionBuilding: 0.03,
  acquisitionLandBaseRatio: 0.5,
  /** 免税点：土地の評価額10万円未満、売買で取得した家屋12万円未満は課税されない */
  acquisitionExemptLand: 100_000,
  acquisitionExemptBuilding: 120_000,
  /** 司法書士報酬（売買の所有権移転登記）の目安。全国平均は約5万円 */
  scrivenerFee: 50_000,
  /** 解体費の坪単価の目安（木造3〜5万円、鉄骨4〜7万円、鉄筋コンクリート6〜8万円の中ほど） */
  demolitionPerTsubo: { wood: 40_000, steel: 55_000, concrete: 70_000 },
} as const;

/** 片付け（残置物の撤去）の目安。間取りの部屋数で決める（業者の公開料金の中ほど）。 */
export function clearanceEstimate(floorPlan: string): number {
  const rooms = Number((floorPlan.match(/(\d+)/) || [])[1] || 0);
  if (!rooms || /^1(R|K)$/i.test(floorPlan.trim())) return rooms ? 50_000 : 300_000;
  if (rooms === 1) return 100_000;
  if (rooms === 2) return 180_000;
  if (rooms === 3) return 300_000;
  return 400_000;
}

export type Structure = keyof typeof RATES.demolitionPerTsubo;
export function structureOf(text: string): Structure {
  if (/鉄筋|RC|コンクリート/i.test(text)) return "concrete";
  if (/鉄骨|S造/i.test(text)) return "steel";
  return "wood";
}

/** 「86」「86㎡」「約86.5m2」などから数値（㎡）を取り出す。 */
export function areaOf(text: string | undefined): number {
  const value = Number(String(text || "").replace(/,/g, "").match(/\d+(\.\d+)?/)?.[0] || 0);
  return Number.isFinite(value) ? value : 0;
}

export type CostInput = {
  price: number;
  ownerContribution: number;
  /** 固定資産税評価額（土地・建物）。分からなければ null（税金は計算しない） */
  landValuation: number | null;
  buildingValuation: number | null;
  /** 建物の登録免許税の軽減（0.3%）の条件に当てはまる */
  buildingReduced: boolean;
  /** 登記を司法書士に頼む */
  useScrivener: boolean;
  clearance: number;
  includeClearance: boolean;
  demolition: number;
  includeDemolition: boolean;
  renovation: number;
};

export type CostLine = { key: string; label: string; amount: number | null; note: string };

/** 物件の情報から、計算の初期値を作る。 */
export function defaultCostInput(property: Property): CostInput {
  const floorArea = areaOf(property.buildingArea);
  const tsubo = floorArea / 3.30579;
  const hasLeftovers = !/なし|撤去済/.test(property.leftovers || "") && Boolean(property.leftovers || property.occupancy === "空き家");
  return {
    price: Math.max(0, property.price || 0),
    ownerContribution: Math.max(0, property.ownerContribution || 0),
    landValuation: null,
    buildingValuation: null,
    buildingReduced: false,
    useScrivener: true,
    clearance: clearanceEstimate(property.floorPlan || ""),
    includeClearance: hasLeftovers,
    demolition: Math.round((tsubo * RATES.demolitionPerTsubo[structureOf(property.structure || "")]) / 10_000) * 10_000,
    includeDemolition: false,
    renovation: 0,
  };
}

/** 費用の内訳と合計。合計は「物件価格＋諸費用−所有者の費用負担」。評価額が分からない税金は合計に入れない。 */
export function estimateCosts(input: CostInput): { lines: CostLine[]; total: number; taxesKnown: boolean } {
  const land = input.landValuation;
  const building = input.buildingValuation;
  const taxesKnown = land !== null && building !== null;
  const registration = taxesKnown
    ? Math.floor((land * RATES.registrationLand + building * (input.buildingReduced ? RATES.registrationBuildingReduced : RATES.registrationBuilding)) / 100) * 100
    : null;
  const acquisition = taxesKnown
    ? Math.floor(((land >= RATES.acquisitionExemptLand ? land * RATES.acquisitionLandBaseRatio * RATES.acquisitionLand : 0) +
        (building >= RATES.acquisitionExemptBuilding ? building * RATES.acquisitionBuilding : 0)) / 100) * 100
    : null;
  const lines: CostLine[] = [
    { key: "price", label: "物件価格", amount: input.price, note: "" },
    { key: "registration", label: "登録免許税（名義変更の税金）", amount: registration, note: taxesKnown ? "土地は評価額の1.5%、建物は2%（条件を満たす住宅は0.3%）" : "固定資産税評価額を入れると計算します" },
    { key: "scrivener", label: "司法書士への報酬", amount: input.useScrivener ? RATES.scrivenerFee : 0, note: input.useScrivener ? "名義変更の手続きを頼む場合の目安" : "自分で登記する場合は不要" },
    { key: "acquisition", label: "不動産取得税（あとで届く税金）", amount: acquisition, note: taxesKnown ? "多めに見た上限の目安。中古住宅の控除などで下がる・かからないことも多い" : "固定資産税評価額を入れると計算します" },
    { key: "clearance", label: "片付け（残置物の撤去）", amount: input.includeClearance ? input.clearance : 0, note: input.includeClearance ? "間取りからの目安。家財の量で大きく変わります" : "含めない" },
    { key: "demolition", label: "解体", amount: input.includeDemolition ? input.demolition : 0, note: input.includeDemolition ? "建物面積×坪単価の目安。付帯工事・アスベスト調査は別" : "含めない" },
    { key: "renovation", label: "リフォーム・修繕", amount: input.renovation, note: input.renovation ? "" : "必要なら金額を入れてください" },
  ];
  if (input.ownerContribution > 0) lines.push({ key: "contribution", label: "所有者の費用負担（差し引き）", amount: -input.ownerContribution, note: "掲載者が負担すると書いている金額" });
  const total = lines.reduce((sum, line) => sum + (line.amount || 0), 0);
  return { lines, total, taxesKnown };
}

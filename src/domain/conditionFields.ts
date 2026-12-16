// 仕様書 v0.4「物件情報」「空き家の問題点可視化」：状態・権利の項目と、その答えから分かる問題点タグ。
// どの項目も「わからない」を選べる。保存する値は 未入力（""）／わからない／回答 の3つを区別する。
import type { Property } from "./types";
import { isUnknownValue } from "./unknown";
import { normalizeSpecialNoteTags } from "./specialNotes";
import { verificationTags } from "./verification";

export const UNKNOWN = "わからない";
export type Tone = "good" | "warn" | "bad" | "unknown" | "empty" | "plain";
export type ConditionKey =
  | "floors" | "roofLeak" | "termite" | "floorTilt" | "exteriorWall" | "roofCondition" | "plumbing" | "repairNeed" | "leftovers" | "buildingState"
  | "rebuild" | "roadAccess" | "boundary" | "utilities" | "gas" | "inheritanceRegistration" | "registry" | "taxAmount"
  | "roadWidth" | "roadDirection" | "setback" | "legalRestrictions" | "repairHistory" | "electricity";

export type ConditionField = {
  key: ConditionKey; label: string; section: "basic" | "building" | "land";
  /** 押して選べる候補（「わからない」は自動で付く）。なしなら自由入力だけ */
  choices?: string[];
  /** 良い・注意・悪いの見分け（表示の色分けに使う。断定ではなく掲載者の回答の言い方の分類） */
  tone?: (value: string) => Tone;
  /** 建物がない（土地・駐車場など）ときは聞かない */
  building?: boolean;
  /** 「該当なし」も選べる */
  na?: boolean;
  placeholder?: string;
};

const match = (good: RegExp, bad: RegExp, warn?: RegExp) => (value: string): Tone =>
  bad.test(value) ? "bad" : warn && warn.test(value) ? "warn" : good.test(value) ? "good" : "plain";

export const CONDITION_FIELDS: ConditionField[] = [
  { key: "floors", label: "階数", section: "basic", building: true, choices: ["平屋", "2階建て", "3階建て以上"], placeholder: "例：2階建て" },
  { key: "buildingState", label: "建物の状態", section: "building", building: true, tone: match(/すぐ住める/, /大規模|解体/, /一部修繕/) },
  { key: "roofLeak", label: "雨漏り", section: "building", building: true, choices: ["なし", "あり", "過去にあり（修繕済み）"], tone: match(/^なし|修繕済/, /^あり/) },
  { key: "termite", label: "シロアリ", section: "building", building: true, choices: ["なし", "あり", "過去にあり（駆除済み）"], tone: match(/^なし|駆除済/, /^あり/) },
  { key: "floorTilt", label: "床の傾き", section: "building", building: true, choices: ["なし", "あり", "一部あり"], tone: match(/^なし/, /^あり/, /一部/) },
  { key: "exteriorWall", label: "外壁の劣化", section: "building", building: true, choices: ["目立たない", "劣化あり", "補修が必要"], tone: match(/目立たない|^なし/, /補修が必要/, /劣化あり/) },
  { key: "roofCondition", label: "屋根の劣化", section: "building", building: true, choices: ["目立たない", "劣化あり", "修繕が必要"], tone: match(/目立たない|^なし/, /修繕が必要/, /劣化あり/) },
  { key: "plumbing", label: "水回りの状態", section: "building", building: true, choices: ["使える", "一部修理が必要", "使えない・交換が必要"], tone: match(/^使える/, /使えない|交換/, /一部/) },
  { key: "repairNeed", label: "修繕の必要性", section: "building", building: true, choices: ["不要", "一部必要", "大規模に必要"], tone: match(/不要/, /大規模/, /一部/) },
  { key: "electricity", label: "電気", section: "building", building: true, choices: ["使える", "止めている（再開できる）", "引き込みなし"], tone: match(/^使える/, /引き込みなし/, /止めている/) },
  { key: "repairHistory", label: "修繕履歴", section: "building", building: true, na: true, choices: ["なし"], placeholder: "例：2018年に屋根を葺き替え" },
  { key: "leftovers", label: "残置物", section: "building", choices: ["なし", "あり（処分予定）", "あり（そのまま引き渡し）", "相談"], tone: match(/^なし/, /そのまま/, /^あり|相談/) },
  { key: "rebuild", label: "再建築", section: "land", building: true, choices: ["再建築可", "再建築不可"], tone: match(/再建築可/, /不可/) },
  { key: "roadAccess", label: "接道状況", section: "land", choices: ["公道に接している", "私道に接している", "接道に問題あり"], tone: match(/公道/, /問題/, /私道/) },
  { key: "roadWidth", label: "前面道路の幅", section: "land", na: true, choices: ["4m以上", "2m以上4m未満", "2m未満"], tone: match(/4m以上/, /2m未満/, /4m未満/), placeholder: "例：約4.5m" },
  { key: "roadDirection", label: "接道方向", section: "land", choices: ["北", "東", "南", "西", "角地（2方向以上）"] },
  { key: "setback", label: "セットバック", section: "land", na: true, choices: ["不要", "必要"], tone: match(/不要/, /^$/, /必要/), placeholder: "例：約0.5m必要" },
  { key: "legalRestrictions", label: "法令上の制限", section: "land", na: true, choices: ["特になし", "市街化調整区域", "建築協定あり"], placeholder: "例：建ぺい率60%・容積率200%" },
  { key: "boundary", label: "境界確定", section: "land", choices: ["確定済み", "一部確定", "未確定"], tone: match(/^確定済/, /^未確定/, /一部/) },
  { key: "utilities", label: "上下水道", section: "land", choices: ["上下水道", "浄化槽", "井戸", "汲み取り式トイレ"], placeholder: "例：公営水道・浄化槽" },
  { key: "gas", label: "ガス", section: "land", building: true, choices: ["都市ガス", "プロパンガス", "オール電化", "なし"] },
  { key: "inheritanceRegistration", label: "相続登記", section: "land", choices: ["相続登記済み", "相続登記未了", "相続ではない"], tone: match(/済み|相続ではない/, /未了/) },
  { key: "registry", label: "登記情報", section: "land", placeholder: "例：土地・建物とも単独名義" },
  { key: "taxAmount", label: "固定資産税", section: "land", placeholder: "例：年間 約4万円" },
];

export const NOT_APPLICABLE = "該当なし";
export const conditionChoices = (field: ConditionField) => [...(field.choices || []), UNKNOWN, ...(field.na ? [NOT_APPLICABLE] : [])];

/** 表示用の値と見分け（未入力・わからない・回答済み）。 */
export function conditionView(field: ConditionField, value: string | undefined): { text: string; tone: Tone } {
  const raw = String(value ?? "").trim();
  if (!raw) return { text: "未入力", tone: "empty" };
  if (isUnknownValue(raw)) return { text: UNKNOWN, tone: "unknown" };
  if (field.key === "buildingState" && raw === "不明") return { text: UNKNOWN, tone: "unknown" };
  if (raw === NOT_APPLICABLE) return { text: NOT_APPLICABLE, tone: "plain" };
  return { text: raw, tone: field.tone ? field.tone(raw) : "plain" };
}

/** 掲載者の回答から分かる問題点タグ（自動で付く。回答を変えれば消える）。 */
export function answeredTags(p: Partial<Property> & Record<string, unknown>): string[] {
  const v = (key: string) => String(p[key] ?? "").trim();
  const tags: string[] = [];
  const add = (cond: boolean, id: string) => { if (cond) tags.push(id); };
  add(/^あり/.test(v("roofLeak")), "roof-leak");
  add(/^あり/.test(v("termite")), "termite");
  add(/^あり|一部あり/.test(v("floorTilt")), "floor-tilt");
  add(/劣化あり|補修が必要/.test(v("exteriorWall")), "exterior-wear");
  add(/修繕が必要/.test(v("roofCondition")), "roof-repair");
  add(/一部修理|使えない|交換/.test(v("plumbing")), "plumbing-repair");
  add(/大規模/.test(v("repairNeed")) || /大規模な修繕/.test(v("buildingState")), "full-renovation");
  add(/解体/.test(v("buildingState")), "demolition");
  add(/再建築不可/.test(v("rebuild")), "no-rebuild");
  add(/問題/.test(v("roadAccess")), "road-access-check");
  add(/^未確定/.test(v("boundary")), "boundary-unconfirmed");
  add(/未了/.test(v("inheritanceRegistration")), "inheritance-unregistered");
  add(/^あり/.test(v("leftovers")), "leftover-items");
  add(v("handover") === "即時", "immediate");
  add(v("handover") === "相談", "handover-consult");
  tags.push(...verificationTags(p));
  return tags;
}

/** 物件の問題点タグ＝掲載者が選んだタグ＋回答から分かるタグ。 */
export function problemTagsOf(p: Property): string[] {
  return normalizeSpecialNoteTags([...normalizeSpecialNoteTags(p.specialNoteTags, p.specialNotes), ...answeredTags(p as Property & Record<string, unknown>)]);
}

/** 修繕が必要そうか（検索の「修繕必要」）。 */
export const needsRepair = (p: Property) => /一部必要|大規模/.test(String((p as Record<string, unknown>).repairNeed ?? "")) || /修繕/.test(p.buildingState || "") || problemTagsOf(p).some((t) => ["roof-leak", "roof-repair", "plumbing-repair", "full-renovation", "exterior-wear"].includes(t));

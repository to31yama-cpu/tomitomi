// 掲載フォーム各画面で共通の小さな部品と選択肢。
import { LuBedDouble, LuCalendarDays, LuHouse, LuKeyRound, LuSquareParking } from "react-icons/lu";
import type { IconType } from "react-icons";
import { kindOf } from "../../domain/rent";
import { useEffect, useRef, type ReactNode } from "react";
import type { ListingDraft } from "../../domain/listingDraft";
import { isUnknownValue } from "../../domain/unknown";
import { CONDITION_FIELDS, conditionChoices, type ConditionKey } from "../../domain/conditionFields";
import { BUILDING_STATES } from "../../domain/filters";
import { Field } from "../../components/ui";
import { ACTIVE_GROUPS, RENT_HOME_TYPES, RENT_ONLY_MODE } from "../../domain/scope";

export type DraftProps = { draft: ListingDraft; update: (patch: Partial<ListingDraft>) => void };

export const PROPERTY_TYPES = ["戸建て", "古民家", "土地", "空き地", "マンション", "店舗", "倉庫", "その他"];
/** 載せるもの（賃貸・売買など）に合わせた物件種別の選択肢。 */
export const typesFor = (draft: Pick<ListingDraft, "listingGroup">) => RENT_ONLY_MODE ? RENT_HOME_TYPES : draft.listingGroup && draft.listingGroup !== "sale" ? kindOf(draft.listingGroup)?.types ?? PROPERTY_TYPES : PROPERTY_TYPES;
/** 「何を載せますか？」の選択肢。 */
const ALL_GROUP_CHOICES: { value: ListingDraft["listingGroup"]; icon: IconType; label: string; hint: string }[] = [
  { value: "rent", icon: LuKeyRound, label: "部屋・家を貸す", hint: "空き家の一戸建てを貸す" },
  { value: "sale", icon: LuHouse, label: "家・土地を売る・譲る", hint: "0円譲渡・有償譲渡・通常売買" },
  { value: "share", icon: LuBedDouble, label: "シェアハウス", hint: "個室・相部屋の入居者募集" },
  { value: "short-term", icon: LuCalendarDays, label: "短期で貸す", hint: "マンスリー・ウィークリー" },
  { value: "space", icon: LuSquareParking, label: "土地・駐車場・倉庫を貸す", hint: "月極駐車場・貸地・倉庫・畑" },
];
/** 掲載できる種類（いま扱っている種類だけ。src/domain/scope.ts） */
export const GROUP_CHOICES = ALL_GROUP_CHOICES.filter((choice) => ACTIVE_GROUPS.includes(choice.value));
/** 「わからない」：素人の掲載者が分からない項目で止まらないよう、選ぶ項目にはすべてこの選択肢を用意する。 */
export const UNKNOWN_CHOICE = "わからない";
export const OCCUPANCY_OPTIONS = ["空き家", "居住中", "賃貸中", "その他", UNKNOWN_CHOICE];
export const HANDOVER_OPTIONS = ["相談", "即時", "相続整理後", "解体後", UNKNOWN_CHOICE];
/** 詳細情報の選択肢（自由入力もできる）。 */
export const DETAIL_CHOICES: Record<string, string[]> = {
  roofLeak: ["なし", "あり", "過去にあり（修繕済み）", UNKNOWN_CHOICE],
  termite: ["なし", "あり", "過去にあり（駆除済み）", UNKNOWN_CHOICE],
  rebuild: ["再建築可", "再建築不可", UNKNOWN_CHOICE],
  inheritanceRegistration: ["相続登記済み", "相続登記未了", "相続ではない", UNKNOWN_CHOICE],
  boundary: ["確定済み", "未確定", "一部確定", UNKNOWN_CHOICE],
  leftovers: ["なし", "あり（処分予定）", "あり（そのまま引き渡し）", "相談", UNKNOWN_CHOICE],
  gas: ["都市ガス", "プロパンガス", "オール電化", "なし", UNKNOWN_CHOICE],
  structure: ["木造", "鉄骨造", "鉄筋コンクリート造", UNKNOWN_CHOICE],
};

export const PRICE_EXAMPLES = ["0円", "50万円", "100万円", "500万円", "1,500万円"];

export function Section({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <section><div className="form-section-head"><h2>{title}</h2><p>{subtitle}</p></div>{children}</section>;
}

/** 「0円」「100万円」などをタップで入れられる候補ボタン。 */
export function PriceChips({ onPick }: { onPick: (value: string) => void }) {
  return <div className="price-chips" aria-label="入力例">{PRICE_EXAMPLES.map((value) => <button type="button" key={value} onClick={() => onPick(value)}>{value}</button>)}</div>;
}

/** エラー表示。出たときに画面内へスクロールする（スマホで下のボタンを押したときに見落とさないように）。 */
export function ErrorBox({ message }: { message: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => { if (message) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [message]);
  return message ? <div className="error-box" role="alert" ref={ref}>{message}</div> : null;
}

/** 選択肢を押して選べる入力欄（候補にない内容も書ける）。「わからない」も必ず選べる。 */
export function ChoiceInput({ id, value, choices, onChange, placeholder }: { id: string; value: string; choices: string[]; onChange: (value: string) => void; placeholder?: string }) {
  const options = choices.includes(UNKNOWN_CHOICE) ? choices : [...choices, UNKNOWN_CHOICE];
  const picked = (choice: string) => value === choice || (choice === UNKNOWN_CHOICE && isUnknownValue(value));
  return <div className="choice-input">
    <input id={id} value={value} placeholder={placeholder ?? "選択肢にない場合は入力"} onChange={(e) => onChange(e.target.value)}/>
    <div className="choice-chips" role="group" aria-label="選択肢">{options.map((choice) => <button type="button" key={choice} className={"choice-chip" + (choice === UNKNOWN_CHOICE ? " is-unknown" : "") + (picked(choice) ? " is-on" : "")} aria-pressed={picked(choice)} onClick={() => onChange(picked(choice) ? "" : choice)}>{choice}</button>)}</div>
  </div>;
}


/** 状態・権利の項目をまとめて入力する欄（仕様書 v0.4。どの項目も「わからない」を選べる）。 */
export function ConditionFieldsGroup({ section, values, onChange, hasBuilding, title, note, exclude = [] }: { section: "basic" | "building" | "land"; values: Partial<Record<ConditionKey, string>>; onChange: (key: ConditionKey, value: string) => void; hasBuilding: boolean; title?: string; note?: string; exclude?: string[] }) {
  const fields = CONDITION_FIELDS.filter((field) => field.section === section && (hasBuilding || !field.building) && !exclude.includes(field.key));
  if (!fields.length) return null;
  const body = fields.map((field) => field.key === "buildingState"
    ? <Field key={field.key} label={field.label}><select id="cond-buildingState" value={values.buildingState || ""} onChange={(e) => onChange("buildingState", e.target.value)}><option value="">選択してください</option>{BUILDING_STATES.map((state) => <option key={state} value={state}>{state === "不明" ? UNKNOWN_CHOICE : state}</option>)}</select></Field>
    : <Field key={field.key} label={field.label}><ChoiceInput id={`cond-${field.key}`} value={values[field.key] || ""} choices={conditionChoices(field)} placeholder={field.placeholder} onChange={(value) => onChange(field.key, value)}/></Field>);
  if (!title) return <>{body}</>;
  return <fieldset className="condition-group span-two"><legend>{title}</legend>{note && <p className="condition-note">{note}</p>}<div className="form-grid">{body}</div></fieldset>;
}

/** 売買の掲載では、確認状況の欄で聞く項目（状態・権利の欄からは外す）。 */
export const VERIFIED_FIELDS = ["rebuild", "roadAccess", "boundary", "utilities", "roofLeak"];

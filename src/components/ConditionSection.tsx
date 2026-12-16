// 物件ページの「物件の状態」「権利・土地情報」：掲載者の回答を、未入力・わからない・回答済みで見分けられるように表示する。
// 色は回答の言い方で分けるだけ（運営者やAIが状態を判断したものではない）。
import { CONDITION_FIELDS, conditionView, type ConditionKey } from "../domain/conditionFields";
import type { Property } from "../domain/types";
import { ANSWER_VERIFY_KEYS, answerConfirmed } from "../domain/verification";

const TONE_LABEL: Record<string, string> = { good: "", warn: "注意", bad: "要確認", unknown: "", empty: "", plain: "" };

export function ConditionSection({ title, id, property, section, lead, extra = [], only, exclude = [] }: { title: string; id: string; property: Property; section: "building" | "land"; lead?: string; extra?: [string, string][]; only?: ConditionKey[]; exclude?: string[] }) {
  const values = property as unknown as Record<string, string | undefined>;
  const building = !["土地", "空き地", "駐車場", "倉庫", "資材置き場", "畑・農地"].includes(property.propertyType);
  const fields = CONDITION_FIELDS.filter((field) => field.section === section && (building || !field.building) && (!only || only.includes(field.key)) && !exclude.includes(field.key));
  const rows = fields.map((field) => ({ key: field.key, label: field.label, ...conditionView(field, values[field.key]) }));
  /** 運営者が根拠を確認できる回答（セットバック・シロアリ・建物の状態）には出どころを添える */
  const sourceOf = (key: string, tone: string) => (ANSWER_VERIFY_KEYS as readonly string[]).includes(key) && tone !== "empty" && tone !== "unknown" ? (answerConfirmed(property, key) ? "確認済み" : "掲載者申告") : "";
  const answered = rows.filter((row) => row.tone !== "empty").length;
  return <section className="detail-card condition-section" aria-labelledby={`${id}-title`}>
    <div className="condition-head"><h2 id={`${id}-title`}>{title}</h2><span className="muted small">{answered} / {rows.length} 項目に回答</span></div>
    {lead && <p className="muted small">{lead}</p>}
    <dl className="condition-list">
      {rows.filter((row) => row.tone !== "empty").map((row) => <div key={row.label} className={"condition-row is-" + row.tone}>
        <dt>{row.label}</dt>
        <dd><span className="condition-value">{row.text}</span>{TONE_LABEL[row.tone] && <span className="condition-flag">{TONE_LABEL[row.tone]}</span>}{sourceOf(row.key, row.tone) && <small className={"condition-source" + (sourceOf(row.key, row.tone) === "確認済み" ? " is-confirmed" : "")}>{sourceOf(row.key, row.tone)}</small>}</dd>
      </div>)}
      {extra.filter(([, value]) => value).map(([label, value]) => <div key={label} className="condition-row is-plain"><dt>{label}</dt><dd><span className="condition-value">{value}</span></dd></div>)}
    </dl>
    {rows.some((row) => row.tone === "empty") && <p className="condition-empty"><span>未入力：</span>{rows.filter((row) => row.tone === "empty").map((row) => row.label).join("・")}<small>（トークで確認できます）</small></p>}
  </section>;
}

// 確認状況のバッジ・物件ページの一覧・入力欄。色だけに頼らず、必ず記号と文字でも状態を出す。
import { LuCheck, LuCircleAlert, LuCircleHelp, LuSearch, LuTriangle, LuX } from "react-icons/lu";
import { Field } from "./ui";
import { legacyAnswer, quickChecks, SELF_ONLY_KEYS, SOURCE_LABEL, statusesFor, statusText, VERIFY_ITEMS, cardVerifications, verificationOf, verifyItemsFor, type VerifyEntry, type VerifyKey, type VerifySource, type VerifyStatus } from "../domain/verification";

const CONFIRMED: VerifyStatus[] = ["ok", "conditional", "ng"];

/** 状態のアイコン（Lucide）。色だけに頼らず形でも見分けられるようにする。 */
export function StatusIcon({ itemKey, status }: { itemKey: string; status: VerifyStatus }) {
  const Icon = status === "ok" ? LuCheck : status === "conditional" ? LuTriangle : status === "ng" ? (itemKey === "rebuild" ? LuX : LuCircleAlert) : status === "investigating" ? LuSearch : LuCircleHelp;
  return <Icon className="icon" aria-hidden="true"/>;
}
import type { Property } from "../domain/types";

export function VerifyBadge({ itemKey, label, status, source, compact = false }: { itemKey: string; label: string; status: VerifyStatus; source?: VerifySource; compact?: boolean }) {
  const info = statusText(itemKey, status);
  const expert = source === "expert" && CONFIRMED.includes(status);
  return <span className={"vbadge is-" + status + (compact ? " is-compact" : "")} title={`${label}：${info.label}${expert ? "（確認済み）" : CONFIRMED.includes(status) ? "（掲載者申告）" : ""}`}>
    <i aria-hidden="true"><StatusIcon itemKey={itemKey} status={status}/></i>{label}<b>{compact ? info.short : info.label}</b>{expert && <em>確認済</em>}
  </span>;
}

/** 一覧カード用：重要な3項目。 */
export function CardVerifications({ property }: { property: Property }) {
  const items = cardVerifications(property);
  return <ul className="vbadges" aria-label="確認状況">{items.map((item) => <li key={item.key}><VerifyBadge itemKey={item.key === "water-sewer" ? "water" : item.key} label={item.short} status={item.status} source={item.source} compact/></li>)}</ul>;
}

/** 物件ページ：すべての確認項目。 */
export function VerificationSection({ property, collapsed = false }: { property: Property; collapsed?: boolean }) {
  const items = verifyItemsFor(property);
  const body = <>
    <p className="muted small">「掲載者申告」は掲載者が自分で答えた内容、「確認済み」は運営者が資料などの根拠を確認した内容です。登録のない項目は「未確認」と表示します。</p>
    <ul className="verify-list">{items.map((item) => {
      const v = verificationOf(property, item.key);
      const answer = legacyAnswer(property, item.key);
      const noteLabel = v.status === "conditional" ? "条件" : "備考";
      const details: [string, string][] = (SELF_ONLY_KEYS.includes(item.key) ? [[noteLabel, v.note || ""]] : [["確認根拠", v.basis || ""], ["確認日", v.date ? v.date.replace(/-/g, "/") : ""], ["確認者", v.by || ""], [noteLabel, v.note || ""]]).filter(([, value]) => value) as [string, string][];
      return <li key={item.key} className="verify-item">
        <div className="verify-row"><span className="verify-label">{item.label}</span><VerifyBadge itemKey={item.key} label="" status={v.status} source={v.source}/></div>
        {(v.registered || answer) && <p className="verify-meta">{v.registered && CONFIRMED.includes(v.status) ? (v.source === "expert" ? "確認済み（運営者が根拠を確認）" : SOURCE_LABEL.self) : v.registered ? SOURCE_LABEL.self : ""}{!v.registered && answer ? `掲載者の回答：${answer}（未確認）` : ""}</p>}
        {details.length > 0 && <dl className="verify-details">{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      </li>;
    })}</ul>
  </>;
  // 物件ページでは「取引の前に確かめたいこと」に結果をまとめて出すので、詳しい内容（備考・確認の根拠）はたたんでおく
  if (collapsed) return <details className="detail-card verify-section is-collapsible"><summary><h2 id="verify-title">確認状況の詳しい内容</h2><span>備考・確認の根拠</span></summary>{body}</details>;
  return <section className="detail-card verify-section" aria-labelledby="verify-title"><h2 id="verify-title">確認状況</h2>{body}</section>;
}

/** 掲載・編集フォーム：確認状況の入力（再建築は確認根拠・確認日・確認者・備考も）。 */
export function VerificationFields({ values, onChange, propertyType }: { values: Partial<Record<VerifyKey, VerifyEntry>>; onChange: (next: Partial<Record<VerifyKey, VerifyEntry>>) => void; propertyType: string }) {
  const items = verifyItemsFor({ propertyType });
  const set = (key: VerifyKey, patch: Partial<VerifyEntry>) => {
    const current: VerifyEntry = values[key] || { status: "unconfirmed" };
    onChange({ ...values, [key]: { ...current, ...patch, source: "self" } });
  };
  return <fieldset className="condition-group verify-fields span-two">
    <legend>確認状況</legend>
    <p className="condition-note">分からなければ「未確認・わからない」のままで大丈夫です。ここで選んだ内容は「掲載者申告」として表示されます。「確認済み」と表示されるのは、運営者が資料などの根拠を確認した項目だけです。</p>
    {items.map((item) => {
      const entry = values[item.key] || { status: "unconfirmed" as VerifyStatus };
      return <div key={item.key} id={`verify-${item.key}`} className="verify-field">
        <div className="verify-field-head"><b>{item.label}</b>
          <div className="choice-chips" role="radiogroup" aria-label={`${item.label}の確認状況`}>{statusesFor(item.key).map((status) => <button type="button" key={status} role="radio" aria-checked={entry.status === status} className={"choice-chip vchip is-" + status + (entry.status === status ? " is-on" : "")} onClick={() => set(item.key, { status })}><StatusIcon itemKey={item.key} status={status}/> {status === "unconfirmed" ? "未確認・わからない" : statusText(item.key, status).label}</button>)}</div>
        </div>
        {item.detail
          ? <div className="form-grid verify-detail-grid">
            <Field label="確認根拠"><input id={`verify-${item.key}-basis`} maxLength={200} value={entry.basis || ""} onChange={(e) => set(item.key, { basis: e.target.value })} placeholder="例：市役所の建築指導課で接道を確認"/></Field>
            <Field label="確認日"><input id={`verify-${item.key}-date`} type="date" value={entry.date || ""} onChange={(e) => set(item.key, { date: e.target.value })}/></Field>
            <Field label="確認者"><input id={`verify-${item.key}-by`} maxLength={60} value={entry.by || ""} onChange={(e) => set(item.key, { by: e.target.value })} placeholder="例：所有者本人 / ○○不動産"/></Field>
            <Field label={entry.status === "conditional" ? "条件の内容" : "備考"}><input id={`verify-${item.key}-note`} maxLength={300} value={entry.note || ""} onChange={(e) => set(item.key, { note: e.target.value })} placeholder={entry.status === "conditional" ? "例：セットバック約0.5mが必要" : "例：私道の持分あり"}/></Field>
          </div>
          : (entry.status !== "unconfirmed" || entry.note) && <Field label={entry.status === "conditional" ? "条件の内容（セットバックなど）" : "備考（任意）"}><input id={`verify-${item.key}-note`} maxLength={300} value={entry.note || ""} onChange={(e) => set(item.key, { note: e.target.value })} placeholder={item.key === "rebuild" ? (entry.status === "conditional" ? "例：セットバック約0.5mが必要" : "") : item.key === "roadAccess" ? (entry.status === "conditional" ? "例：セットバックが必要" : "例：南側4mの公道") : item.key === "water" ? "例：公営水道" : item.key === "sewer" ? "例：浄化槽" : ""}/></Field>}
      </div>;
    })}
  </fieldset>;
}

/** 「出会う」のかんたん条件チェック：緑・赤などの点と短い言葉だけで見せる。 */
export function QuickChecks({ property }: { property: Property }) {
  const checks = quickChecks(property);
  return <ul className="quick-checks" aria-label="確認状況">{checks.map((check) => <li key={check.key} className={"is-" + check.status}>
    <span className="quick-dot" aria-hidden="true"><StatusIcon itemKey={check.key} status={check.status}/></span>
    <span className="quick-label">{check.label}</span><b>{check.text}</b>{check.expert && CONFIRMED.includes(check.status) && <em>確認済</em>}
  </li>)}</ul>;
}

export { VERIFY_ITEMS };

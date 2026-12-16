// 確認状況のバッジ・物件ページの一覧・入力欄。色だけに頼らず、必ず記号と文字でも状態を出す。
import { Field } from "./ui";
import { legacyAnswer, SOURCE_LABEL, STATUS_INFO, STATUS_ORDER, VERIFY_ITEMS, cardVerifications, verificationOf, verifyItemsFor, type VerifyEntry, type VerifyKey, type VerifySource, type VerifyStatus } from "../domain/verification";
import type { Property } from "../domain/types";

export function VerifyBadge({ label, status, source, compact = false }: { label: string; status: VerifyStatus; source?: VerifySource; compact?: boolean }) {
  const info = STATUS_INFO[status];
  const expert = source === "expert" && (status === "ok" || status === "ng");
  return <span className={"vbadge is-" + status + (compact ? " is-compact" : "")} title={`${label}：${info.label}${expert ? "（専門家が確認）" : status === "ok" || status === "ng" ? "（掲載者の申告）" : ""}`}>
    <i aria-hidden="true">{info.icon}</i>{label}<b>{compact ? info.short : info.label}</b>{expert && <em>専門家</em>}
  </span>;
}

/** 一覧カード用：重要な3項目。 */
export function CardVerifications({ property }: { property: Property }) {
  const items = cardVerifications(property);
  return <ul className="vbadges" aria-label="確認状況">{items.map((item) => <li key={item.key}><VerifyBadge label={item.short} status={item.status} source={item.source} compact/></li>)}</ul>;
}

/** 物件ページ：すべての確認項目。 */
export function VerificationSection({ property }: { property: Property }) {
  const items = verifyItemsFor(property);
  return <section className="detail-card verify-section" aria-labelledby="verify-title">
    <h2 id="verify-title">確認状況</h2>
    <p className="muted small">「掲載者の申告」は掲載者自身の確認、「専門家が確認」は宅建士・役所・測量などの資料で確かめた内容です。登録のない項目は「未確認」と表示します。</p>
    <ul className="verify-list">{items.map((item) => {
      const v = verificationOf(property, item.key);
      const answer = legacyAnswer(property, item.key);
      const details: [string, string][] = [["確認根拠", v.basis || ""], ["確認日", v.date ? v.date.replace(/-/g, "/") : ""], ["確認者", v.by || ""], ["備考", v.note || ""]].filter(([, value]) => value) as [string, string][];
      return <li key={item.key} className="verify-item">
        <div className="verify-row"><span className="verify-label">{item.label}</span><VerifyBadge label="" status={v.status} source={v.source}/></div>
        <p className="verify-meta">{v.registered && (v.status === "ok" || v.status === "ng") ? SOURCE_LABEL[v.source] : v.registered ? "掲載者の申告" : "登録なし"}{!v.registered && answer ? ` ・ 掲載者の回答：${answer}（未確認）` : ""}</p>
        {details.length > 0 && <dl className="verify-details">{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      </li>;
    })}</ul>
  </section>;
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
    <p className="condition-note">分からなければ「未確認」のままで大丈夫です。役所や専門家に確認した項目は「確認済み」を選んでください。専門家の確認として表示されるのは、運営者が資料を確認した項目だけです。</p>
    {items.map((item) => {
      const entry = values[item.key] || { status: "unconfirmed" as VerifyStatus };
      return <div key={item.key} className="verify-field">
        <div className="verify-field-head"><b>{item.label}</b>
          <div className="choice-chips" role="radiogroup" aria-label={`${item.label}の確認状況`}>{STATUS_ORDER.map((status) => <button type="button" key={status} role="radio" aria-checked={entry.status === status} className={"choice-chip vchip is-" + status + (entry.status === status ? " is-on" : "")} onClick={() => set(item.key, { status })}>{STATUS_INFO[status].icon} {status === "unconfirmed" ? "未確認・わからない" : STATUS_INFO[status].label}</button>)}</div>
        </div>
        {item.detail
          ? <div className="form-grid verify-detail-grid">
            <Field label="確認根拠"><input id={`verify-${item.key}-basis`} maxLength={200} value={entry.basis || ""} onChange={(e) => set(item.key, { basis: e.target.value })} placeholder="例：市役所の建築指導課で接道を確認"/></Field>
            <Field label="確認日"><input id={`verify-${item.key}-date`} type="date" value={entry.date || ""} onChange={(e) => set(item.key, { date: e.target.value })}/></Field>
            <Field label="確認者"><input id={`verify-${item.key}-by`} maxLength={60} value={entry.by || ""} onChange={(e) => set(item.key, { by: e.target.value })} placeholder="例：所有者本人 / ○○不動産"/></Field>
            <Field label="備考"><input id={`verify-${item.key}-note`} maxLength={300} value={entry.note || ""} onChange={(e) => set(item.key, { note: e.target.value })} placeholder="例：私道の持分あり"/></Field>
          </div>
          : (entry.status !== "unconfirmed" || entry.note) && <Field label="備考（任意）"><input id={`verify-${item.key}-note`} maxLength={300} value={entry.note || ""} onChange={(e) => set(item.key, { note: e.target.value })} placeholder={item.key === "roadAccess" ? "例：南側4mの公道" : item.key === "water" ? "例：公営水道" : item.key === "sewer" ? "例：浄化槽" : ""}/></Field>}
      </div>;
    })}
  </fieldset>;
}

export { VERIFY_ITEMS };

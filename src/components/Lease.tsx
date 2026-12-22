// 賃貸の契約の種類（定期借家／普通借家）：掲載フォームの選択欄、物件ページの説明、一覧の札。
// 説明の文章は src/domain/lease.ts。どちらの契約に当たるかは判断しない（掲載者の予定をそのまま見せる）。
import { LuExternalLink } from "react-icons/lu";
import { DIY_CHOICES, isLeaseType, LEASE_LINKS, LEASE_NOTE, LEASE_TEXT, LEASE_TYPES, leaseLabel, RECONTRACT_CHOICES, REPAIR_CHOICES } from "../domain/lease";
import type { Property } from "../domain/types";
import { CategoryTag, Field } from "./ui";

export type LeaseValues = { leaseType: string; contractTerm: string; recontract: string; repairTerms: string; diyNote: string };

export function LeaseLinks() {
  return <ul className="lease-links">{LEASE_LINKS.map((link) => <li key={link.url}><a href={link.url} target="_blank" rel="noreferrer">{link.label}<LuExternalLink className="icon" aria-hidden="true"/></a></li>)}</ul>;
}

function Chips({ choices, value, onPick, append = false }: { choices: string[]; value: string; onPick: (value: string) => void; append?: boolean }) {
  const pick = (choice: string) => onPick(!append || !value.trim() || choice === "DIYは不可" || value === "DIYは不可" ? choice : value.includes(choice) ? value : `${value.replace(/。$/, "")}。${choice}`);
  return <div className="choice-chips is-small">{choices.map((choice) => <button type="button" key={choice} onClick={() => pick(choice)}>{choice}</button>)}</div>;
}

/** 契約の種類の選択（必須）。どちらも、選ぶ前に意味が読めるようにする。 */
export function LeaseTypeChoice({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <fieldset className="lease-choice span-two">
    <legend>契約の種類<b>必須</b></legend>
    <p className="lease-lead">どちらの契約で貸す予定かを選んでください。期間が終わったあとの扱いが大きく違います。</p>
    <div className="lease-options">{LEASE_TYPES.map((type, i) => <div key={type.id} className={"lease-option" + (value === type.id ? " is-selected" : "")}>
      <label><input id={i === 0 ? "f-leaseType" : undefined} type="radio" name="leaseType" value={type.id} checked={value === type.id} onChange={() => onChange(type.id)} aria-describedby={`lease-${type.id}`}/><b>{type.label}</b></label>
      <div id={`lease-${type.id}`} className="lease-text"><p>{LEASE_TEXT[type.id].summary}</p><ul>{LEASE_TEXT[type.id].points.map((point) => <li key={point}>{point}</li>)}</ul></div>
    </div>)}</div>
    <p className="lease-note">{LEASE_NOTE}</p>
    <LeaseLinks/>
  </fieldset>;
}

/** 契約の種類と、それに続く条件（契約期間・再契約・修繕の分担・DIY）。 */
export function LeaseFields({ values, onChange }: { values: LeaseValues; onChange: (patch: Partial<LeaseValues>) => void }) {
  const fixed = values.leaseType === "fixed";
  return <>
    <LeaseTypeChoice value={values.leaseType} onChange={(leaseType) => onChange({ leaseType, ...(leaseType === "fixed" ? {} : { recontract: "" }) })}/>
    <Field label={fixed ? "契約期間" : "契約期間（任意）"} required={fixed} hint={fixed ? "定期借家は、期間を決めて貸す契約です。" : undefined}>
      <input id="f-contractTerm" value={values.contractTerm} maxLength={100} placeholder={fixed ? "例：3年 / 2029年3月末まで" : "例：2年"} onChange={(e) => onChange({ contractTerm: e.target.value })}/>
      <Chips choices={["1年", "2年", "3年", "5年"]} value={values.contractTerm} onPick={(contractTerm) => onChange({ contractTerm })}/>
    </Field>
    {fixed && <Field label="再契約の考え方（任意）" hint="期間が終わったあとも住み続けられるかは、借りる人がよく気にする点です。">
      <input value={values.recontract} maxLength={200} placeholder="例：再契約の相談ができる" onChange={(e) => onChange({ recontract: e.target.value })}/>
      <Chips choices={RECONTRACT_CHOICES} value={values.recontract} onPick={(recontract) => onChange({ recontract })}/>
    </Field>}
    <Field label="修繕の分担（任意）" hint="入居後にこわれたとき、だれが直して費用を持つか">
      <input id="f-repairTerms" value={values.repairTerms} maxLength={300} placeholder="例：屋根・外壁は貸主、室内は借主" onChange={(e) => onChange({ repairTerms: e.target.value })}/>
      <Chips choices={REPAIR_CHOICES} value={values.repairTerms} onPick={(repairTerms) => onChange({ repairTerms })}/>
    </Field>
    <Field label="DIYの範囲・退去時の扱い（任意）" hint="変えてよい所、費用、元に戻す必要があるかを書いておくと、行き違いを減らせます。">
      <input id="f-diyNote" value={values.diyNote} maxLength={500} placeholder="例：内装は自由。退去時に元に戻さなくてよい" onChange={(e) => onChange({ diyNote: e.target.value })}/>
      <Chips append choices={DIY_CHOICES} value={values.diyNote} onPick={(diyNote) => onChange({ diyNote })}/>
    </Field>
  </>;
}

/** 物件ページ：この物件の契約の種類と、その意味。 */
export function LeaseExplain({ property }: { property: Property }) {
  const type = isLeaseType(property.leaseType) ? property.leaseType : null;
  return <div className="lease-explain">
    {type ? <><h3>{leaseLabel(type)}とは</h3><p>{LEASE_TEXT[type].summary}</p><ul>{LEASE_TEXT[type].points.map((point) => <li key={point}>{point}</li>)}</ul></>
      : <p>契約の種類（定期借家・普通借家）の記載がありません。期間が終わったあとの扱いが違うので、契約の前に掲載者へ確認してください。</p>}
    <p className="lease-note">{LEASE_NOTE}</p>
    <LeaseLinks/>
  </div>;
}

/** 一覧・詳細の札。家を貸す掲載は「定期借家」「普通借家」、それ以外は今までどおりの区分名。 */
export function KindTag({ property }: { property: Pick<Property, "category" | "leaseType"> }) {
  const label = property.category === "rent" ? leaseLabel(property.leaseType) : "";
  return label ? <span className="tag tag-rent">{label}</span> : <CategoryTag category={property.category}/>;
}

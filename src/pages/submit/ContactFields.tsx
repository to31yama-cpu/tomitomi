import { Field } from "../../components/ui";
import type { DraftProps } from "./shared";

export function ContactFields({ draft, update }: DraftProps) {
  return <>
    <Field label={draft.posterType === "company" ? "会社名・担当者名" : "お名前"} required><input value={draft.contactName} autoComplete="name" onChange={(e) => update({ contactName: e.target.value })}/></Field>
    <Field label="電話番号" hint="電話番号かメールアドレスのどちらかは必須です。連絡先は運営者だけが確認し、物件を見た人には表示されません。"><input type="tel" value={draft.contactPhone} autoComplete="tel" onChange={(e) => update({ contactPhone: e.target.value })}/></Field>
    <Field label="メールアドレス"><input type="email" value={draft.contactEmail} autoComplete="email" onChange={(e) => update({ contactEmail: e.target.value })}/></Field>
  </>;
}

import { Field } from "../../components/ui";
import type { DraftProps } from "./shared";

export function ContactFields({ draft, update }: DraftProps) {
  return <>
    <Field label={draft.posterType === "company" ? "会社名・担当者名（任意）" : "お名前（任意）"}><input value={draft.contactName} autoComplete="name" onChange={(e) => update({ contactName: e.target.value })}/></Field>
    <Field label="電話番号（任意）" hint="運営者からの確認用です。物件を見た人には表示されません。連絡はサイト内のトークで行います。"><input type="tel" value={draft.contactPhone} autoComplete="tel" onChange={(e) => update({ contactPhone: e.target.value })}/></Field>
    <Field label="メールアドレス（任意）" hint="未入力なら会員登録のメールアドレスを使います。"><input type="email" value={draft.contactEmail} autoComplete="email" onChange={(e) => update({ contactEmail: e.target.value })}/></Field>
  </>;
}

import { LuCheck } from "react-icons/lu";
import { useState } from "react";
import type { Inquiry } from "../domain/types";
import { Breadcrumbs, Field, LegalNotice, PageIntro } from "../components/ui";

export function ContactPage({ onSubmit }: { onSubmit: (value: Omit<Inquiry, "id" | "status" | "createdAt">) => Promise<{ storedOnServer: boolean; error: string }> }) {
  const [sent, setSent] = useState(false);
  const [storedOnServer, setStoredOnServer] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [f, setF] = useState({ name: "", email: "", phone: "", message: "", consent: false });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim() || (!f.email.trim() && !f.phone.trim()) || !f.message.trim() || !f.consent) { setError("お名前・連絡先・お問い合わせ内容を確認してください。"); return; }
    setError(""); setSending(true);
    try {
      const result = await onSubmit({ propertyId: "", propertyTitle: "サービスへのお問い合わせ", name: f.name, email: f.email, phone: f.phone, message: f.message, kind: "general" });
      setStoredOnServer(result.storedOnServer); setError(result.error); setSent(true);
    } finally { setSending(false); }
  };
  return <div className="wrap page-wrap narrow">
    <Breadcrumbs items={[{ label: "ホーム", to: "/" }, { label: "お問い合わせ" }]} />
    <PageIntro kicker="CONTACT" title="お問い合わせ" text="サービスに関するお問い合わせを試作サーバーに保存します。運営画面で確認します。"/>
    {sent ? <div className="form-card success-page"><div className="success-icon"><LuCheck className="icon" aria-hidden="true"/></div><h2>{storedOnServer ? "お問い合わせを受け付けました" : "このブラウザーに保存しました"}</h2><p>{storedOnServer ? "運営画面に保存しました。メール通知や個別返信は行われません。" : `サーバーには届いていません。${error}`}</p></div> : <form className="form-card" onSubmit={submit}>
      {error && <div className="error-box" role="alert">{error}</div>}
      <div className="form-grid">
        <Field label="お名前" required><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })}/></Field>
        <Field label="メールアドレス"><input type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })}/></Field>
        <Field label="電話番号" hint="メールアドレスか電話番号のどちらかを入力してください。"><input type="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })}/></Field>
        <div className="span-two"><Field label="お問い合わせ内容" required><textarea required rows={5} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })}/></Field></div>
        <div className="span-two"><label className="consent"><input type="checkbox" required checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })}/><span>入力内容と連絡先が試作サーバーに保存され、管理画面で確認されることに同意します。</span></label></div>
      </div>
      <LegalNotice small/><button className="button button-dark" disabled={sending}>{sending ? "送信しています…" : "お問い合わせを送信する"}</button>
      <p className="tiny muted">メール通知や外部サービスへの送信はありません。サーバーに接続できない場合は、このブラウザー内だけに保存されます。</p>
    </form>}
  </div>;
}


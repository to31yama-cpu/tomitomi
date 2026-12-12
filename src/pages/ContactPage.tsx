import { useState } from "react";
import type { Inquiry, Property } from "../types";
import { Field, LegalNotice, PageIntro } from "../ui";

export function ContactPage({ onSubmit }: { onSubmit: (value: Omit<Inquiry, "id" | "status" | "createdAt">) => void }) {
  const [sent, setSent] = useState(false);
  const [f, setF] = useState({ name: "", email: "", phone: "", message: "", consent: false });
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (!f.name || (!f.email && !f.phone) || !f.message || !f.consent) return; onSubmit({ propertyId: "", propertyTitle: "サービスへのお問い合わせ", name: f.name, email: f.email, phone: f.phone, message: f.message, kind: "general" }); setSent(true); };
  return <div className="wrap page-wrap narrow">
    <div className="breadcrumb">ホーム　/　お問い合わせ</div>
    <PageIntro kicker="CONTACT" title="お問い合わせ" text="サービスに関する連絡内容を、このブラウザー内の試作データとして保存します。"/>
    {sent ? <div className="form-card success-page"><div className="success-icon">✓</div><h2>試作データに保存しました</h2><p>入力内容はこのブラウザー内にのみ保存されます。実際の送信は行われません。</p></div> : <form className="form-card" onSubmit={submit}>
      <div className="form-grid">
        <Field label="お名前" required><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })}/></Field>
        <Field label="メールアドレス"><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })}/></Field>
        <Field label="電話番号"><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })}/></Field>
        <div className="span-two"><Field label="お問い合わせ内容" required><textarea required rows={5} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })}/></Field></div>
        <div className="span-two"><label className="consent"><input type="checkbox" required checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })}/><span>試作版の保存方法を確認し、入力情報の利用に同意します。</span></label></div>
      </div>
      <LegalNotice small/><button className="button button-dark">試作データに保存する　→</button>
      <p className="tiny muted">この試作フォームは外部送信されません。入力内容はこのブラウザー内にのみ保存されます。</p>
    </form>}
  </div>;
}

export function PropertyQuickInquiry({ property, onInquiry, toast }: { property: Property; onInquiry: (item: Omit<Inquiry, "id" | "status" | "createdAt">) => void; toast: (value: string) => void }) {
  const [message, setMessage] = useState("");
  return <div className="quick-inquiry">
    <b>「{property.title}」への問い合わせ</b>
    <Field label="メッセージ" required><textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="関心を持った経緯や質問など"/></Field>
    <button className="button button-dark button-full" onClick={() => { if (!message.trim()) { toast("メッセージを入力してください。"); return; } onInquiry({ propertyId: property.id, propertyTitle: property.title, name: "一覧からの問い合わせ", email: "", phone: "", message, kind: "property" }); setMessage(""); }}>この物件へ問い合わせる　→</button>
    <small>詳細ページから、名前や連絡先を入れて問い合わせることもできます。</small>
  </div>;
}

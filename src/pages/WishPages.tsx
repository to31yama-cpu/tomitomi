import { useState } from "react";
import { CAT, CATEGORIES, PREFECTURES } from "../domain/constants";
import type { Wish } from "../domain/types";
import { Breadcrumbs, Field, LegalNotice, PageIntro } from "../components/ui";

export function WishPage({ onSubmit, toast }: { onSubmit: (value: Omit<Wish, "id" | "createdAt" | "status">) => Promise<{ storedOnServer: boolean; error: string }>; toast: (value: string) => void }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [storedOnServer, setStoredOnServer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({ name: "", email: "", phone: "", prefecture: "茨城県", municipality: "", category: "どれでも", budget: "", message: "", consent: false });
  const submit = async (e: React.FormEvent) => { e.preventDefault(); if (!f.email.trim() && !f.phone.trim()) { setError("連絡先としてメールアドレスか電話番号を入力してください。"); return; } if (!f.name.trim() || !f.consent) return; setError(""); setSaving(true); try { const { consent, ...value } = f; const result = await onSubmit(value); setStoredOnServer(result.storedOnServer); setError(result.error); setDone(true); toast(result.storedOnServer ? "希望条件をサーバーに保存しました。" : "このブラウザー内に希望条件を保存しました。"); } finally { setSaving(false); } };
  return <div className="wrap page-wrap narrow">
    <Breadcrumbs items={[{ label: "ホーム", to: "/" }, { label: "希望条件の登録" }]} />
    <PageIntro kicker="FINDERS" title="希望条件を登録する" text="希望エリアや物件の条件を試作サーバーに保存できます。"/>
    {done ? <div className="form-card success-page"><div className="success-icon">✓</div><h2>{storedOnServer ? "希望条件を受け付けました" : "このブラウザーに保存しました"}</h2><p>{storedOnServer ? "運営画面で確認できます。希望物件の通知メールは送られません。" : `サーバーには届いていません。${error}`}</p></div> : <form className="form-card" onSubmit={submit}>
      {error && <div className="error-box" role="alert">{error}</div>}
      <div className="form-grid">
        <Field label="お名前・ニックネーム" required><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })}/></Field>
        <Field label="メールアドレス"><input type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })}/></Field>
        <Field label="電話番号" hint="メールアドレスか電話番号のいずれかを入力してください。"><input type="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })}/></Field>
        <Field label="希望エリア"><select value={f.prefecture} onChange={(e) => setF({ ...f, prefecture: e.target.value })}>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="希望市町村"><input value={f.municipality} onChange={(e) => setF({ ...f, municipality: e.target.value })}/></Field>
        <Field label="希望する掲載区分"><select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option>どれでも</option>{CATEGORIES.map((value) => <option key={value}>{CAT[value]}</option>)}</select></Field>
        <Field label="予算の目安"><input value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} placeholder="例：300万円まで"/></Field>
        <div className="span-two"><Field label="希望条件"><textarea rows={4} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="間取り、使い方、時期など"/></Field></div>
        <div className="span-two"><label className="consent"><input type="checkbox" required checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })}/><span>連絡先と希望条件が試作サーバーに保存され、管理画面で確認されることに同意します。</span></label></div>
      </div>
      <button className="button button-dark" disabled={saving}>{saving ? "保存しています…" : "希望条件を送信する　→"}</button>
    </form>}
    <LegalNotice small/>
  </div>;
}

export function WishApplicationPage({ onSubmit, toast }: { onSubmit: (value: Omit<Wish, "id" | "createdAt" | "status">) => Promise<{ storedOnServer: boolean; error: string }>; toast: (value: string) => void }) {
  return <div className="wrap page-wrap narrow">
    <Breadcrumbs items={[{ label: "ホーム", to: "/" }, { label: "希望申込" }]} />
    <PageIntro kicker="APPLICATION" title="希望条件の登録" text="希望エリアや条件、連絡先を試作サーバーに送信します。"/>
    <WishPageForm onSubmit={onSubmit} toast={toast}/>
    <LegalNotice small/>
  </div>;
}

export function WishPageForm({ onSubmit, toast }: { onSubmit: (value: Omit<Wish, "id" | "createdAt" | "status">) => Promise<{ storedOnServer: boolean; error: string }>; toast: (value: string) => void }) {
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [storedOnServer, setStoredOnServer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({ name: "", email: "", phone: "", prefecture: "茨城県", municipality: "", category: "どれでも", budget: "", message: "", consent: false });
  const submit = async (e: React.FormEvent) => { e.preventDefault(); if (!f.email.trim() && !f.phone.trim()) { setError("連絡先としてメールアドレスか電話番号を入力してください。"); return; } if (!f.name.trim() || !f.consent) return; setError(""); setSaving(true); try { const { consent, ...value } = f; const result = await onSubmit(value); setStoredOnServer(result.storedOnServer); setError(result.error); setDone(true); toast(result.storedOnServer ? "希望申込をサーバーに保存しました。" : "このブラウザー内に希望申込を保存しました。"); } finally { setSaving(false); } };
  if (done) return <div className="form-card success-page"><div className="success-icon">✓</div><h2>{storedOnServer ? "希望申込を受け付けました" : "このブラウザーに保存しました"}</h2><p>{storedOnServer ? "運営画面で確認できます。メール通知は行われません。" : `サーバーには届いていません。${error}`}</p></div>;
  return <form className="form-card" onSubmit={submit}>
    {error && <div className="error-box" role="alert">{error}</div>}
    <div className="form-grid">
      <Field label="お名前・ニックネーム" required><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })}/></Field>
      <Field label="メールアドレス"><input type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })}/></Field>
      <Field label="電話番号" hint="メールアドレスか電話番号のいずれかを入力してください。"><input type="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })}/></Field>
      <Field label="希望エリア"><select value={f.prefecture} onChange={(e) => setF({ ...f, prefecture: e.target.value })}>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field>
      <Field label="希望市町村"><input value={f.municipality} onChange={(e) => setF({ ...f, municipality: e.target.value })}/></Field>
      <Field label="希望する掲載区分"><select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option>どれでも</option>{CATEGORIES.map((value) => <option key={value}>{CAT[value]}</option>)}</select></Field>
      <div className="span-two"><Field label="希望条件"><textarea rows={3} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })}/></Field></div>
      <div className="span-two"><label className="consent"><input type="checkbox" required checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })}/><span>連絡先と希望条件が試作サーバーに保存され、管理画面で確認されることに同意します。</span></label></div>
    </div>
    <button className="button button-dark" disabled={saving}>{saving ? "送信しています…" : "希望申込を送信する　→"}</button>
  </form>;
}


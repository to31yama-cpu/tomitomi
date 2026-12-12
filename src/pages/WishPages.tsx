import { useState } from "react";
import { PREFECTURES, type Wish } from "../types";
import { Field, LegalNotice, PageIntro } from "../ui";

export function WishPage({ onSubmit, toast }: { onSubmit: (value: Omit<Wish, "id" | "createdAt" | "status">) => void; toast: (value: string) => void }) {
  const [done, setDone] = useState(false);
  const [f, setF] = useState({ name: "", prefecture: "茨城県", municipality: "", category: "どれでも", budget: "", message: "", consent: false });
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (!f.name.trim() || !f.consent) return; const { consent, ...value } = f; onSubmit(value); setDone(true); toast("希望条件を登録しました。"); };
  return <div className="wrap page-wrap narrow">
    <div className="breadcrumb">ホーム　/　希望条件の登録</div>
    <PageIntro kicker="FINDERS" title="希望条件を登録する" text="探している地域や物件の条件を登録できます。試作版ではブラウザー内に保存されます。"/>
    {done ? <div className="form-card success-page"><div className="success-icon">✓</div><h2>希望条件を受け付けました</h2><p>登録内容はこのブラウザーの試作データに保存され、運営画面で確認できます。</p></div> : <form className="form-card" onSubmit={submit}>
      <div className="form-grid">
        <Field label="お名前・ニックネーム" required><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })}/></Field>
        <Field label="希望エリア"><select value={f.prefecture} onChange={(e) => setF({ ...f, prefecture: e.target.value })}>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="希望市町村"><input value={f.municipality} onChange={(e) => setF({ ...f, municipality: e.target.value })}/></Field>
        <Field label="希望する掲載区分"><select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option>どれでも</option><option>0円譲渡</option><option>格安売買</option><option>有償譲渡</option></select></Field>
        <Field label="予算の目安"><input value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} placeholder="例：300万円まで"/></Field>
        <div className="span-two"><Field label="希望条件"><textarea rows={4} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="間取り、使い方、時期など"/></Field></div>
        <div className="span-two"><label className="consent"><input type="checkbox" required checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })}/><span>試作版の保存方法を確認し、入力情報の利用に同意します。</span></label></div>
      </div>
      <button className="button button-dark">希望条件を登録　→</button>
    </form>}
    <LegalNotice small/>
  </div>;
}

export function WishApplicationPage({ onSubmit, toast }: { onSubmit: (value: Omit<Wish, "id" | "createdAt" | "status">) => void; toast: (value: string) => void }) {
  return <div className="wrap page-wrap narrow">
    <div className="breadcrumb">ホーム　/　希望申込</div>
    <PageIntro kicker="APPLICATION" title="希望申込フォーム" text="物件一覧・詳細から、掲載者への問い合わせと併せて希望申込が送れます。"/>
    <WishPageForm onSubmit={onSubmit} toast={toast}/>
    <LegalNotice small/>
  </div>;
}

export function WishPageForm({ onSubmit, toast }: { onSubmit: (value: Omit<Wish, "id" | "createdAt" | "status">) => void; toast: (value: string) => void }) {
  const [done, setDone] = useState(false);
  const [f, setF] = useState({ name: "", prefecture: "茨城県", municipality: "", category: "どれでも", budget: "", message: "", consent: false });
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (!f.name.trim() || !f.consent) return; const { consent, ...value } = f; onSubmit(value); setDone(true); toast("希望申込を受け付けました。"); };
  if (done) return <div className="form-card success-page"><div className="success-icon">✓</div><h2>希望申込を受け付けました</h2><p>試作データとして保存されました。運営画面で対応状況を確認できます。</p></div>;
  return <form className="form-card" onSubmit={submit}>
    <div className="form-grid">
      <Field label="お名前・ニックネーム" required><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })}/></Field>
      <Field label="希望エリア"><select value={f.prefecture} onChange={(e) => setF({ ...f, prefecture: e.target.value })}>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field>
      <Field label="希望市町村"><input value={f.municipality} onChange={(e) => setF({ ...f, municipality: e.target.value })}/></Field>
      <Field label="希望する掲載区分"><select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option>どれでも</option><option>0円譲渡</option><option>格安売買</option><option>有償譲渡</option></select></Field>
      <div className="span-two"><Field label="希望条件"><textarea rows={3} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })}/></Field></div>
      <div className="span-two"><label className="consent"><input type="checkbox" required checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })}/><span>試作版の保存方法を確認し、入力情報の利用に同意します。</span></label></div>
    </div>
    <button className="button button-dark">希望申込を送る　→</button>
  </form>;
}

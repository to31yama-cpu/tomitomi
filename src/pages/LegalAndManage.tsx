import { useState } from "react";
import { PREFECTURES } from "../types";
import { Field, LegalNotice } from "../ui";

export function LegalPage({ kind }: { kind: string }) {
  const page = kind === "/terms"
    ? { title: "利用規約", intro: "本規約は、いばらき空き家つなぎの試作サービスの利用条件を定めます。", blocks: [["サービス内容", "本サービスは、空き家・土地の情報掲載と問い合わせの取り次ぎを行う試作です。"], ["当事者間の取引", "運営者は宅地建物取引業者ではなく、媒介・代理・交渉・契約締結を行いません。掲載情報や権利・現地の状態を保証しません。"], ["利用者の責任", "掲載者は適法かつ正確な情報の提供に努め、検討者は現地・権利・法令・費用を確認してください。"]] }
    : kind === "/privacy"
      ? { title: "個人情報の取扱い", intro: "このページは試作サービス用の方針案です。", blocks: [["取得する情報", "掲載・希望登録・お問い合わせフォームに入力されたお名前、連絡先、メッセージ等を想定しています。"], ["利用目的", "掲載確認、問い合わせの取り次ぎ、サービスの動作確認を想定しています。"], ["保存・管理", "現状はブラウザー内だけに保存され、外部送信はありません。本番では保存期間、管理方法、委託先、開示・削除の手続きを定めます。"]] }
      : { title: "免責事項", intro: "本サービスは企画・動作確認を目的とした試作版です。", blocks: [["情報の正確性", "掲載情報は架空サンプルまたは入力内容です。正確性、完全性、最新性を保証しません。"], ["取引・専門的判断", "運営者は取引の媒介、代理、交渉、契約締結、権利確認、法的・税務的助言を行いません。"], ["試作の制限", "実際の取引判断や個人情報の入力に使用しないでください。本番運用の前に専門家による確認が必要です。"]] };
  return <div className="wrap page-wrap narrow"><PageIntro kicker="INFORMATION" title={page.title} text={page.intro}/><div className="demo-warning legal-warning"><b>暫定文面</b><span>試作版の仮ページです。本番運用前に専門家による確認・修正が必要です。</span></div><div className="legal-content">{page.blocks.map((b) => <section key={b[0]}><h2>{b[0]}</h2><p>{b[1]}</p></section>)}</div><LegalNotice/></div>;
}

export function SimplePage({ go, title, text }: { go: (to: string) => void; title: string; text: string }) { return <div className="wrap page-wrap narrow empty-page"><div className="empty-state"><span>⌂</span><h1>{title}</h1><p>{text}</p><button className="button button-dark" onClick={() => go("/")}>トップページへ　→</button></div></div>; }

export function ManagePage({ id, properties, updateProperty, toast }: { id: string; properties: import("../types").Property[]; updateProperty: (id: string, code: string, data: Partial<import("../types").Property>) => boolean; toast: (value: string) => void }) {
  const property = properties.find((p) => p.id === id);
  const [code, setCode] = useState("");
  const [verified, setVerified] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  if (!property) return <div className="wrap page-wrap narrow"><PageIntro kicker="OWNER PAGE" title="掲載内容の管理" text="物件が見つかりません。"/></div>;
  return <div className="wrap page-wrap narrow">
    <div className="breadcrumb">ホーム　/　掲載内容の管理</div>
    <PageIntro kicker="OWNER CONTROL" title="掲載内容の管理" text="申請時に表示された編集コードで本人確認を行います。コードはこのブラウザーに保存しません。"><LegalNotice small/></PageIntro>
    {!verified
      ? <form className="form-card owner-code-form" onSubmit={(e) => { e.preventDefault(); if (code.toUpperCase() === property.editCode) { setVerified(true); setError(""); } else setError("編集コードが一致しません。"); }}>
        <Field label="掲載者用 編集コード" required><input type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off"/></Field>
        {error && <div className="error-box">{error}</div>}
        <p className="muted">物件タイトル：{property.title}</p>
        <button className="button button-dark">コードを確認する　→</button>
      </form>
      : <>
        <div className="status-line">現在の状態： <StatusBadge status={property.status}/></div>
        {saved && <div className="success-box">変更を保存しました。公開前の内容は運営者の確認待ちです。</div>}
        <ListingFieldsEdit key={property.id + "-edit"} initial={property} onSave={(data) => { const ok = updateProperty(property.id, code.toUpperCase(), data); setSaved(ok); if (!ok) setError("編集コードを確認できませんでした。"); }}/>
        <div className="withdraw-box"><b>掲載を取り下げる</b><p>掲載中の物件を非公開にします。あとから編集コードを使って再申請できます。</p><button className="button button-outline" onClick={() => { if (updateProperty(property.id, code.toUpperCase(), { status: "withdrawn" })) { setSaved(false); toast("物件を非公開にしました。"); } }}>掲載を取り下げる</button></div>
      </>}
  </div>;
}

function ListingFieldsEdit({ initial, onSave }: { initial: import("../types").Property; onSave: (value: Partial<import("../types").Property>) => void }) {
  const [form, setForm] = useState({ title: initial.title, municipality: initial.municipality, condition: initial.condition, notes: initial.notes, price: initial.price });
  return <div className="form-card">
    <div className="form-section-head"><h2>編集可能な項目（試作）</h2><p>編集コード確認済みの項目のみ更新できます。</p></div>
    <div className="form-grid">
      <Field label="タイトル"><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}/></Field>
      <Field label="市町村"><input value={form.municipality} onChange={(e) => setForm({ ...form, municipality: e.target.value })}/></Field>
      <Field label="希望価格（円）"><input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}/></Field>
      <div className="span-two"><Field label="建物・土地の状態"><textarea rows={3} value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })}/></Field></div>
      <div className="span-two"><Field label="その他の条件"><textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}/></Field></div>
    </div>
    <button className="button button-dark" onClick={() => onSave(form)}>変更を保存する　→</button>
    <p className="tiny muted">編集後の内容は運営者の確認待ちになります（試作のため即時反映されます）。</p>
  </div>;
}

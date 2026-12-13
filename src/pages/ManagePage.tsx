import { useState } from "react";
import type { Property, TalkSummary } from "../domain/types";
import { Breadcrumbs, Field, LegalNotice, PageIntro, StatusBadge } from "../components/ui";
import { ApiRequestError, listOwnerTalks, verifyOwnerProperty } from "../lib/api";
import { ListingFieldsEdit } from "../components/ListingFieldsEdit";
import { ChatPanel } from "../components/ChatPanel";

export function ManagePage({ id, properties, updateProperty, onUploadImage, toast }: { id: string; properties: Property[]; updateProperty: (id: string, code: string, data: Partial<Property>) => Promise<{ ok: boolean; storedOnServer: boolean; error: string }>; onUploadImage: (file: File) => Promise<string>; toast: (value: string) => void }) {
  const localProperty = properties.find((p) => p.id === id);
  const [code, setCode] = useState("");
  const [managedProperty, setManagedProperty] = useState<Property | null>(null);
  const [verified, setVerified] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [talks, setTalks] = useState<TalkSummary[] | null>(null);
  const [openTalk, setOpenTalk] = useState("");
  const property = managedProperty || localProperty;

  const loadTalks = async (editCode: string) => {
    try { setTalks(await listOwnerTalks(id, editCode)); }
    catch { setTalks([]); }
  };

  const verify = async (event: React.FormEvent) => {
    event.preventDefault(); setError(""); setSaving(true);
    try {
      const remote = await verifyOwnerProperty(id, code.toUpperCase());
      setManagedProperty(remote); setVerified(true);
      void loadTalks(code.toUpperCase());
    } catch (reason) {
      if (reason instanceof ApiRequestError && reason.status === 404 && localProperty?.editCode === code.toUpperCase()) {
        setManagedProperty(localProperty); setVerified(true);
      } else setError(reason instanceof Error ? reason.message : "編集コードを確認できませんでした。");
    } finally { setSaving(false); }
  };
  const save = async (data: Partial<Property>) => {
    setSaving(true); setError("");
    try {
      const result = await updateProperty(id, code.toUpperCase(), data);
      if (!result.ok) { setError(result.error || "編集コードを確認できませんでした。"); setSaved(false); return; }
      setManagedProperty((current) => current ? { ...current, ...data, status: data.status === "withdrawn" ? "withdrawn" : "pending", editCode: code.toUpperCase() } : current);
      setSaved(true);
      toast(result.storedOnServer ? "変更をサーバーに保存しました。" : "変更をこのブラウザー内に保存しました。");
    } finally { setSaving(false); }
  };

  if (!property && verified) return <div className="wrap page-wrap narrow"><Breadcrumbs items={[{ label: "ホーム", to: "/" }, { label: "掲載内容の管理" }]} /><PageIntro kicker="OWNER PAGE" title="掲載内容の管理" text="物件が見つかりません。URLと編集コードを確認してください。"/></div>;
  return <div className="wrap page-wrap narrow">
    <Breadcrumbs items={[{ label: "ホーム", to: "/" }, { label: "掲載内容の管理" }]} />
    <PageIntro kicker="OWNER CONTROL" title="掲載内容の管理" text="申請時に表示された編集コードで本人確認を行います。コードはこのブラウザーに保存しません。"><LegalNotice small/></PageIntro>
    {!verified
      ? <form className="form-card owner-code-form" onSubmit={verify}>
        <Field label="掲載者用 編集コード" required><input type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off"/></Field>
        {error && <div className="error-box">{error}</div>}
        {localProperty && <p className="muted">物件タイトル：{localProperty.title}</p>}
        <button className="button button-dark" disabled={saving}>{saving ? "確認しています…" : "コードを確認する　→"}</button>
      </form>
      : <>
        {!property ? <div className="error-box">物件情報を読み込めませんでした。ページを再読み込みしてください。</div> : <>
          <div className="status-line">現在の状態： <StatusBadge status={property.status}/></div>
          {saved && <div className="success-box">変更を保存しました。運営者の確認が終わるまで、公開が一時停止されます。</div>}
          {error && <div className="error-box" role="alert">{error}</div>}
          <section className="form-card contact-requests">
            <div className="form-section-head"><h2>トーク</h2><p>物件ページからメッセージが届くと、ここに表示されます。連絡先はお互いに表示されません（メール通知はありません）。</p></div>
            <div className="talk-list-actions"><button type="button" className="text-link" onClick={() => void loadTalks(code.toUpperCase())}>最新の状態にする</button></div>
            {talks === null ? <p className="muted">トークを読み込んでいます…</p>
              : talks.length === 0 ? <p className="muted">まだトークはありません。</p>
              : <ul className="contact-request-list">{talks.map((talk) => <li key={talk.id} className="contact-request-item">
                  <div className="contact-request-head"><b>{talk.name}さん</b><span className={`contact-status is-${talk.status === "open" ? "approved" : "declined"}`}>{talk.status === "open" ? (talk.lastSender === "requester" ? "返信待ち" : "やり取り中") : "終了"}</span></div>
                  <p>メッセージ {talk.messageCount}件　·　最終 {new Date(talk.lastMessageAt).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                  <div className="chat-toggle"><button className="button button-outline" onClick={() => setOpenTalk((current) => current === talk.id ? "" : talk.id)} aria-expanded={openTalk === talk.id}>{openTalk === talk.id ? "トークを閉じる" : "💬 トークを開く"}</button>{openTalk === talk.id && <ChatPanel talkId={talk.id} role="owner" code={code.toUpperCase()}/>}</div>
                </li>)}</ul>}
          </section>
          <ListingFieldsEdit key={property.id + "-edit"} initial={property} saving={saving} onSave={(data) => void save(data)} onUploadImage={onUploadImage}/>
          <div className="withdraw-box"><b>掲載を取り下げる</b><p>掲載中の物件を非公開にします。あとから編集コードを使って再申請できます。</p><button className="button button-outline" disabled={saving} onClick={() => void save({ status: "withdrawn" })}>掲載を取り下げる</button></div>
        </>}
      </>}
  </div>;
}

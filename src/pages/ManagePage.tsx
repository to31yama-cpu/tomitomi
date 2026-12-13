import { useState } from "react";
import type { OwnerContactRequest, Property } from "../domain/types";
import { Breadcrumbs, Field, LegalNotice, PageIntro, StatusBadge } from "../components/ui";
import { ApiRequestError, decideOwnerContactRequest, listOwnerContactRequests, verifyOwnerProperty } from "../lib/api";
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
  const [contactRequests, setContactRequests] = useState<OwnerContactRequest[] | null>(null);
  const [decidingId, setDecidingId] = useState("");
  const [chatWith, setChatWith] = useState("");
  const property = managedProperty || localProperty;

  const loadContactRequests = async (editCode: string) => {
    try { setContactRequests(await listOwnerContactRequests(id, editCode)); }
    catch { setContactRequests([]); }
  };
  const decideContact = async (requestId: string, decision: "approved" | "declined") => {
    setDecidingId(requestId); setError("");
    try {
      const updated = await decideOwnerContactRequest(id, requestId, code.toUpperCase(), decision);
      setContactRequests((all) => (all || []).map((entry) => entry.id === requestId ? updated : entry));
      toast(decision === "approved" ? "連絡先を開示しました。申請者の連絡先も表示されます。" : "申請を見送りました。");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "申請を処理できませんでした。");
    } finally { setDecidingId(""); }
  };

  const verify = async (event: React.FormEvent) => {
    event.preventDefault(); setError(""); setSaving(true);
    try {
      const remote = await verifyOwnerProperty(id, code.toUpperCase());
      setManagedProperty(remote); setVerified(true);
      void loadContactRequests(code.toUpperCase());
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
            <div className="form-section-head"><h2>連絡先開示の申請</h2><p>承認すると、あなたの連絡先が申請者に開示され、申請者の連絡先もここに表示されます。承認前は申請者の連絡先は表示されません。承認した相手とは、ここからトークもできます。連絡は当事者間で直接行ってください。</p></div>
            {contactRequests === null ? <p className="muted">申請を読み込んでいます…</p>
              : contactRequests.length === 0 ? <p className="muted">まだ申請はありません。申請があるとここに表示されます（メール通知はありません）。</p>
              : <ul className="contact-request-list">{contactRequests.map((entry) => <li key={entry.id} className="contact-request-item">
                  <div className="contact-request-head"><b>{entry.name}さん</b><span className={`contact-status is-${entry.status}`}>{entry.status === "pending" ? "承認待ち" : entry.status === "approved" ? "開示済み" : "見送り"}</span></div>
                  <p>目的：{entry.purpose}　·　時期：{entry.timing}　·　{new Date(entry.createdAt).toLocaleDateString("ja-JP")}申請</p>
                  {entry.status === "approved" && <p className="contact-request-contact">{entry.email && <>メール：<a href={`mailto:${entry.email}`}>{entry.email}</a><br/></>}{entry.phone && <>電話：<a href={`tel:${entry.phone.replace(/[^0-9+]/g, "")}`}>{entry.phone}</a></>}</p>}
                  {entry.status === "approved" && <div className="chat-toggle"><button className="button button-outline" onClick={() => setChatWith((current) => current === entry.id ? "" : entry.id)} aria-expanded={chatWith === entry.id}>{chatWith === entry.id ? "トークを閉じる" : "💬 トークする"}</button>{chatWith === entry.id && <ChatPanel requestId={entry.id} role="owner" code={code.toUpperCase()}/>}</div>}
                  {entry.status === "pending" && <div className="contact-request-actions">
                    <button className="button button-dark" disabled={decidingId === entry.id} onClick={() => void decideContact(entry.id, "approved")}>承認して連絡先を開示</button>
                    <button className="button button-outline" disabled={decidingId === entry.id} onClick={() => void decideContact(entry.id, "declined")}>見送る</button>
                  </div>}
                </li>)}</ul>}
          </section>
          <ListingFieldsEdit key={property.id + "-edit"} initial={property} saving={saving} onSave={(data) => void save(data)} onUploadImage={onUploadImage}/>
          <div className="withdraw-box"><b>掲載を取り下げる</b><p>掲載中の物件を非公開にします。あとから編集コードを使って再申請できます。</p><button className="button button-outline" disabled={saving} onClick={() => void save({ status: "withdrawn" })}>掲載を取り下げる</button></div>
        </>}
      </>}
  </div>;
}

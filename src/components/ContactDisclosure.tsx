import { useEffect, useState } from "react";
import { CONTACT_PURPOSES, CONTACT_TIMINGS } from "../domain/constants";
import type { ContactRequestStatus, Property } from "../domain/types";
import { createContactRequest, getContactRequestStatus } from "../lib/api";
import { persist, read } from "../lib/storage";
import { ChatPanel } from "./ChatPanel";
import { Field } from "./ui";

type SavedContactRequest = { requestId: string; requestCode: string; sample?: boolean; demoApproved?: boolean };

/** 物件詳細の「連絡先の開示を申請」欄。申請→掲載者の承認→連絡先開示までをこのブラウザーで追跡する。 */
export function ContactDisclosure({ property, accepting, toast }: { property: Property; accepting: boolean; toast: (value: string) => void }) {
  const storageKey = `ib-contact-request-${property.id}`;
  const [saved, setSaved] = useState<SavedContactRequest | null>(() => read<SavedContactRequest | null>(storageKey, null));
  const [status, setStatus] = useState<ContactRequestStatus | null>(null);
  const [ownerContact, setOwnerContact] = useState<{ name: string; email: string; phone: string } | null>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "", purpose: CONTACT_PURPOSES[0] as string, timing: CONTACT_TIMINGS[0] as string, consent: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [chatOpen, setChatOpen] = useState(false);

  const checkStatus = async (target: SavedContactRequest) => {
    if (target.sample) {
      if (target.demoApproved) { setStatus("approved"); setOwnerContact({ name: "サンプル掲載者（架空）", email: "sample@example.com", phone: "000-0000-0000（架空）" }); }
      else setStatus((current) => current ?? "pending");
      return;
    }
    setBusy(true); setError("");
    try {
      const result = await getContactRequestStatus(target.requestId, target.requestCode);
      setStatus(result.status);
      if (result.contact) setOwnerContact(result.contact);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "状態を確認できませんでした。");
    } finally { setBusy(false); }
  };

  useEffect(() => { if (saved) void checkStatus(saved); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.consent) return;
    setBusy(true); setError("");
    try {
      const record: SavedContactRequest = property.isSample
        ? { requestId: "sample", requestCode: "SAMPLE", sample: true }
        : await createContactRequest(property.id, { name: form.name, email: form.email, phone: form.phone, purpose: form.purpose, timing: form.timing })
            .then((result) => ({ requestId: result.requestId, requestCode: result.requestCode }));
      setSaved(record); persist(storageKey, record); setStatus("pending");
      toast("連絡先開示を申請しました。");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "申請できませんでした。時間をおいて再度お試しください。");
    } finally { setBusy(false); }
  };

  const demoApprove = () => {
    if (saved) { const record = { ...saved, demoApproved: true }; setSaved(record); persist(storageKey, record); }
    setStatus("approved");
    setOwnerContact({ name: "サンプル掲載者（架空）", email: "sample@example.com", phone: "000-0000-0000（架空）" });
  };
  const reset = () => { setSaved(null); setStatus(null); setOwnerContact(null); persist(storageKey, null); };

  return <>
    <span className="kicker">CONTACT WITH CONSENT</span><h2>連絡先の開示を申請</h2>
    <ol className="contact-steps">
      <li className={!saved ? "is-current" : ""}>申請する</li>
      <li className={saved && status === "pending" ? "is-current" : ""}>掲載者が承認</li>
      <li className={status === "approved" ? "is-current" : ""}>連絡先が開示</li>
    </ol>
    <p className="contact-flow-note">掲載者が承認すると、お互いの連絡先が開示され、サイト内のトークやメール・電話で直接連絡できます。承認前は、あなたの連絡先も掲載者に表示されません。</p>
    {error && <div className="error-box" role="alert">{error}</div>}
    {saved && status === "approved" && ownerContact ? <div className="contact-approved">
      <b>🎉 マッチしました。掲載者の連絡先です</b>
      <dl>
        <div><dt>お名前・団体名</dt><dd>{ownerContact.name || "記載なし"}</dd></div>
        {ownerContact.email && <div><dt>メール</dt><dd><a href={`mailto:${ownerContact.email}?subject=${encodeURIComponent("家マッチ掲載物件について：" + property.title)}`}>{ownerContact.email}</a></dd></div>}
        {ownerContact.phone && <div><dt>電話</dt><dd><a href={`tel:${ownerContact.phone.replace(/[^0-9+]/g, "")}`}>{ownerContact.phone}</a></dd></div>}
      </dl>
      <p>最初の連絡では、家マッチで見た物件名と、見学・条件確認の希望を伝えるとスムーズです。金銭のやり取りや契約は、権利関係を確認してから当事者間で慎重に進めてください。</p>
      {saved.sample
        ? <p className="muted">架空サンプル物件のため、トークは使えません。実際の掲載物件では、ここから掲載者とトークできます。</p>
        : <>
          <button className="button button-dark button-full chat-toggle" onClick={() => setChatOpen((open) => !open)} aria-expanded={chatOpen}>{chatOpen ? "トークを閉じる" : "💬 掲載者とトークする"}</button>
          {chatOpen && <ChatPanel requestId={saved.requestId} role="requester" code={saved.requestCode}/>}
        </>}
    </div> : saved && status === "declined" ? <div className="closed-inquiry">
      <b>今回は開示に至りませんでした。</b>
      <p>掲載者の都合により見送り、または申請期限切れです。別の家も探してみてください。</p>
      <button className="button button-outline" onClick={reset}>もう一度申請する</button>
    </div> : saved ? <div className="contact-pending">
      <b>申請を受け付けました。掲載者の承認待ちです。</b>
      <p>申請コード：<code>{saved.requestCode}</code><br/>このコードはこのブラウザーに保存されています。掲載者が管理画面で承認すると、ここに連絡先が表示されます。</p>
      {saved.sample
        ? <><p className="muted">これは架空サンプル物件のため、実際の掲載者はいません。流れを試すためのデモ承認ができます。</p><button className="button button-dark button-full" onClick={demoApprove}>サンプル掲載者として承認する（デモ）</button></>
        : <button className="button button-dark button-full" disabled={busy} onClick={() => void checkStatus(saved)}>{busy ? "確認しています…" : "承認されたか確認する"}</button>}
      <button className="text-link contact-reset" onClick={reset}>申請を取り消して最初から</button>
    </div> : !accepting ? <div className="closed-inquiry"><b>現在、連絡先開示の申請を受け付けていません。</b><p>受付状況は掲載者の申告によるものです。</p></div> : <form onSubmit={submit}>
      <Field label="お名前" required><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name"/></Field>
      <Field label="メールアドレス" required><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email"/></Field>
      <Field label="電話番号（任意）"><input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} autoComplete="tel"/></Field>
      <Field label="連絡の目的" required><select value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })}>{CONTACT_PURPOSES.map((purpose) => <option key={purpose}>{purpose}</option>)}</select></Field>
      <Field label="希望する時期" required><select value={form.timing} onChange={(e) => setForm({ ...form, timing: e.target.value })}>{CONTACT_TIMINGS.map((timing) => <option key={timing}>{timing}</option>)}</select></Field>
      <label className="consent"><input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })}/><span>18歳以上です。掲載者が承認した場合に、私の連絡先が掲載者に開示され、掲載者の連絡先を受け取ることに同意します。連絡は当事者間で直接行います。</span></label>
      <button className="button button-dark button-full" disabled={!form.consent || busy}>{busy ? "申請しています…" : "連絡先の開示を申請する　→"}</button>
    </form>}
  </>;
}



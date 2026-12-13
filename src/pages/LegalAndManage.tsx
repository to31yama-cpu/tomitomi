import { useState } from "react";
import { isAllowedImageReference, PREFECTURES, SELECTION_PRIORITY_LABELS, type Availability, type Category, type OwnerContactRequest, type Property } from "../types";
import { Breadcrumbs, Field, LegalNotice, PageIntro, StatusBadge } from "../ui";
import { ApiRequestError, decideOwnerContactRequest, listOwnerContactRequests, verifyOwnerProperty } from "../api";
import { ImageUploadField } from "../ImageUploadField";
import { SpecialNoteTagPicker } from "../SpecialNoteTags";
import { normalizeSpecialNoteTags } from "../specialNotes";

export function LegalPage({ kind }: { kind: string }) {
  const page = kind === "/terms"
    ? { title: "利用規約", intro: "本規約は、家マッチの試作サービスの利用条件を定めます。", blocks: [["サービス内容", "本サービスは、空き家・土地の情報掲載と、双方の同意に基づく連絡先開示を行う試作です。サイト内メッセージはありません。連絡先開示の申請を掲載者が承認した場合に限り、申請者と掲載者の連絡先が互いに開示され、連絡は当事者間で直接行います。アップロードした写真はサーバーに保存され、掲載が公開されると閲覧者にも表示されます。"], ["当事者間の取引", "運営者は宅地建物取引業者ではなく、媒介・代理・交渉・契約締結を行いません。掲載情報や権利・現地の状態を保証しません。"], ["利用者の責任", "掲載者は適法かつ正確な情報の提供に努め、検討者は現地・権利・法令・費用を確認してください。開示された連絡先は当該物件に関する連絡の目的にのみ使用し、第三者への提供や営業目的の利用は禁止します。18歳未満は利用できません。"]] }
    : kind === "/privacy"
      ? { title: "個人情報の取扱い", intro: "このページは試作サービス用の方針案です。実在の個人情報を入力しないでください。", blocks: [["取得する情報", "掲載申請、希望登録、お問い合わせフォームに入力されたお名前、連絡先、メッセージ等と、掲載者がアップロードした写真を取得します。"], ["利用目的", "試作データの保存・表示・運営者による受付確認に使用します。連絡先開示の申請情報は、掲載者が承認した場合に限り、申請者の連絡先を掲載者へ、掲載者の連絡先を申請者へ開示するために使用します。承認前の申請者の連絡先は掲載者に表示されません。"], ["保存・管理", "フォーム送信時は入力内容を試作サーバーのJSONデータファイルに保存し、写真は同じサーバーの画像フォルダーに保存します。管理画面からデータを確認・書き出し・初期化できます。開発用管理パスワードは公開環境で使用しないでください。試作環境の保存期間やバックアップは整備されていません。本番では保存期間、管理方法、委託先、開示・削除の手続き、漏えい時の対応を定め、専門家の確認を受けてください。"]] }
      : { title: "免責事項", intro: "本サービスは企画・動作確認を目的とした試作版です。", blocks: [["情報の正確性", "掲載情報は架空サンプルまたは入力内容です。正確性、完全性、最新性を保証しません。"], ["取引・専門的判断", "運営者は取引の媒介、代理、交渉、契約締結、権利確認、法的・税務的助言を行いません。"], ["試作の制限", "実際の取引判断や個人情報の入力に使用しないでください。本番運用の前に専門家による確認が必要です。"]] };
  return <div className="wrap page-wrap narrow"><Breadcrumbs items={[{ label: "ホーム", to: "/" }, { label: page.title }]} /><PageIntro kicker="INFORMATION" title={page.title} text={page.intro}/><div className="demo-warning legal-warning"><b>暫定文面</b><span>試作版の仮ページです。本番運用前に専門家による確認・修正が必要です。</span></div><div className="legal-content">{page.blocks.map((b) => <section key={b[0]}><h2>{b[0]}</h2><p>{b[1]}</p></section>)}</div><LegalNotice/></div>;
}

export function SimplePage({ go, title, text }: { go: (to: string) => void; title: string; text: string }) { return <div className="wrap page-wrap narrow empty-page"><Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: title }]} /><div className="empty-state"><span>⌂</span><h1>{title}</h1><p>{text}</p><button className="button button-dark" onClick={() => go("/")}>トップページへ　→</button></div></div>; }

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
            <div className="form-section-head"><h2>連絡先開示の申請</h2><p>承認すると、あなたの連絡先が申請者に開示され、申請者の連絡先もここに表示されます。承認前は申請者の連絡先は表示されません。連絡は当事者間で直接行ってください。</p></div>
            {contactRequests === null ? <p className="muted">申請を読み込んでいます…</p>
              : contactRequests.length === 0 ? <p className="muted">まだ申請はありません。申請があるとここに表示されます（メール通知はありません）。</p>
              : <ul className="contact-request-list">{contactRequests.map((entry) => <li key={entry.id} className="contact-request-item">
                  <div className="contact-request-head"><b>{entry.name}さん</b><span className={`contact-status is-${entry.status}`}>{entry.status === "pending" ? "承認待ち" : entry.status === "approved" ? "開示済み" : "見送り"}</span></div>
                  <p>目的：{entry.purpose}　·　時期：{entry.timing}　·　{new Date(entry.createdAt).toLocaleDateString("ja-JP")}申請</p>
                  {entry.status === "approved" && <p className="contact-request-contact">{entry.email && <>メール：<a href={`mailto:${entry.email}`}>{entry.email}</a><br/></>}{entry.phone && <>電話：<a href={`tel:${entry.phone.replace(/[^0-9+]/g, "")}`}>{entry.phone}</a></>}</p>}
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

function ListingFieldsEdit({ initial, onSave, onUploadImage, saving }: { initial: Property; onSave: (value: Partial<Property>) => void; onUploadImage: (file: File) => Promise<string>; saving: boolean }) {
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    title: initial.title, prefecture: initial.prefecture, municipality: initial.municipality,
    category: initial.category, price: initial.price, ownerContribution: initial.ownerContribution || 0, propertyType: initial.propertyType,
    floorPlan: initial.floorPlan, structure: initial.structure, builtYear: initial.builtYear,
    buildingArea: initial.buildingArea, landArea: initial.landArea, occupancy: initial.occupancy,
    condition: initial.condition, handover: initial.handover, availability: initial.availability || "open" as Availability,
    zoning: initial.zoning, taxAmount: initial.taxAmount, parking: initial.parking, utilities: initial.utilities,
    access: initial.access, repairs: initial.repairs, notes: initial.notes, rights: initial.rights,
    disclosure: initial.disclosure, selectionPriority: initial.selectionPriority || "any", preferredUse: initial.preferredUse || "",
    specialNoteTags: normalizeSpecialNoteTags(initial.specialNoteTags, initial.specialNotes),
    images: Array.isArray(initial.images) ? initial.images : [],
    contactName: initial.contactName, contactEmail: initial.contactEmail, contactPhone: initial.contactPhone,
  });
  const save = () => {
    if (!form.title.trim() || !form.municipality.trim()) { setError("タイトルと市町村を入力してください。"); return; }
    if (!Number.isFinite(form.price) || form.price < 0) { setError("希望価格は0円以上で入力してください。"); return; }
    if (form.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail)) { setError("メールアドレスの形式を確認してください。"); return; }
    const images = form.images.map((x) => x.trim()).filter(Boolean);
    if (images.length > 6) { setError("写真URLは6件までです。"); return; }
    if (images.some((src) => !isAllowedImageReference(src))) { setError("写真URLはhttps://から始まるURLか、アップロード済みの画像を指定してください。"); return; }
    setError("");
    onSave({ ...form, price: form.category === "free" ? 0 : form.price, ownerContribution: form.category === "bargain" ? form.ownerContribution : 0, images });
  };
  return <div className="form-card">
    <div className="form-section-head"><h2>掲載内容の編集</h2><p>変更はサーバーに保存され、運営者の確認後に再公開されます。</p></div>
    {error && <div className="error-box" role="alert">{error}</div>}
    <div className="form-grid">
      <Field label="タイトル" required><input maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}/></Field>
      <Field label="都道府県"><select value={form.prefecture} onChange={(e) => setForm({ ...form, prefecture: e.target.value })}>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field>
      <Field label="市町村" required><input value={form.municipality} onChange={(e) => setForm({ ...form, municipality: e.target.value })}/></Field>
      <Field label="掲載区分"><select value={form.category} onChange={(e) => { const category = e.target.value as Category; setForm({ ...form, category, price: category === "free" ? 0 : form.price, ownerContribution: category === "bargain" ? form.ownerContribution : 0 }); }}><option value="free">0円譲渡</option><option value="bargain">お手頃物件</option><option value="paid-transfer">有償譲渡</option></select></Field>
      <Field label="希望価格（円）"><input type="number" min="0" value={form.price} disabled={form.category === "free"} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}/></Field>
      {form.category === "bargain" && <Field label="所有者の費用負担目安（円・任意）" hint="引取り費用などを所有者が負担する場合の希望額です。"><input type="number" min="0" value={form.ownerContribution} onChange={(e) => setForm({ ...form, ownerContribution: Number(e.target.value) })}/></Field>}
      <Field label="物件種別"><select value={form.propertyType} onChange={(e) => setForm({ ...form, propertyType: e.target.value })}><option>戸建て</option><option>古民家</option><option>土地</option><option>空き地</option><option>マンション</option><option>店舗</option><option>倉庫</option><option>その他</option></select></Field>
      <Field label="間取り"><input value={form.floorPlan} onChange={(e) => setForm({ ...form, floorPlan: e.target.value })}/></Field>
      <Field label="構造"><input value={form.structure} onChange={(e) => setForm({ ...form, structure: e.target.value })}/></Field>
      <Field label="築年"><input value={form.builtYear} onChange={(e) => setForm({ ...form, builtYear: e.target.value })}/></Field>
      <Field label="建物面積（㎡）"><input type="number" min="0" value={form.buildingArea} onChange={(e) => setForm({ ...form, buildingArea: e.target.value })}/></Field>
      <Field label="土地面積（㎡）"><input type="number" min="0" value={form.landArea} onChange={(e) => setForm({ ...form, landArea: e.target.value })}/></Field>
      <Field label="現況"><select value={form.occupancy} onChange={(e) => setForm({ ...form, occupancy: e.target.value })}><option>空き家</option><option>居住中</option><option>賃貸中</option><option>その他</option></select></Field>
      <Field label="問い合わせ受付状況"><select value={form.availability} onChange={(e) => setForm({ ...form, availability: e.target.value as Availability })}><option value="open">受付中</option><option value="paused">一時停止</option><option value="closed">受付終了</option></select></Field>
      <Field label="引渡し"><select value={form.handover} onChange={(e) => setForm({ ...form, handover: e.target.value })}><option>相談</option><option>即時</option><option>相続整理後</option><option>解体後</option></select></Field>
      <Field label="条件で重視すること"><select value={form.selectionPriority} onChange={(e) => setForm({ ...form, selectionPriority: e.target.value as keyof typeof SELECTION_PRIORITY_LABELS })}>{Object.entries(SELECTION_PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
      <Field label="希望する活用方法"><input maxLength={1000} value={form.preferredUse} onChange={(e) => setForm({ ...form, preferredUse: e.target.value })}/></Field>
      <Field label="用途地域"><input value={form.zoning} onChange={(e) => setForm({ ...form, zoning: e.target.value })}/></Field>
      <Field label="税額（目安）"><input value={form.taxAmount} onChange={(e) => setForm({ ...form, taxAmount: e.target.value })}/></Field>
      <Field label="駐車場"><input value={form.parking} onChange={(e) => setForm({ ...form, parking: e.target.value })}/></Field>
      <Field label="設備・ライフライン"><input value={form.utilities} onChange={(e) => setForm({ ...form, utilities: e.target.value })}/></Field>
      <Field label="交通・アクセス"><input value={form.access} onChange={(e) => setForm({ ...form, access: e.target.value })}/></Field>
      <Field label="修繕の目安"><input value={form.repairs} onChange={(e) => setForm({ ...form, repairs: e.target.value })}/></Field>
      <Field label="権利に関する情報"><input value={form.rights} onChange={(e) => setForm({ ...form, rights: e.target.value })}/></Field>
      <Field label="掲載者名"><input value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })}/></Field>
      <Field label="掲載者メール"><input type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}/></Field>
      <Field label="掲載者電話"><input type="tel" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}/></Field>
      <div className="span-two"><Field label="建物・土地の状態"><textarea rows={3} value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })}/></Field></div>
      <div className="span-two"><SpecialNoteTagPicker value={form.specialNoteTags} onChange={(specialNoteTags) => setForm({ ...form, specialNoteTags })}/></div>
      <div className="span-two"><Field label="その他の条件"><textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}/></Field></div>
      <div className="span-two"><Field label="告知事項"><textarea rows={2} value={form.disclosure} onChange={(e) => setForm({ ...form, disclosure: e.target.value })}/></Field></div>
      <div className="span-two"><Field label="写真URL（任意、1行に1つ）"><textarea rows={3} value={form.images.filter((src) => src.startsWith("https://")).join("\n")} onChange={(e) => setForm({ ...form, images: [...form.images.filter((src) => src.startsWith("/api/uploads/")), ...e.target.value.split("\n")] })} placeholder="https://example.com/photo.jpg"/></Field><ImageUploadField images={form.images} onChange={(images) => setForm({ ...form, images })} onUpload={onUploadImage} disabled={saving}/></div>
    </div>
    <button className="button button-dark" disabled={saving} onClick={save}>{saving ? "保存しています…" : "変更を保存する　→"}</button>
    <p className="tiny muted">変更後は運営者の確認待ちになり、確認後に公開へ戻せます。</p>
  </div>;
}


import { useEffect, useState } from "react";
import { CAT, CONTACT_PURPOSES, CONTACT_TIMINGS, LEGAL, money, persist, read, SELECTION_PRIORITY_LABELS, type ContactRequestStatus, type Inquiry, type Property, type Report } from "../types";
import { createContactRequest, getContactRequestStatus } from "../api";
import { AvailabilityBadge, Breadcrumbs, CategoryTag, Field, LegalNotice, Link, SampleNote, StatusBadge } from "../ui";
import { Cover, PropertyCard } from "./PropertyCard";
import { detailCards, mapLink } from "../detailFields";
import { SpecialNoteBadges } from "../SpecialNoteTags";
import { SPECIAL_NOTE_DISCLAIMER, normalizeSpecialNoteTags, specialNoteLabels } from "../specialNotes";

export function DetailPage({ property, go, properties, favorite, toggleFavorite, compare, toggleCompare, onReport, toast }: {
  property: Property; go: (to: string) => void; properties: Property[]; favorite: boolean; toggleFavorite: (id: string) => void;
  compare: string[]; toggleCompare: (id: string) => void; onInquiry: (item: Omit<Inquiry, "id" | "status" | "createdAt">) => Promise<{ storedOnServer: boolean; error: string }>;
  onReport: (report: Omit<Report, "id" | "createdAt" | "handled">) => Promise<{ storedOnServer: boolean; error: string }>; toast: (value: string) => void;
}) {
  const [reportMessage, setReportMessage] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportSent, setReportSent] = useState(false);
  const [lightbox, setLightbox] = useState(-1);
  const [report, setReport] = useState({ reason: "情報が古い", message: "" });
  const acceptingInquiries = (property.availability || "open") === "open";
  const images = property.images.length ? property.images : [];
  useEffect(() => { if (lightbox < 0) return; const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setLightbox(-1); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [lightbox]);

  const similar = properties.filter((p) => p.id !== property.id && p.status === "public" && (p.category === property.category || p.municipality === property.municipality)).slice(0, 3);
  const submitReport = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = await onReport({ propertyId: property.id, ...report });
    setReportMessage(result.error); setReportSent(true);
  };
  const share = async () => { const url = window.location.href; try { if (navigator.share) { await navigator.share({ title: property.title, url }); return; } await navigator.clipboard.writeText(url); toast("URLをコピーしました。"); } catch { toast("共有できませんでした。"); } };
  const print = () => window.print();

  const noteTags = normalizeSpecialNoteTags(property.specialNoteTags, property.specialNotes);
  const detailMap: Record<string, string> = {
    category: CAT[property.category], occupancy: property.occupancy, handover: property.handover,
    listingRole: ({ owner: "所有者本人", "authorized-agent": "所有者の許可を得た掲載代行", business: "法人・団体" } as Record<string, string>)[property.listingRole] ?? "未設定",
    location: property.prefecture + " " + property.municipality + "（詳細住所は非公開）",
    access: property.access, floorPlan: property.floorPlan,
    landArea: property.landArea ? property.landArea + "㎡" : "", buildingArea: property.buildingArea ? property.buildingArea + "㎡" : "",
    rights: property.rights, structure: property.structure, builtYear: property.builtYear ? (property.builtYear.endsWith("頃") ? property.builtYear : property.builtYear + "頃") : "",
    zoning: property.zoning, taxAmount: property.taxAmount, parking: property.parking, utilities: property.utilities, repairs: property.repairs,
    specialNotes: specialNoteLabels(noteTags).map((label) => label + "（要確認）").join("・"),
    selectionPriority: SELECTION_PRIORITY_LABELS[property.selectionPriority] ?? "特に指定なし", preferredUse: property.preferredUse,
  };

  return <div className="wrap page-wrap">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "物件一覧", to: "/listings" }, { label: `${property.prefecture} ${property.municipality}` }]} />
    <div className="detail-head">
      <div><CategoryTag category={property.category}/><h1>{property.title}</h1><p>{property.prefecture} {property.municipality}　·　<StatusBadge status={property.status}/></p><AvailabilityBadge availability={property.availability}/></div>
      <div className="detail-head-actions">
        <button className={"button " + (favorite ? "button-saved" : "button-outline")} onClick={() => toggleFavorite(property.id)}>{favorite ? "♥ お気に入り済み" : "♡ お気に入りに追加"}</button>
        <button className={"button " + (compare.includes(property.id) ? "button-saved" : "button-outline")} onClick={() => toggleCompare(property.id)}>{compare.includes(property.id) ? "✓ 比較に追加済み" : "⇄ 比較に追加"}</button>
      </div>
    </div>
    {property.isSample && <SampleNote/>}
    <div className="detail-grid">
      <div>
        <Cover property={property} large/>
        {images.length > 1 && <div className="gallery-thumbs">{images.map((src, i) => <button key={src + i} onClick={() => setLightbox(i)}><img src={src} alt={property.title + " の画像" + (i + 1)} onError={(e) => { e.currentTarget.parentElement!.style.display = "none"; }}/></button>)}</div>}
        {images.length === 0 && <div className="gallery-placeholder">写真の登録はまだありません（試作サンプルのため、URL掲載のみ対応）。</div>}
        {images.length > 0 && <div className="gallery-hint">写真をタップすると拡大表示できます。</div>}
        {lightbox >= 0 && <div className="lightbox" onClick={() => setLightbox(-1)}><img src={images[lightbox]} alt="拡大写真"/><button className="lightbox-close" aria-label="閉じる">×</button></div>}
        <div className="detail-price"><span>掲載者の希望価格・譲渡代金</span><strong>{money(property.price)}</strong><small>譲渡代金・価格以外に手続きや修繕の費用がかかる場合があります。</small></div>
        {property.ownerContribution > 0 && <div className="detail-price detail-contribution"><span>所有者の費用負担目安</span><strong>{money(property.ownerContribution)}</strong><small>費用負担の可否・金額・条件は掲載者に直接ご確認ください。運営者は金銭を預かりません。</small></div>}
        {noteTags.length > 0 && <section className="detail-card note-section">
          <h2>特記事項（掲載者申告）</h2>
          <SpecialNoteBadges tags={noteTags}/>
          <p className="note-hint">{SPECIAL_NOTE_DISCLAIMER}</p>
        </section>}
        <section className="detail-card">
          <h2>物件の基本情報</h2>
          <div className="info-grid">{detailCards().map((d) => <Info key={d.key} label={d.label} value={detailMap[d.key] ?? ""}/>)}</div>
        </section>
        <section className="detail-card">
          <h2>物件について</h2>
          <p className="detail-description">{property.condition || "状態の詳細は掲載者へお問い合わせください。"}</p>
          {property.notes && <p className="detail-description">{property.notes}</p>}
          {property.disclosure && <div className="extra-info"><Info label="告知事項" value={property.disclosure}/></div>}
        </section>
        <section className="detail-card">
          <h2>所在地と資料</h2>
          <div className="approx-location">
            <div className="map-drawing"><div className="map-road road-a"></div><div className="map-road road-b"></div><div className="map-park">緑地</div><span className="map-pin">●</span><small>地図イメージ</small></div>
            <div><b>所在地の表示について</b><p>詳細住所は安全・プライバシーのため掲載していません。地図は試作のイメージで正確な位置を示すものではありません。</p><a className="button button-outline button-small" href={mapLink(property.prefecture, property.municipality)} target="_blank" rel="noreferrer">地図アプリで開く（{property.municipality || property.prefecture}）↗</a></div>
          </div>
          <div className="reference-docs">
            <b>参考資料として確認したいこと（お問い合わせ時にご相談ください）</b>
            <ul><li>登記・権利関係（所有者・共有・抵当権などの確認）</li><li>固定資産税の直近納税額と本事業での税額目安</li><li>接道・法令上の制限（用途地域・建ぺい率など）</li><li>残置物の範囲と処分方法、ライフラインの復旧状況</li></ul>
            <small>本サイトは資料の保管・提供を行いません。最終的な判断の前に、宅建業者・司法書士・税理士等の専門家への確認が必要です。</small>
          </div>
        </section>
        <LegalNotice small/>
        <div className="report-row"><span>掲載情報に不備を見つけましたか？</span><button className="text-link" onClick={() => setReportOpen(!reportOpen)}>掲載内容を報告</button></div>
        {reportOpen && (reportSent ? <div className="success-box">{reportMessage ? `このブラウザーに保存しました。${reportMessage}` : "掲載報告を受け付け、運営画面に保存しました。"}</div> : <form className="detail-card report-form" onSubmit={submitReport}><h3>掲載内容の報告</h3><Field label="報告理由"><select value={report.reason} onChange={(e) => setReport({ ...report, reason: e.target.value })}><option>情報が古い</option><option>内容に誤りがある</option><option>不適切な掲載</option><option>その他</option></select></Field><Field label="補足"><textarea value={report.message} onChange={(e) => setReport({ ...report, message: e.target.value })} rows={3}/></Field><button className="button button-outline">報告する</button></form>)}
        <div className="detail-actions-row">
          <button className="button button-outline" onClick={() => go("/listings")}>一覧へ戻る　←</button>
          <button className="button button-outline" onClick={print}>印刷する</button>
          <button className="button button-outline" onClick={share}>共有する</button>
        </div>
        {similar.length > 0 && <section className="detail-card similar-section"><h2>類似物件</h2><p className="muted">同じ掲載区分または同じ市町村の物件です。</p><div className="card-grid similar-grid">{similar.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={false} toggleFavorite={() => toggleFavorite(p.id)}/>)}</div></section>}
      </div>
      <aside className="inquiry-card">
        <div className="inquiry-sticky">
          <ContactDisclosure property={property} accepting={acceptingInquiries} toast={toast}/>
          <div className="privacy-note">実際の条件は当事者間で確認してください。{LEGAL}</div>
        </div>
      </aside>
    </div>
  </div>;
}


type SavedContactRequest = { requestId: string; requestCode: string; sample?: boolean; demoApproved?: boolean };

function ContactDisclosure({ property, accepting, toast }: { property: Property; accepting: boolean; toast: (value: string) => void }) {
  const storageKey = `ib-contact-request-${property.id}`;
  const [saved, setSaved] = useState<SavedContactRequest | null>(() => read<SavedContactRequest | null>(storageKey, null));
  const [status, setStatus] = useState<ContactRequestStatus | null>(null);
  const [ownerContact, setOwnerContact] = useState<{ name: string; email: string; phone: string } | null>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "", purpose: CONTACT_PURPOSES[0] as string, timing: CONTACT_TIMINGS[0] as string, consent: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
    <p className="contact-flow-note">サイト内メッセージはありません。掲載者が承認すると、お互いの連絡先が開示され、メールや電話で直接連絡できます。承認前は、あなたの連絡先も掲載者に表示されません。</p>
    {error && <div className="error-box" role="alert">{error}</div>}
    {saved && status === "approved" && ownerContact ? <div className="contact-approved">
      <b>🎉 マッチしました。掲載者の連絡先です</b>
      <dl>
        <div><dt>お名前・団体名</dt><dd>{ownerContact.name || "記載なし"}</dd></div>
        {ownerContact.email && <div><dt>メール</dt><dd><a href={`mailto:${ownerContact.email}?subject=${encodeURIComponent("家マッチ掲載物件について：" + property.title)}`}>{ownerContact.email}</a></dd></div>}
        {ownerContact.phone && <div><dt>電話</dt><dd><a href={`tel:${ownerContact.phone.replace(/[^0-9+]/g, "")}`}>{ownerContact.phone}</a></dd></div>}
      </dl>
      <p>最初の連絡では、家マッチで見た物件名と、見学・条件確認の希望を伝えるとスムーズです。金銭のやり取りや契約は、権利関係を確認してから当事者間で慎重に進めてください。</p>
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

function Info({ label, value }: { label: string; value: string }) { return <div className="info-item"><small>{label}</small><b>{value || "記載なし"}</b></div>; }


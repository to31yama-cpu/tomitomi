import { featureLabel, initialCost, isRent, kindOf, moveInTotal, shortYen, walkMinutesOf } from "../domain/rent";
import { Price } from "../components/Price";
import { useEffect, useState } from "react";
import { CAT, LEGAL, SELECTION_PRIORITY_LABELS } from "../domain/constants";
import { money } from "../domain/format";
import type { Inquiry, Property, Report } from "../domain/types";
import { AvailabilityBadge, Breadcrumbs, CategoryTag, Field, Info, LegalNotice, Link, PropertyStats, SampleNote, StatusBadge } from "../components/ui";
import { Cover, HeartIcon, PropertyCard } from "../components/PropertyCard";
import { PosterLine, PriceTag, ShareIcon, shareProperty } from "../components/FeedPost";
import { hashtagsOf, tagHref, timeAgo } from "../domain/hashtags";
import { TalkStart } from "../components/TalkStart";
import { CostEstimate } from "../components/CostEstimate";
import { Badges } from "../components/LoginRequired";
import type { Auth } from "../app/useAuth";
import type { SavedTalk } from "../lib/storage";
import { detailCards, mapLink } from "../domain/detailFields";
import { SpecialNoteBadges } from "../components/SpecialNoteTags";
import { SPECIAL_NOTE_DISCLAIMER, normalizeSpecialNoteTags, specialNoteLabels } from "../domain/specialNotes";

export function DetailPage({ property, go, properties, favorite, toggleFavorite, onReport, toast, savedTalks, setSavedTalks, auth }: {
  property: Property; go: (to: string) => void; properties: Property[]; favorite: boolean; toggleFavorite: (id: string) => void;
  onInquiry: (item: Omit<Inquiry, "id" | "status" | "createdAt">) => Promise<{ storedOnServer: boolean; error: string }>;
  onReport: (report: Omit<Report, "id" | "createdAt" | "handled">) => Promise<{ storedOnServer: boolean; error: string }>; toast: (value: string) => void;
  savedTalks: SavedTalk[]; setSavedTalks: (update: (all: SavedTalk[]) => SavedTalk[]) => void; auth: Auth;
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
  const rent = isRent(property.category);
  const walk = walkMinutesOf(property);
  const headFacts = [property.propertyType, property.floorPlan, property.buildingArea ? `${property.buildingArea}㎡` : "", !rent && property.landArea ? `土地 ${property.landArea}㎡` : "", walk !== null ? `駅から徒歩${walk}分` : ""].filter(Boolean);
  const detailMap: Record<string, string> = {
    category: CAT[property.category], occupancy: property.occupancy, handover: property.handover,
    listingRole: ({ owner: "所有者本人", "authorized-agent": "所有者の許可を得た掲載代行", business: "法人・団体" } as Record<string, string>)[property.listingRole] ?? "未設定",
    location: property.prefecture + " " + property.municipality + "（詳細住所は非公開）",
    access: property.access, floorPlan: property.floorPlan,
    landArea: property.landArea ? property.landArea + "㎡" : "", buildingArea: property.buildingArea ? property.buildingArea + "㎡" : "",
    rights: property.rights, structure: property.structure, builtYear: property.builtYear ? (property.builtYear.endsWith("頃") ? property.builtYear : property.builtYear + "頃") : "",
    zoning: property.zoning, taxAmount: property.taxAmount, parking: property.parking, utilities: property.utilities, repairs: property.repairs,
    buildingState: property.buildingState || "", gas: property.gas || "", boundary: property.boundary || "", leftovers: property.leftovers || "", roofLeak: property.roofLeak || "",
    termite: property.termite || "", rebuild: property.rebuild || "", inheritanceRegistration: property.inheritanceRegistration || "", registry: property.registry || "",
    specialNotes: specialNoteLabels(noteTags).map((label) => label + "（要確認）").join("・"),
    selectionPriority: SELECTION_PRIORITY_LABELS[property.selectionPriority] ?? "特に指定なし", preferredUse: property.preferredUse,
  };

  const tags = hashtagsOf(property, 8);
  return <div className="wrap page-wrap post-page">
    <div className="post-layout">
      <div className="post-media">
        <div className="post-poster-mobile"><PosterLine property={property} extra={<button type="button" className="post-share" onClick={() => void shareProperty(property, toast)} aria-label="共有する"><ShareIcon/></button>}/></div>
        <Cover property={property} large/>
        {images.length > 1 && <div className="gallery-thumbs">{images.map((src, i) => <button key={src + i} onClick={() => setLightbox(i)}><img src={src} alt={property.title + " の画像" + (i + 1)} onError={(e) => { e.currentTarget.parentElement!.style.display = "none"; }}/></button>)}</div>}
        {images.length === 0 && <div className="gallery-placeholder">写真の登録はまだありません（試作サンプルのため、URL掲載のみ対応）。</div>}
        {images.length > 0 && <div className="gallery-hint">写真をタップすると拡大表示できます。</div>}
        {lightbox >= 0 && <div className="lightbox" onClick={() => setLightbox(-1)}><img src={images[lightbox]} alt="拡大写真"/><button className="lightbox-close" aria-label="閉じる">×</button></div>}
      </div>
      {acceptingInquiries && <div className="detail-mobile-cta"><button type="button" className={"button " + (favorite ? "button-saved" : "button-outline")} onClick={() => toggleFavorite(property.id)} aria-pressed={favorite} aria-label={favorite ? "お気に入りを解除" : "お気に入りに追加"}><HeartIcon filled={favorite}/></button><a className="button button-dark" href="#inquiry" onClick={(event) => { event.preventDefault(); document.getElementById("inquiry")?.scrollIntoView({ behavior: "smooth", block: "start" }); (document.querySelector("#inquiry textarea") as HTMLTextAreaElement | null)?.focus({ preventScroll: true }); }}>掲載者にメッセージを送る</a></div>}
<aside className="post-side inquiry-card" id="inquiry">
        <div className="post-poster-pc"><PosterLine property={property} extra={<button type="button" className="post-share" onClick={() => void shareProperty(property, toast)} aria-label="共有する"><ShareIcon/></button>}/></div>
        <section className="post-price" aria-label="金額">
          <p><span>{rent ? (kindOf(property.category)?.priceLabel ?? "家賃") : "価格"}</span><PriceTag property={property} large/>{!rent && Number(property.price) === 0 && <span className="price-tag-note">譲ります</span>}</p>
          {rent ? <dl><div><dt>敷金・礼金</dt><dd>{Number(property.deposit) > 0 ? shortYen(Number(property.deposit)) : "0"}・{Number(property.keyMoney) > 0 ? shortYen(Number(property.keyMoney)) : "0"}</dd></div><div><dt>初期費用の合計</dt><dd>{shortYen(initialCost(property))}</dd></div><div><dt>入居時に払う目安</dt><dd className="is-total"><b className="num">{shortYen(moveInTotal(property)).replace(/[万円]+$/, "")}</b>{shortYen(moveInTotal(property)).replace(/^[\d.,]+/, "")}</dd></div></dl>
            : <dl><div><dt>取引のかたち</dt><dd>{CAT[property.category]}</dd></div>{property.ownerContribution > 0 && <div><dt>持ち主が負担</dt><dd>{shortYen(property.ownerContribution)}</dd></div>}{property.landArea && <div><dt>土地</dt><dd>{property.landArea}㎡</dd></div>}</dl>}
        </section>
        <div className="post-caption">
          <div className="detail-badges"><StatusBadge status={property.status}/><AvailabilityBadge availability={property.availability}/>{property.isSample && <span className="tag">掲載例（架空）</span>}</div>
          <h1>{property.title}</h1>
          <p className="detail-place">{property.prefecture}{property.municipality}{headFacts.length > 0 && <>　{headFacts.join("　")}</>}</p>
          {property.description && <p className="post-text">{property.description}</p>}
          {tags.length > 0 && <p className="feed-tags">{tags.map((tag) => <Link key={tag.label} go={go} to={tagHref(tag)}>#{tag.label}</Link>)}</p>}
        </div>
        <div className="post-actions">
          <button type="button" className={"feed-action" + (favorite ? " is-on" : "")} onClick={() => toggleFavorite(property.id)} aria-pressed={favorite} aria-label={favorite ? "お気に入りを解除" : "お気に入りに追加"}><HeartIcon filled={favorite}/></button>
          <span><b>お気に入り {property.likes || 0}人</b>　閲覧 {property.views || 0}</span>
          <span className="feed-time">{timeAgo(property.publishedAt || property.createdAt)}</span>
        </div>
          <TalkStart property={property} accepting={acceptingInquiries} auth={auth} savedTalks={savedTalks} setSavedTalks={setSavedTalks} go={go} toast={toast}/>
          <div className="privacy-note">実際の条件は当事者間で確認してください。{LEGAL}</div>
      </aside>
    </div>
    <div className="post-details">
        {rent && <section className="detail-card rent-terms">
          <h2>賃貸の条件</h2>
          <div className="info-grid">
            <Info label={kindOf(property.category)?.priceLabel ?? "家賃"} value={`${money(property.price)}／${property.rentUnit || "月"}`}/>
            <Info label="共益費・管理費" value={Number(property.managementFee) > 0 ? money(Number(property.managementFee)) : "なし"}/>
            {property.category !== "space" && <><Info label="敷金" value={Number(property.deposit) > 0 ? money(Number(property.deposit)) : "なし"}/><Info label="礼金" value={Number(property.keyMoney) > 0 ? money(Number(property.keyMoney)) : "なし"}/></>}
            <Info label="その他の初期費用" value={Number(property.otherInitialCost) > 0 ? money(Number(property.otherInitialCost)) + (property.initialCostNote ? `（${property.initialCostNote}）` : "") : property.initialCostNote || "なし"}/>
            <Info label="入居・利用できる時期" value={property.availableFrom || ""}/>
            <Info label="契約期間" value={property.contractTerm || ""}/>
            <Info label="駅・バス停から" value={walk !== null ? `徒歩${walk}分` : ""}/>
          </div>
          {(property.features || []).length > 0 && <div className="rent-summary">{(property.features || []).map((id) => <span key={id} className="feature-chip">{featureLabel(id)}</span>)}</div>}
          <p className="muted small">金額は掲載者の申告です。保証会社の費用・火災保険・更新料など、ここにない費用がかからないか、契約前に必ず確認してください。</p>
        </section>}
        {!rent && (property.features || []).length > 0 && <div className="rent-summary">{(property.features || []).map((id) => <span key={id} className="feature-chip">{featureLabel(id)}</span>)}</div>}
        {noteTags.length > 0 && <section className="detail-card note-section">
          <h2>特記事項（掲載者申告）</h2>
          <SpecialNoteBadges tags={noteTags}/>
          <p className="note-hint">{SPECIAL_NOTE_DISCLAIMER}</p>
        </section>}
        <section className="detail-card">
          <h2>物件の基本情報</h2>
          <div className="info-grid">{detailCards().filter((d) => !rent || !["handover", "rights", "zoning", "taxAmount", "selectionPriority"].includes(d.key)).map((d) => <Info key={d.key} label={d.label} value={detailMap[d.key] ?? ""}/>)}</div>
        </section>
        <section className="detail-card">
          <h2>物件について</h2>
          {property.description && <p className="detail-description">{property.description}</p>}
          <p className="detail-description">{property.condition || "状態の詳細は掲載者へトークでお問い合わせください。"}</p>
          {property.notes && <p className="detail-description">{property.notes}</p>}
          {property.disclosure && <div className="extra-info"><Info label="告知事項" value={property.disclosure}/></div>}
        </section>
        {!rent && <CostEstimate property={property} onAskOwner={acceptingInquiries ? () => { const box = document.querySelector(".inquiry-card"); box?.scrollIntoView({ behavior: "smooth", block: "start" }); (box?.querySelector("textarea") as HTMLTextAreaElement | null)?.focus({ preventScroll: true }); } : undefined}/>}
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
        {reportOpen && (reportSent ? <div className="success-box">{reportMessage ? `このブラウザーに保存しました。${reportMessage}` : "掲載報告を受け付け、運営画面に保存しました。"}</div> : <form className="detail-card report-form" onSubmit={submitReport}><h3>掲載内容の報告</h3><Field label="報告理由"><select value={report.reason} onChange={(e) => setReport({ ...report, reason: e.target.value })}><option>情報が古い</option><option>内容に誤りがある</option><option>不適切な掲載</option><option>写真・文章の無断転載（権利侵害）</option><option>その他</option></select></Field><Field label="補足"><textarea value={report.message} onChange={(e) => setReport({ ...report, message: e.target.value })} rows={3}/></Field><button className="button button-outline">報告する</button></form>)}
        <div className="detail-actions-row">
          <button className="button button-outline" onClick={() => go("/listings")}>一覧へ戻る　←</button>
          <button className="button button-outline" onClick={print}>印刷する</button>
          <button className="button button-outline" onClick={share}>共有する</button>
        </div>
        {similar.length > 0 && <section className="detail-card similar-section"><h2>類似物件</h2><p className="muted">同じ掲載区分または同じ市町村の物件です。</p><div className="card-grid similar-grid">{similar.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={false} toggleFavorite={() => toggleFavorite(p.id)}/>)}</div></section>}
    </div>
  </div>;
}

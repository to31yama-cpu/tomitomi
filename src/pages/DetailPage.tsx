import { LuBadgeCheck, LuCircleAlert, LuCircleCheck, LuExternalLink, LuFlag, LuHeart, LuMapPin, LuMessageCircle, LuX } from "react-icons/lu";
import { purchaseChecklist } from "../domain/checklist";
import { setPageTitle, setShareMeta } from "../lib/pageTitle";
import { featureLabel, initialCost, isRent, kindOf, listPrice, moveInTotal, walkMinutesOf, placeOf } from "../domain/rent";
import { useEffect, useState } from "react";
import { CAT, LEGAL, SELECTION_PRIORITY_LABELS } from "../domain/constants";
import { money } from "../domain/format";
import type { Inquiry, Property, Report } from "../domain/types";
import { AvailabilityBadge, Breadcrumbs, Field, Info, PropertyStats, SampleNote, StatusBadge } from "../components/ui";
import { Cover, PropertyRow } from "../components/PropertyCard";
import { TalkStart } from "../components/TalkStart";
import { Badges } from "../components/LoginRequired";
import { problemTagsOf } from "../domain/conditionFields";
import { areaPath } from "../domain/areas";
import { showsVerification } from "../domain/verification";
import { KindTag, LeaseExplain } from "../components/Lease";
import { leaseLabel, leaseSummary, needsLease } from "../domain/lease";
import { VerificationSection, VerifyBadge } from "../components/Verification";
import { ConditionSection } from "../components/ConditionSection";
import { ProblemTagGroups } from "../components/SpecialNoteTags";
import { ownerBadgesOf, ownerOf } from "../domain/sampleProfiles";
import type { Auth } from "../app/useAuth";
import type { SavedTalk } from "../lib/storage";
import { detailCards, mapLink } from "../domain/detailFields";
import { SpecialNoteBadges } from "../components/SpecialNoteTags";
import { SPECIAL_NOTE_DISCLAIMER, normalizeSpecialNoteTags, specialNoteLabels } from "../domain/specialNotes";
import { isAiSampleImage, thumbOf } from "../domain/sampleImages";

/** 確認状況の欄に出す項目（売買では「物件の状態」「権利・土地情報」から外す）。 */
const VERIFIED_FIELDS = ["rebuild", "roadAccess", "boundary", "utilities", "roofLeak"];
const BASIC_KEYS = ["category", "listingRole", "location", "access", "floorPlan", "landArea", "buildingArea", "structure", "builtYear", "floors", "parking", "utilities"] as const;
const BASIC_LABELS: Record<(typeof BASIC_KEYS)[number] | "handover", string> = { category: "物件分類", listingRole: "掲載者区分", location: "所在地", access: "交通", floorPlan: "間取り", landArea: "土地面積", buildingArea: "建物面積", structure: "構造", builtYear: "築年", floors: "階数", parking: "駐車場", utilities: "上下水道・設備", handover: "引渡し" };

export function DetailPage({ property, go, properties, favorite, favorites = [], toggleFavorite, onReport, toast, savedTalks, setSavedTalks, auth }: {
  property: Property; go: (to: string) => void; properties: Property[]; favorite: boolean; favorites?: string[]; toggleFavorite: (id: string) => void;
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
  useEffect(() => {
    const summary = [placeOf(property), listPrice(property), property.floorPlan, property.buildingArea ? `建物${property.buildingArea}㎡` : ""].filter(Boolean).join("・");
    const undoTitle = setPageTitle(`${property.title}（${listPrice(property)}）| おうち掲示板`);
    const undoMeta = setShareMeta(`${property.title} | おうち掲示板`, `${summary}。${property.isSample ? "掲載例（架空のサンプル）です。" : "掲載者の申告による情報です。"}`);
    return () => { undoTitle(); undoMeta(); };
  }, [property]);
  useEffect(() => { if (lightbox < 0) return; const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setLightbox(-1); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [lightbox]);

  const owner = ownerOf(property);
  const ownerBadges = ownerBadgesOf(property);
  const ownerListings = owner ? properties.filter((p) => ownerOf(p)?.id === owner.id && p.status === "public") : [];
  const openOwner = (event?: React.MouseEvent) => { event?.preventDefault(); if (owner) go(`/users/${owner.id}`); };
  const ownerOthers = ownerListings.filter((p) => p.id !== property.id);
  const shownOthers = new Set(ownerOthers.slice(0, 4).map((p) => p.id));
  const similar = properties.filter((p) => p.id !== property.id && !shownOthers.has(p.id) && p.status === "public" && (p.category === property.category || p.municipality === property.municipality)).slice(0, 3);
  const submitReport = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = await onReport({ propertyId: property.id, ...report });
    setReportMessage(result.error); setReportSent(true);
  };
  const share = async () => { const url = window.location.href; try { if (navigator.share) { await navigator.share({ title: property.title, url }); return; } await navigator.clipboard.writeText(url); toast("URLをコピーしました。"); } catch { toast("共有できませんでした。"); } };
  const print = () => window.print();

  const checklist = purchaseChecklist(property);
  const unconfirmed = checklist.filter((item) => item.state === "unconfirmed").length;
  const acceptState = property.availability === "closed" || property.status === "sold" ? { label: "受付終了", tone: "closed" }
    : property.negotiating ? { label: "商談中", tone: "paused" }
    : property.availability === "paused" ? { label: "受付を一時停止中", tone: "paused" } : { label: "問い合わせ受付中", tone: "open" };
  // TODO: 「自治体」の区分はデータにまだない（listingRole の追加は要相談）
  const posterKind = property.listingRole === "business" ? "事業者" : property.listingRole === "authorized-agent" ? "個人（所有者の許可を得た掲載代行）" : "個人（所有者本人）";
  const postedAt = property.publishedAt || property.createdAt;
  const posted = postedAt && !Number.isNaN(new Date(postedAt).getTime()) ? new Date(postedAt).toLocaleDateString("ja-JP", { year: "numeric", month: "long", day: "numeric" }) : "";
  const noteTags = normalizeSpecialNoteTags(property.specialNoteTags, property.specialNotes);
  const problemTags = problemTagsOf(property);
  const verify = showsVerification(property);
  const hasBuilding = !["土地", "空き地", "駐車場", "倉庫", "資材置き場", "畑・農地"].includes(property.propertyType);
  const rent = isRent(property.category);
  const lease = needsLease(property.category);
  const walk = walkMinutesOf(property);
  const detailMap: Record<string, string> = {
    category: CAT[property.category], occupancy: property.occupancy, handover: property.handover,
    listingRole: ({ owner: "所有者本人", "authorized-agent": "所有者の許可を得た掲載代行", business: "法人・団体" } as Record<string, string>)[property.listingRole] ?? "未設定",
    location: placeOf(property) + "（番地などの詳しい住所は非公開）",
    access: property.access, floorPlan: property.floorPlan,
    landArea: property.landArea ? property.landArea + "㎡" : "", buildingArea: property.buildingArea ? property.buildingArea + "㎡" : "",
    rights: property.rights, structure: property.structure, builtYear: property.builtYear ? (property.builtYear.endsWith("頃") ? property.builtYear : property.builtYear + "頃") : "",
    zoning: property.zoning, taxAmount: property.taxAmount, parking: property.parking, utilities: property.utilities, repairs: property.repairs,
    buildingState: property.buildingState || "", gas: property.gas || "", boundary: property.boundary || "", leftovers: property.leftovers || "", roofLeak: property.roofLeak || "",
    termite: property.termite || "", rebuild: property.rebuild || "", inheritanceRegistration: property.inheritanceRegistration || "", registry: property.registry || "",
    specialNotes: specialNoteLabels(noteTags).map((label) => label + "（要確認）").join("・"),
    selectionPriority: SELECTION_PRIORITY_LABELS[property.selectionPriority] ?? "特に指定なし", preferredUse: property.preferredUse,
    floors: property.floors || "",
  };

  return <div className="wrap page-wrap">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "物件一覧", to: "/listings" }, { label: `${property.municipality}の物件`, to: areaPath(property.prefecture, property.municipality) }, { label: property.title }]} />
    <div className="detail-head">
      <div><KindTag property={property}/><h1>{property.title}</h1><p>{placeOf(property)}{property.status !== "public" && <>　·　<StatusBadge status={property.status}/></>}</p><AvailabilityBadge availability={property.availability}/><PropertyStats views={property.views} likes={property.likes} sample={property.isSample} className="detail-stats"/><Badges badges={ownerBadges}/></div>
    </div>
    {property.isSample && <SampleNote/>}
    <div className="detail-grid">
      <div>
        <Cover property={property} large/>
        {images.length > 1 && <div className="gallery-thumbs">{images.map((src, i) => <button key={src + i} onClick={() => setLightbox(i)}><img src={thumbOf(src)} width={480} height={360} loading="lazy" decoding="async" alt={(isAiSampleImage(src) ? "イメージ画像（AI生成）：" : "") + property.title + " の画像" + (i + 1)} onError={(e) => { e.currentTarget.parentElement!.style.display = "none"; }}/>{isAiSampleImage(src) && <span className="image-kind-badge">イメージ</span>}</button>)}</div>}
        {images.length === 0 && <div className="gallery-placeholder">写真の登録はまだありません（試作サンプルのため、URL掲載のみ対応）。</div>}
        {images.some(isAiSampleImage) ? <p className="ai-image-note"><b>イメージ画像：</b>AIで作った画像で、実在の物件・建物の状態を示すものではありません。写真を押すと拡大します。</p>
          : images.length > 0 && <div className="gallery-hint">写真を押すと拡大します。</div>}
        {lightbox >= 0 && <div className="lightbox" onClick={() => setLightbox(-1)}><img src={images[lightbox]} alt={isAiSampleImage(images[lightbox]) ? "イメージ画像（AI生成）" : "拡大写真"}/>{isAiSampleImage(images[lightbox]) && <span className="lightbox-badge">イメージ画像（AI生成）・実在の物件の写真ではありません</span>}<button className="lightbox-close" aria-label="閉じる"><LuX className="icon" aria-hidden="true"/></button></div>}
        {rent ? <div className="detail-price"><span>{kindOf(property.category)?.priceLabel ?? "家賃"}</span><strong>{listPrice(property)}</strong>{Number(property.managementFee) > 0 && <small>共益費・管理費 {money(Number(property.managementFee))}</small>}</div>
          : <div className="detail-price is-sale-band"><span>掲載者の希望価格・譲渡代金</span><strong>{listPrice(property)}</strong></div>}
        {acceptingInquiries && <a className="mobile-inquiry-link" href="#inquiry" onClick={(event) => { event.preventDefault(); document.getElementById("inquiry")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>掲載者にトークで問い合わせる</a>}
        {rent && <section className="detail-card rent-terms">
          <h2>賃貸の条件</h2>
          <div className="rent-total">
            <div><small>初期費用（敷金・礼金・その他）</small><b>{initialCost(property) === 0 ? "0円" : money(initialCost(property))}</b></div>
            <div><small>入居時の支払いの目安（初期費用＋家賃・共益費1{!property.rentUnit || property.rentUnit === "月" ? "か月" : property.rentUnit}分）</small><b>{money(moveInTotal(property))}</b></div>
          </div>
          <div className="info-grid">
            {property.category !== "space" && <><Info label="敷金" value={Number(property.deposit) > 0 ? money(Number(property.deposit)) : "なし"}/><Info label="礼金" value={Number(property.keyMoney) > 0 ? money(Number(property.keyMoney)) : "なし"}/></>}
            <Info label="その他の初期費用" value={Number(property.otherInitialCost) > 0 ? money(Number(property.otherInitialCost)) + (property.initialCostNote ? `（${property.initialCostNote}）` : "") : property.initialCostNote || "なし"}/>
            <Info label="入居・利用できる時期" value={property.availableFrom || ""}/>
            {lease && <Info label="契約の種類（掲載者の予定）" value={leaseLabel(property.leaseType) || "記載なし"}/>}
            <Info label="契約期間" value={property.contractTerm || ""}/>
            {lease && <><Info label="再契約の考え方" value={property.recontract || ""}/><Info label="修繕の分担" value={property.repairTerms || ""}/><Info label="DIYの範囲・退去時の扱い" value={property.diyNote || ""}/></>}
            <Info label="駅・バス停から" value={walk !== null ? `徒歩${walk}分` : ""}/>
          </div>
          {(property.features || []).length > 0 && <div className="rent-summary">{(property.features || []).map((id) => <span key={id} className="feature-chip">{featureLabel(id)}</span>)}</div>}
          {lease && <LeaseExplain property={property}/>}
        </section>}
        {!rent && (property.features || []).length > 0 && <div className="rent-summary">{(property.features || []).map((id) => <span key={id} className="feature-chip">{featureLabel(id)}</span>)}</div>}
        {property.ownerContribution > 0 && <div className="detail-price detail-contribution"><span>所有者の費用負担目安</span><strong>{money(property.ownerContribution)}</strong></div>}
        <section className="detail-card">
          <h2>物件の基本情報</h2>
          <div className="info-grid">{BASIC_KEYS.filter((key) => !rent || !["handover"].includes(key)).map((key) => <Info key={key} label={BASIC_LABELS[key]} value={detailMap[key] ?? ""}/>)}</div>
        </section>
        {checklist.length > 0 && <section className="detail-card checklist-section" id="checklist" aria-labelledby="checklist-title">
          <h2 id="checklist-title">{rent ? "契約の前に確かめたいこと" : "取引の前に確かめたいこと"}<small>{unconfirmed > 0 ? `未確認 ${unconfirmed}項目` : "すべて記載あり"}</small></h2>
          <ul className="checklist">{checklist.map((item) => { const plain = ["未確認", "わからない", "調査中"].includes(item.text); return <li key={item.key} className={"is-" + item.state}>
            <b>{item.label}</b>
            {item.status ? <VerifyBadge itemKey={item.key} label="" status={item.status} source={item.source}/>
              : item.state === "stated" ? <span>{item.text}</span>
              : <span className="checklist-open">{!plain && <span className="checklist-text">{item.text}</span>}<VerifyBadge itemKey={item.key} label="" status="unconfirmed"/></span>}
          </li>; })}</ul>
          <p className="checklist-note">未確認の項目は、掲載者にトークで確認できます。</p>
          <p className="checklist-note">記載は掲載者の申告です。「確認済み」の表示があるもの以外は、運営者は確かめていません。</p>
        </section>}
        {verify && <VerificationSection property={property} collapsed={checklist.length > 0}/>}
        {hasBuilding && <ConditionSection exclude={verify ? VERIFIED_FIELDS : []} title="物件の状態" id="condition" property={property} section="building" lead="掲載者の回答をそのまま表示しています。「わからない」の項目や載っていない項目は、トークで確認できます。"/>}
        {!hasBuilding && property.leftovers && <ConditionSection title="物件の状態" id="condition" property={property} section="building" only={["leftovers"]}/>}
        {problemTags.length > 0 && <section className="detail-card note-section" aria-labelledby="problem-tags-title">
          <h2 id="problem-tags-title">問題点・特徴タグ</h2>
          <ProblemTagGroups tags={problemTags}/>
          <p className="note-hint">{SPECIAL_NOTE_DISCLAIMER} 回答から自動で付いたタグも含みます。</p>
        </section>}
        {!rent && <ConditionSection exclude={verify ? VERIFIED_FIELDS : []} title="権利・土地情報" id="land" property={property} section="land" extra={[["用途地域", property.zoning || ""], ["権利に関する情報", property.rights || ""]]}/>}
        {!rent && <section className="detail-card">
          <h2>引き渡し条件</h2>
          <div className="info-grid">
            <Info label="引渡し" value={property.handover}/><Info label="現況" value={property.occupancy}/>
            <Info label="条件で重視すること" value={detailMap.selectionPriority}/><Info label="希望する活用方法" value={property.preferredUse}/>
          </div>
        </section>}
        {!rent && (property.ownerContribution > 0 || property.removalCostNote || property.otherCostNote) && <section className="detail-card cost-info">
          <h2>価格のほかの費用</h2>
          <div className="info-grid">
            {property.ownerContribution > 0 && <Info label="所有者の費用負担（引き取り費用など）" value={money(property.ownerContribution)}/>}
            <Info label="残置物の撤去費用" value={property.removalCostNote || ""}/>
            <Info label="その他の条件付き費用" value={property.otherCostNote || ""}/>
          </div>
        </section>}
        <section className="detail-card">
          <h2>物件について</h2>
          {property.description && <p className="detail-description">{property.description}</p>}
          <p className="detail-description">{property.condition || "状態の詳細は掲載者へトークでお問い合わせください。"}</p>
          {property.notes && <p className="detail-description">{property.notes}</p>}
          {property.disclosure && <div className="extra-info"><Info label="告知事項" value={property.disclosure}/></div>}
        </section>
        <section className="detail-card">
          <h2>所在地と資料</h2>
          <div className="approx-location">
            <div className="map-drawing"><div className="map-road road-a"></div><div className="map-road road-b"></div><div className="map-park">緑地</div><span className="map-pin"><LuMapPin className="icon" aria-hidden="true"/></span><small>地図イメージ</small></div>
            <div><b>所在地の表示について</b><p>詳細住所は安全・プライバシーのため掲載していません。地図は試作のイメージで正確な位置を示すものではありません。</p><a className="button button-outline button-small" href={mapLink(property.prefecture, property.municipality)} target="_blank" rel="noreferrer">地図アプリで開く（{property.municipality || property.prefecture}）<LuExternalLink className="icon" aria-hidden="true"/></a></div>
          </div>
        </section>
        <section className="detail-card detail-notes" aria-labelledby="notes-title">
          <h2 id="notes-title">ご注意</h2>
          <ul>
            <li>掲載内容（金額・状態・確認状況など）はすべて掲載者の申告です。</li>
            {lease && <li>契約の種類・期間・再契約・DIYの扱いは、契約書などの書面で必ず確かめてください。どちらの契約に当たるかを、運営者は判断しません。</li>}
            <li>{rent ? "家賃・初期費用のほかに、保証会社の費用・火災保険・更新料などがかかることがあります。" : "価格・譲渡代金のほかに、登記・税金・仲介手数料・残置物の撤去・修繕などの費用がかかることがあります。"}</li>
            {property.ownerContribution > 0 && <li>所有者の費用負担の可否・金額・条件は、掲載者に直接確認してください。運営者は金銭を預かりません。</li>}
            <li>地図はイメージで、正確な位置を示すものではありません。詳しい住所は公開していません。</li>
            <li>{LEGAL}</li>
          </ul>
        </section>
        <div className="report-row" id="report"><span>掲載情報に不備を見つけましたか？</span><span className="report-row-links"><button className="text-link" onClick={share}>共有する</button><button className="text-link" onClick={print}>印刷する</button><button className="text-link" onClick={() => setReportOpen(!reportOpen)}>掲載内容を報告</button></span></div>
        {reportOpen && (reportSent ? <div className="success-box">{reportMessage ? `このブラウザーに保存しました。${reportMessage}` : "掲載報告を受け付け、運営画面に保存しました。"}</div> : <form className="detail-card report-form" onSubmit={submitReport}><h3>掲載内容の報告</h3><Field label="報告理由"><select value={report.reason} onChange={(e) => setReport({ ...report, reason: e.target.value })}><option>情報が古い</option><option>内容に誤りがある</option><option>不適切な掲載</option><option>写真・文章の無断転載（権利侵害）</option><option>その他</option></select></Field><Field label="補足"><textarea value={report.message} onChange={(e) => setReport({ ...report, message: e.target.value })} rows={3}/></Field><button className="button button-outline">報告する</button></form>)}
        {owner && <section className="detail-card owner-section" aria-labelledby="owner-section-title">
          <h2 id="owner-section-title">掲載者について</h2>
          <a className="owner-card" href={`/users/${owner.id}`} onClick={openOwner}>
            <span className={"profile-avatar is-small" + (owner.business ? " is-business" : "")} aria-hidden="true">{[...owner.name][0] || "?"}</span>
            <span className="owner-card-body"><small>{owner.business ? "掲載者（事業者）" : "掲載者"}</small><b>{owner.name}</b><Badges badges={ownerBadges}/></span>
            <span className="owner-card-go">プロフィールを見る ›</span>
          </a>
          {property.ownershipVerified && <p className="ownership-ok"><LuBadgeCheck className="icon" aria-hidden="true"/> 所有者・{rent ? "貸す権限" : "売却権限"}の資料を運営者が確認済み</p>}
          <p className="muted small ownership-note">「本人確認済み」は掲載者本人であることの確認です。物件の所有者であることや、{rent ? "貸す" : "売る"}権限があることの確認ではありません。{property.ownershipVerified ? "" : rent ? "名義や貸す権限は、契約の前に登記事項証明書などで確認してください。" : "所有権・売却権限は、取引の前に登記事項証明書などで必ず確認してください。"}</p>
          {ownerOthers.length > 0 && <>
            <div className="owner-others-head"><h3>この掲載者のほかの物件</h3><button className="text-link" onClick={() => go(`/users/${owner.id}`)}>すべて見る（{ownerListings.length}件）</button></div>
            <ul className="board-list is-compact detail-more-list">{ownerOthers.slice(0, 4).map((p) => <PropertyRow key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={() => toggleFavorite(p.id)}/>)}</ul>
          </>}
        </section>}
        {similar.length > 0 && <section className="detail-card similar-section"><h2>類似物件</h2><p className="muted">{rent ? "ほかの貸家と、同じ市町村の物件です。" : "同じ掲載区分または同じ市町村の物件です。"}</p><ul className="board-list is-compact detail-more-list">{similar.map((p) => <PropertyRow key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={() => toggleFavorite(p.id)}/>)}</ul></section>}
      </div>
      <aside className="inquiry-card" id="inquiry">
        <div className="inquiry-sticky">
          <section className="keyfacts" aria-label="この物件の要点">
            <p className="keyfacts-price"><small>{rent ? kindOf(property.category)?.priceLabel ?? "家賃" : "価格・譲渡代金"}</small><strong>{listPrice(property)}</strong></p>
            <dl>
              {rent ? <>{lease && <><dt>契約の種類</dt><dd>{leaseSummary(property) || "問い合わせで確認"}</dd></>}<dt>初期費用</dt><dd>{initialCost(property) === 0 ? "0円" : money(initialCost(property))}</dd><dt>入居できる時期</dt><dd>{property.availableFrom || "問い合わせで確認"}</dd></>
                : <>{property.ownerContribution > 0 && <><dt>所有者の費用負担</dt><dd>{money(property.ownerContribution)}</dd></>}<dt>引渡し時期</dt><dd>{property.handover || "問い合わせで確認"}</dd></>}
              {/* TODO: 内見の可否を入力する項目がまだない（データ項目の追加は要相談）。今は「記載なし」と出す */}
              <dt>内見</dt><dd>問い合わせで確認</dd>
              <dt>受付状況</dt><dd><span className={"accept-state is-" + acceptState.tone}>{acceptState.label}</span></dd>
              <dt>掲載者</dt><dd>{posterKind}</dd>
              {posted && <><dt>掲載日</dt><dd>{posted}</dd></>}
              {/* TODO: 最終更新日はサーバーが更新日時を記録していないため出せない（記録の追加は要相談） */}
            </dl>
            {checklist.length > 0 && <a className={"keyfacts-unconfirmed" + (unconfirmed ? " has-open" : "")} href="#checklist" onClick={(event) => { event.preventDefault(); document.getElementById("checklist")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>{unconfirmed ? <LuCircleAlert className="icon" aria-hidden="true"/> : <LuCircleCheck className="icon" aria-hidden="true"/>}{unconfirmed ? `未確認の項目が ${unconfirmed}件あります` : "確かめたい項目はすべて記載あり"}</a>}
            <button className={"button button-full " + (favorite ? "button-saved" : "button-outline")} onClick={() => toggleFavorite(property.id)} aria-pressed={favorite}><LuHeart className="icon" aria-hidden="true" fill={favorite ? "currentColor" : "none"}/>{favorite ? "「気になる」に追加済み" : "「気になる」に追加"}</button>
            <p className="keyfacts-hint">「気になる」は自分用のメモです。掲載者に問い合わせは送られません。</p>
          </section>
          <TalkStart property={property} accepting={acceptingInquiries} auth={auth} savedTalks={savedTalks} setSavedTalks={setSavedTalks} go={go} toast={toast}/>
          <button type="button" className="keyfacts-report" onClick={() => { setReportOpen(true); window.setTimeout(() => document.getElementById("report")?.scrollIntoView({ behavior: "smooth", block: "center" }), 0); }}><LuFlag className="icon" aria-hidden="true"/>この掲載を報告する</button>
        </div>
      </aside>
    </div>
    {/* スマホ：価格と「気になる」「問い合わせる」をいつでも押せるように画面の下に置く */}
    <div className="detail-mobile-bar" role="region" aria-label="この物件の操作">
      <span className="detail-mobile-price"><small>{rent ? "家賃" : "価格"}</small><b>{listPrice(property)}</b></span>
      <button type="button" className={"icon-button detail-mobile-fav" + (favorite ? " is-on" : "")} aria-pressed={favorite} aria-label={favorite ? "「気になる」から外す" : "「気になる」に追加"} title={favorite ? "「気になる」から外す" : "「気になる」に追加"} onClick={() => toggleFavorite(property.id)}><LuHeart className="icon" aria-hidden="true" fill={favorite ? "currentColor" : "none"}/></button>
      <button type="button" className="button button-dark detail-mobile-ask" disabled={!acceptingInquiries} onClick={() => document.getElementById("inquiry")?.scrollIntoView({ behavior: "smooth", block: "start" })}><LuMessageCircle className="icon" aria-hidden="true"/>{acceptingInquiries ? "問い合わせる" : "受付を停止中"}</button>
    </div>
  </div>;
}

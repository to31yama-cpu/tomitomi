import { useState } from "react";
import { isAllowedImageReference } from "../domain/images";
import { CAT, CATEGORY_HINTS, SALE_ONLY, PREFECTURES, SELECTION_PRIORITY_LABELS, ZERO_PRICE_CATEGORIES } from "../domain/constants";
import { missingForPublic, normalizeDraft, publicAreaProblem, rentMoneyOf } from "../domain/listingDraft";
import { CompletenessEditor } from "./Completeness";
import { featuresFor, isRent, KINDS, RENT_CATEGORIES } from "../domain/rent";
import { RENT_HOME_TYPES, RENT_ONLY_MODE, shownFeatures } from "../domain/scope";
import { leaseProblem, needsLease } from "../domain/lease";
import { LeaseFields } from "./Lease";
import { formatYen, parsePriceText, suggestDealCategory } from "../domain/price";
import type { Availability, Category, Property } from "../domain/types";
import { Field } from "./ui";
import { BUILDING_STATES } from "../domain/filters";
import { ConditionFieldsGroup, VERIFIED_FIELDS } from "../pages/submit/shared";
import { VerificationFields } from "./Verification";
import type { ConditionKey } from "../domain/conditionFields";
import { ImageUploadField , MAX_PHOTOS } from "./ImageUploadField";
import { SpecialNoteTagPicker } from "./SpecialNoteTags";
import { normalizeSpecialNoteTags } from "../domain/specialNotes";

const moneyText = (value?: number) => value && value > 0 ? formatYen(value) : "なし";

/** 掲載者が自分の物件情報を編集するフォーム（/manage 内）。 */
export function ListingFieldsEdit({ initial, onSave, onUploadImage, saving }: { initial: Property; onSave: (value: Partial<Property>) => void; onUploadImage: (file: File) => Promise<string>; saving: boolean }) {
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    title: initial.title, prefecture: initial.prefecture, municipality: initial.municipality,
    category: (initial.category === "bargain" ? "paid-transfer" : initial.category) as Category, priceText: formatYen(initial.price), ownerContributionText: initial.ownerContribution > 0 ? formatYen(initial.ownerContribution) : "", propertyType: initial.propertyType,
    floorPlan: initial.floorPlan, structure: initial.structure, builtYear: initial.builtYear,
    buildingArea: initial.buildingArea, landArea: initial.landArea, occupancy: initial.occupancy,
    condition: initial.condition, handover: initial.handover, availability: initial.availability || "open" as Availability,
    zoning: initial.zoning, taxAmount: initial.taxAmount, parking: initial.parking, utilities: initial.utilities,
    access: initial.access, repairs: initial.repairs, notes: initial.notes, rights: initial.rights,
    disclosure: initial.disclosure, selectionPriority: initial.selectionPriority || "any", preferredUse: initial.preferredUse || "",
    specialNoteTags: normalizeSpecialNoteTags(initial.specialNoteTags, initial.specialNotes),
    images: Array.isArray(initial.images) ? initial.images : [],
    contactName: initial.contactName, contactEmail: initial.contactEmail, contactPhone: initial.contactPhone,
    description: initial.description || "", buildingState: initial.buildingState || "", gas: initial.gas || "", boundary: initial.boundary || "", leftovers: initial.leftovers || "", registry: initial.registry || "",
    rentUnit: initial.rentUnit || "月", managementFeeText: moneyText(initial.managementFee), depositText: moneyText(initial.deposit), keyMoneyText: moneyText(initial.keyMoney), otherInitialCostText: moneyText(initial.otherInitialCost),
    initialCostNote: initial.initialCostNote || "", availableFrom: initial.availableFrom || "", contractTerm: initial.contractTerm || "", leaseType: initial.leaseType || "", recontract: initial.recontract || "", repairTerms: initial.repairTerms || "", diyNote: initial.diyNote || "", walkMinutesText: initial.walkMinutes ? String(initial.walkMinutes) : "", features: initial.features || [],
    roofLeak: initial.roofLeak || "", termite: initial.termite || "", rebuild: initial.rebuild || "", inheritanceRegistration: initial.inheritanceRegistration || "", detailAddress: initial.detailAddress || "",
    floors: initial.floors || "", floorTilt: initial.floorTilt || "", exteriorWall: initial.exteriorWall || "", roofCondition: initial.roofCondition || "", plumbing: initial.plumbing || "", repairNeed: initial.repairNeed || "", roadAccess: initial.roadAccess || "",
    removalCostNote: initial.removalCostNote || "", otherCostNote: initial.otherCostNote || "",
    verifications: { ...(initial.verifications || {}) },
    publicArea: initial.publicArea || "", detailTown: initial.detailTown || "", detailChome: initial.detailChome || "", detailBanchi: initial.detailBanchi || "", detailBuilding: initial.detailBuilding || "",
    roadWidth: initial.roadWidth || "", roadDirection: initial.roadDirection || "", setback: initial.setback || "", legalRestrictions: initial.legalRestrictions || "", repairHistory: initial.repairHistory || "", electricity: initial.electricity || "",
  });
  const building = !["土地", "空き地", "駐車場", "倉庫", "資材置き場", "畑・農地"].includes(form.propertyType);
  const setCondition = (key: ConditionKey, value: string) => setForm((old) => ({ ...old, [key]: value }));
  const rent = isRent(form.category);
  const contributionEnabled = !rent && parsePriceText(form.priceText) === 0;
  const suggestion = suggestDealCategory(parsePriceText(form.priceText), contributionEnabled && form.ownerContributionText.trim() ? parsePriceText(form.ownerContributionText) : 0);
  const asDraft = normalizeDraft({ ...form, listingGroup: rent ? form.category : "sale" } as Parameters<typeof normalizeDraft>[0]);
  const save = () => {
    if (!form.title.trim() || !form.municipality.trim()) { setError("タイトルと市町村を入力してください。"); return; }
    if (publicAreaProblem(form.publicArea)) { setError(publicAreaProblem(form.publicArea)); return; }
    const price = parsePriceText(form.priceText);
    if (price === null) { setError(rent ? "家賃・賃料を「3万円」のように入力してください。" : "希望価格を「100万円」「0円」のように入力してください。"); return; }
    const lease = leaseProblem(form.category, form.leaseType, form.contractTerm);
    if (lease) { setError(lease); return; }
    const money: Record<string, number> = {};
    if (rent) {
      for (const [key, label] of [["managementFee", "共益費"], ["deposit", "敷金"], ["keyMoney", "礼金"], ["otherInitialCost", "その他の初期費用"]] as const) {
        const value = rentMoneyOf(form[`${key}Text`], price);
        if (value === null) { setError(`${label}は「なし」「1か月」「3万円」のように入力してください。`); return; }
        money[key] = value;
      }
    }
    const walk = form.walkMinutesText.trim() ? Number(form.walkMinutesText.normalize("NFKC")) : 0;
    if (!Number.isInteger(walk) || walk < 0 || walk > 300) { setError("駅からの徒歩分数は数字で入力してください。"); return; }
    const ownerContribution = price === 0 && form.ownerContributionText.trim() ? parsePriceText(form.ownerContributionText) : 0;
    if (ownerContribution === null) { setError("引取り費用などは「50万円」のように入力してください。"); return; }
    if (!form.contactPhone.trim() && !form.contactEmail.trim()) { setError("連絡先として電話番号かメールアドレスを入力してください。"); return; }
    if (form.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail)) { setError("メールアドレスの形式を確認してください。"); return; }
    const images = form.images.map((x) => x.trim()).filter(Boolean);
    if (images.length > MAX_PHOTOS) { setError(`写真は${MAX_PHOTOS}枚までです。`); return; }
    if (images.some((src) => !isAllowedImageReference(src))) { setError("写真URLはhttps://から始まるURLか、アップロード済みの画像を指定してください。"); return; }
    setError("");
    const { priceText, ownerContributionText, managementFeeText, depositText, keyMoneyText, otherInitialCostText, walkMinutesText, ...rest } = form;
    const allowed = featuresFor(rent ? form.category : "free").map((feature) => feature.id);
    onSave({ ...rest, ...money, walkMinutes: walk, features: form.features.filter((id) => allowed.includes(id)), price: ZERO_PRICE_CATEGORIES.includes(form.category) ? 0 : price, ownerContribution: rent ? 0 : ownerContribution, images });
  };
  return <div className="form-card">
    <div className="form-section-head"><h2>掲載内容の編集</h2><p>変更はサーバーに保存され、運営者の確認後に再公開されます。</p></div>
    {error && <div className="error-box" role="alert">{error}</div>}
    {missingForPublic(asDraft).length > 0 && <div className="missing-box"><b>本公開までに入れてほしい項目</b><p>{missingForPublic(asDraft).join("、")}</p></div>}
    <CompletenessEditor property={{ ...form, imageLabels: initial.imageLabels || {}, price: parsePriceText(form.priceText) ?? undefined } as unknown as Record<string, unknown>} onJump={(field) => { const el = document.getElementById(field) || document.getElementById("f-" + field); el?.scrollIntoView({ behavior: "smooth", block: "center" }); }}/>
    <div className="form-grid">
      <Field label="タイトル" required><input id="f-title" maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}/></Field>
      <Field label="都道府県"><select value={form.prefecture} onChange={(e) => setForm({ ...form, prefecture: e.target.value })}>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field>
      <Field label="市町村" required><input value={form.municipality} onChange={(e) => setForm({ ...form, municipality: e.target.value })}/></Field>
      {rent ? <>
        {!(RENT_ONLY_MODE && form.category === "rent") && <Field label="載せるもの"><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Category })}>{RENT_CATEGORIES.map((value) => <option key={value} value={value}>{CAT[value]}</option>)}</select></Field>}
        {needsLease(form.category) && <LeaseFields values={form} onChange={(patch) => setForm((old) => ({ ...old, ...patch }))}/>}
        <Field label={`${KINDS.find((k) => k.id === form.category)?.priceLabel ?? "家賃"}（1${form.rentUnit === "月" ? "か月" : form.rentUnit}あたり）`} required><input value={form.priceText} onChange={(e) => setForm({ ...form, priceText: e.target.value })}/></Field>
        {form.category === "short-term" && <Field label="賃料の単位"><select value={form.rentUnit} onChange={(e) => setForm({ ...form, rentUnit: e.target.value })}><option>月</option><option>週</option><option>日</option></select></Field>}
        <Field label="共益費・管理費"><input value={form.managementFeeText} placeholder="なし / 3千円" onChange={(e) => setForm({ ...form, managementFeeText: e.target.value })}/></Field>
        <Field label="敷金"><input value={form.depositText} placeholder="なし / 1か月 / 3万円" onChange={(e) => setForm({ ...form, depositText: e.target.value })}/></Field>
        <Field label="礼金"><input value={form.keyMoneyText} placeholder="なし / 1か月" onChange={(e) => setForm({ ...form, keyMoneyText: e.target.value })}/></Field>
        <Field label="その他の初期費用"><input value={form.otherInitialCostText} placeholder="なし / 2万円" onChange={(e) => setForm({ ...form, otherInitialCostText: e.target.value })}/></Field>
        <Field label="その他の初期費用の内訳"><input maxLength={300} value={form.initialCostNote} onChange={(e) => setForm({ ...form, initialCostNote: e.target.value })}/></Field>
        <Field label="入居・利用できる時期"><input maxLength={60} value={form.availableFrom} onChange={(e) => setForm({ ...form, availableFrom: e.target.value })}/></Field>
        {!needsLease(form.category) && <Field label="契約期間"><input maxLength={100} value={form.contractTerm} onChange={(e) => setForm({ ...form, contractTerm: e.target.value })}/></Field>}
      </> : <>
      <Field label="希望価格（売買価格）" required hint="例：0円、100万円、1,500万円"><input value={form.priceText} onChange={(e) => setForm({ ...form, priceText: e.target.value, ...(parsePriceText(e.target.value) === 0 ? {} : { ownerContributionText: "" }) })}/></Field>
      <Field label="引取り費用・撤去費用など（所有者が負担・任意）" hint={contributionEnabled ? undefined : "売却価格が0円のときだけ入力できます。"}><input value={contributionEnabled ? form.ownerContributionText : ""} disabled={!contributionEnabled} placeholder={contributionEnabled ? "例：50万円" : "売却価格が0円のときに入力"} onChange={(e) => setForm({ ...form, ownerContributionText: e.target.value })}/></Field>
      <Field label="掲載する区分" hint={suggestion ? `判定（補助）：${suggestion.kind}` : "希望価格を入力すると判定します。"}>
        <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Category })}>{SALE_ONLY.map((value) => <option key={value} value={value}>{CAT[value]}（{CATEGORY_HINTS[value]}）{suggestion?.category === value ? "　← 判定" : ""}</option>)}</select>
      </Field>
      </>}
      <Field label="駅・バス停から徒歩（分）"><input inputMode="numeric" value={form.walkMinutesText} onChange={(e) => setForm({ ...form, walkMinutesText: e.target.value })}/></Field>
      {shownFeatures(rent ? form.category : "free").length > 0 && <fieldset className="feature-picker span-two"><legend>こだわり条件</legend><div className="choice-chips">{shownFeatures(rent ? form.category : "free").map((feature) => <button type="button" key={feature.id} aria-pressed={form.features.includes(feature.id)} className={form.features.includes(feature.id) ? "is-selected" : ""} onClick={() => setForm({ ...form, features: form.features.includes(feature.id) ? form.features.filter((x) => x !== feature.id) : [...form.features, feature.id] })}>{feature.label}</button>)}</div></fieldset>}
      <Field label="物件種別"><select value={form.propertyType} onChange={(e) => setForm({ ...form, propertyType: e.target.value })}>{[...new Set([...(rent ? RENT_ONLY_MODE ? RENT_HOME_TYPES : KINDS.find((k) => k.id === form.category)?.types ?? [] : ["戸建て", "古民家", "土地", "空き地", "マンション", "店舗", "倉庫", "その他"]), form.propertyType])].filter(Boolean).map((type) => <option key={type}>{type}</option>)}</select></Field>
      <Field label="間取り"><input id="f-floorPlan" value={form.floorPlan} onChange={(e) => setForm({ ...form, floorPlan: e.target.value })}/></Field>
      <Field label="構造"><input id="f-structure" value={form.structure} onChange={(e) => setForm({ ...form, structure: e.target.value })}/></Field>
      <Field label="築年"><input id="f-builtYear" value={form.builtYear} onChange={(e) => setForm({ ...form, builtYear: e.target.value })}/></Field>
      <Field label="建物面積（㎡）"><input id="f-buildingArea" type="number" min="0" value={form.buildingArea} onChange={(e) => setForm({ ...form, buildingArea: e.target.value })}/></Field>
      <Field label="土地面積（㎡）"><input id="f-landArea" type="number" min="0" value={form.landArea} onChange={(e) => setForm({ ...form, landArea: e.target.value })}/></Field>
      <Field label="現況"><select value={form.occupancy} onChange={(e) => setForm({ ...form, occupancy: e.target.value })}><option>空き家</option><option>居住中</option><option>賃貸中</option><option>その他</option><option>わからない</option></select></Field>
      <Field label="問い合わせ受付状況"><select value={form.availability} onChange={(e) => setForm({ ...form, availability: e.target.value as Availability })}><option value="open">受付中</option><option value="paused">一時停止</option><option value="closed">受付終了</option></select></Field>
      {!rent && <Field label="引渡し"><select value={form.handover} onChange={(e) => setForm({ ...form, handover: e.target.value })}><option>相談</option><option>即時</option><option>相続整理後</option><option>解体後</option><option>わからない</option></select></Field>}
      <Field label="条件で重視すること"><select value={form.selectionPriority} onChange={(e) => setForm({ ...form, selectionPriority: e.target.value as keyof typeof SELECTION_PRIORITY_LABELS })}>{Object.entries(SELECTION_PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
      <Field label="希望する活用方法"><input maxLength={1000} value={form.preferredUse} onChange={(e) => setForm({ ...form, preferredUse: e.target.value })}/></Field>
      {!rent && <Field label="用途地域"><input id="f-zoning" value={form.zoning} onChange={(e) => setForm({ ...form, zoning: e.target.value })}/></Field>}
      <Field label="駐車場"><input id="f-parking" value={form.parking} onChange={(e) => setForm({ ...form, parking: e.target.value })}/></Field>
      <Field label="交通・アクセス"><input id="f-access" value={form.access} onChange={(e) => setForm({ ...form, access: e.target.value })}/></Field>
      <Field label="修繕の目安"><input value={form.repairs} onChange={(e) => setForm({ ...form, repairs: e.target.value })}/></Field>
      <Field label="権利に関する情報"><input value={form.rights} onChange={(e) => setForm({ ...form, rights: e.target.value })}/></Field>
      <Field label="掲載者名"><input value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })}/></Field>
      <Field label="掲載者メール"><input type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}/></Field>
      <Field label="掲載者電話"><input type="tel" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}/></Field>
      <div className="span-two"><Field label="物件説明"><textarea id="f-description" rows={4} maxLength={4000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}/></Field></div>
      <Field label="公開する地域（町名・エリア名まで）" hint={publicAreaProblem(form.publicArea) || "例：森の里（番地は書かない）"}><input id="f-publicArea" maxLength={40} value={form.publicArea} onChange={(e) => setForm({ ...form, publicArea: e.target.value })}/></Field>
      <details className="condition-group span-two detail-address" open><summary>詳しい住所（非公開）</summary><div className="form-grid">
        <Field label="町名"><input maxLength={60} value={form.detailTown} onChange={(e) => setForm({ ...form, detailTown: e.target.value })} autoComplete="off"/></Field>
        <Field label="丁目"><input maxLength={20} value={form.detailChome} onChange={(e) => setForm({ ...form, detailChome: e.target.value })} autoComplete="off"/></Field>
        <Field label="番地"><input maxLength={40} value={form.detailBanchi} onChange={(e) => setForm({ ...form, detailBanchi: e.target.value })} autoComplete="off"/></Field>
        <Field label="建物名・部屋番号"><input maxLength={80} value={form.detailBuilding} onChange={(e) => setForm({ ...form, detailBuilding: e.target.value })} autoComplete="off"/></Field>
        {form.detailAddress && <Field label="以前の入力" hint="一般には公開されません。"><input maxLength={200} value={form.detailAddress} onChange={(e) => setForm({ ...form, detailAddress: e.target.value })} autoComplete="off"/></Field>}
      </div></details>
      <ConditionFieldsGroup section="basic" values={form} onChange={setCondition} hasBuilding={building}/>
      <ConditionFieldsGroup exclude={rent ? [] : VERIFIED_FIELDS} section="building" title="建物の状態" values={form} onChange={setCondition} hasBuilding={building}/>
      {!rent && <VerificationFields values={form.verifications} onChange={(verifications) => setForm((old) => ({ ...old, verifications }))} propertyType={form.propertyType}/>}
      {!rent && <ConditionFieldsGroup exclude={VERIFIED_FIELDS} section="land" title="権利・土地" values={form} onChange={setCondition} hasBuilding={building}/>}
      {!rent && <><Field label="残置物の撤去費用"><input maxLength={300} value={form.removalCostNote} onChange={(e) => setForm({ ...form, removalCostNote: e.target.value })}/></Field><Field label="その他の条件付き費用"><input maxLength={500} value={form.otherCostNote} onChange={(e) => setForm({ ...form, otherCostNote: e.target.value })}/></Field></>}
      <div className="span-two"><Field label="建物・土地の状態"><textarea rows={3} value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })}/></Field></div>
      <div className="span-two"><SpecialNoteTagPicker value={form.specialNoteTags} onChange={(specialNoteTags) => setForm({ ...form, specialNoteTags })}/></div>
      <div className="span-two"><Field label="その他の条件"><textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}/></Field></div>
      <div className="span-two"><Field label="告知事項"><textarea rows={2} value={form.disclosure} onChange={(e) => setForm({ ...form, disclosure: e.target.value })}/></Field></div>
      <div className="span-two"><Field label="写真URL（任意、1行に1つ）"><textarea rows={3} value={form.images.filter((src) => src.startsWith("https://")).join("\n")} onChange={(e) => setForm({ ...form, images: [...form.images.filter((src) => src.startsWith("/api/uploads/")), ...e.target.value.split("\n")] })} placeholder="https://example.com/photo.jpg"/></Field><ImageUploadField images={form.images} onChange={(images) => setForm({ ...form, images })} onUpload={onUploadImage} disabled={saving}/></div>
    </div>
    <button className="button button-dark" disabled={saving} onClick={save}>{saving ? "保存しています…" : "変更を保存する"}</button>
    <p className="tiny muted">変更後は運営者の確認待ちになり、確認後に公開へ戻せます。</p>
  </div>;
}


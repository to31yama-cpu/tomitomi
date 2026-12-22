import { useState } from "react";
import { ImageUploadField } from "../../components/ImageUploadField";
import { SpecialNoteTagPicker } from "../../components/SpecialNoteTags";
import { Field } from "../../components/ui";
import { SELECTION_PRIORITY_LABELS } from "../../domain/constants";
import { isAllowedImageReference } from "../../domain/images";
import { isEmail, isRentDraft, titleOf, validateDraftForSubmit, toSubmission } from "../../domain/listingDraft";
import { FeaturePicker, GroupPicker, RentFields, WalkField } from "./RentFields";
import { parsePriceText } from "../../domain/price";
import { normalizeSpecialNoteTags } from "../../domain/specialNotes";
import { ContactFields } from "./ContactFields";
import { LocationFields } from "./LocationFields";
import { PriceFields } from "./PriceFields";
import { BUILDING_STATES } from "../../domain/filters";
import { VerificationFields } from "../../components/Verification";
import { CompletenessEditor } from "../../components/Completeness";
import { ChoiceInput, ConditionFieldsGroup, VERIFIED_FIELDS, DETAIL_CHOICES, ErrorBox, HANDOVER_OPTIONS, OCCUPANCY_OPTIONS, Section, typesFor, type DraftProps } from "./shared";
import { GROUP_CHOICES } from "./shared";

const STEP_LABELS = ["基本情報", "物件情報", "条件・写真"];

/** A：通常入力。一般的な不動産サイトと同じ、項目を並べたフォーム（3段階）。 */
/** 入力欄がどの画面にあるか（0：基本情報、1：物件情報、2：条件・写真）。 */
const STEP_OF: Record<string, number> = { propertyType: 0, municipality: 0, price: 0, title: 1, floorPlan: 1, structure: 1, "cond-floors": 1, builtYear: 1, buildingArea: 1, landArea: 1, description: 1, walkMinutesText: 0, leaseType: 0, contractTerm: 0, repairTerms: 0, availableFrom: 0, initialCostNote: 0 };

export function StandardForm({ draft, update, onUploadImage, onNext, onSaveDraft }: DraftProps & { onUploadImage: (file: File) => Promise<string>; onNext: () => void; onSaveDraft: () => void }) {
  /** 充実度の「足りない情報」から、その入力欄のある画面へ移って表示する。 */
  const jump = (field: string) => {
    const target = STEP_OF[field] ?? 2;
    setError(""); setStep(target);
    window.setTimeout(() => {
      const el = document.getElementById(field) || document.getElementById("f-" + field);
      if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); (el.querySelector?.("input, select, textarea, button") as HTMLElement | null ?? el).focus?.({ preventScroll: true }); }
      else window.scrollTo({ top: 0, behavior: "smooth" });
    }, 60);
  };
  const building = !["土地", "空き地", "駐車場", "倉庫", "資材置き場", "畑・農地"].includes(draft.propertyType);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");

  const validate = (): string => {
    if (step === 0) {
      if (!draft.listingGroup) return "何を載せるか（貸す・売る・譲るなど）を選んでください。";
      const common = validateDraftForSubmit(draft);
      if (common && !common.startsWith("取引条件")) return common;
      if (!draft.municipality.trim()) return "市区町村を入力してください。";
      if (parsePriceText(draft.priceText) === null) return isRentDraft(draft) ? "家賃・賃料を「3万円」のように入力してください。" : "希望価格を「100万円」「0円」のように入力してください。";
      if (parsePriceText(draft.priceText) === 0 && draft.ownerContributionText.trim() && parsePriceText(draft.ownerContributionText) === null) return "引取り費用などは「50万円」のように入力してください。";
      if (draft.contactEmail.trim() && !isEmail(draft.contactEmail.trim())) return "メールアドレスの形式を確認してください。";
    }
    if (step === 2) {
      const images = draft.images.map((x) => x.trim()).filter(Boolean);
      if (images.length > 20) return "写真は20枚まで登録できます。";
      if (images.some((src) => !isAllowedImageReference(src))) return "写真URLはhttps://から始まるURLか、アップロード済みの画像を指定してください。";
    }
    return "";
  };
  const next = () => {
    const err = validate();
    if (err) { setError(err); return; }
    setError("");
    if (step < 2) { setStep(step + 1); window.scrollTo({ top: 0, behavior: "smooth" }); } else onNext();
  };

  return <div className="wizard">
    <div className="wizard-steps">{STEP_LABELS.map((label, i) => <div key={label} className={"wizard-step" + (i === step ? " is-current" : i < step ? " is-done" : "")}><span>{i + 1}</span>{label}</div>)}</div>
    <ErrorBox message={error}/>
    <CompletenessEditor property={toSubmission(draft)} onJump={jump}/>
    <div className="form-card">
      {step === 0 && <Section title="基本情報" subtitle={isRentDraft(draft) ? "必須は「物件種別・所在地・契約の種類・家賃」です（定期借家のときは契約期間も）。敷金・礼金なども入れると、初期費用で探す人に見つかりやすくなります。" : "必須は「所在地・物件種別・希望価格」だけです。連絡はサイト内のトークで行います。"}>
        <div className="form-grid">
          {GROUP_CHOICES.length > 1 && <div className="span-two"><div className="field-label">何を載せますか？<b>必須</b></div><GroupPicker draft={draft} update={update}/></div>}
          {draft.posterType !== "company" && <Field label="掲載者の立場" required hint="掲載代行の場合は、所有者に掲載と問い合わせ取次ぎの許可を得てください。"><select value={draft.listingRole} onChange={(e) => update({ listingRole: e.target.value })}><option value="owner">所有者本人・相続人</option><option value="authorized-agent">所有者の許可を得た掲載代行</option></select></Field>}
          <Field label="物件種別" required><select value={draft.propertyType} onChange={(e) => update({ propertyType: e.target.value })}>{!typesFor(draft).includes(draft.propertyType) && <option value={draft.propertyType} disabled>{draft.propertyType}（この掲示板では扱っていません）</option>}{typesFor(draft).map((t) => <option key={t}>{t}</option>)}</select></Field>
          <LocationFields draft={draft} update={update}/>
          {isRentDraft(draft) ? <RentFields draft={draft} update={update}/> : <PriceFields draft={draft} update={update}/>}
          <ContactFields draft={draft} update={update}/>
        </div>
      </Section>}
      {step === 1 && <Section title="物件情報" subtitle="分かる範囲で入力してください。あとから追加・修正できます。">
        <div className="form-grid">
          <Field label="タイトル" hint={`未入力なら「${titleOf({ ...draft, title: "" })}」になります。`}><input id="f-title" maxLength={120} value={draft.title} onChange={(e) => update({ title: e.target.value })} placeholder="例：庭付き平屋、駅まで徒歩圏"/></Field>
          {draft.detailAddress && <Field label="詳しい住所（以前の入力・非公開）" hint="一般には公開されません。運営者の確認用で、必要に応じてトークで相手に伝えます。"><input maxLength={200} value={draft.detailAddress} onChange={(e) => update({ detailAddress: e.target.value })} placeholder="例：大字○○ 123-4" autoComplete="off"/></Field>}
          <Field label="間取り"><input id="f-floorPlan" value={draft.floorPlan} onChange={(e) => update({ floorPlan: e.target.value })} placeholder="例：4DK"/></Field>
          <Field label="構造"><ChoiceInput id="structure" value={draft.structure} choices={DETAIL_CHOICES.structure} onChange={(structure) => update({ structure })} placeholder="例：木造2階建て"/></Field>
          <ConditionFieldsGroup section="basic" values={draft} onChange={(key, value) => update({ [key]: value } as Partial<typeof draft>)} hasBuilding={building}/>
          <Field label="築年月"><input id="f-builtYear" value={draft.builtYear} onChange={(e) => update({ builtYear: e.target.value })} placeholder="例：1980年4月、昭和55年頃"/></Field>
          <Field label="建物面積（㎡）"><input id="f-buildingArea" type="number" min="0" value={draft.buildingArea} onChange={(e) => update({ buildingArea: e.target.value })}/></Field>
          <Field label="土地面積（㎡）"><input id="f-landArea" type="number" min="0" value={draft.landArea} onChange={(e) => update({ landArea: e.target.value })}/></Field>
          <WalkField draft={draft} update={update}/>
          <Field label="現況"><select value={draft.occupancy} onChange={(e) => update({ occupancy: e.target.value })}>{OCCUPANCY_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></Field>
          <div className="span-two"><Field label="物件説明（推奨）" hint="物件の魅力や周辺環境など。連絡先やURLは書かず、やり取りはトークで行ってください。"><textarea id="f-description" rows={4} maxLength={4000} value={draft.description} onChange={(e) => update({ description: e.target.value })} placeholder="例：南向きで日当たりのよい平屋です。庭で家庭菜園ができます。"/></Field></div>
          <div className="span-two"><Field label="建物・土地の状態"><textarea rows={4} value={draft.condition} onChange={(e) => update({ condition: e.target.value })} placeholder="傷み、残置物、利用状況など。未確認事項も明記してください。"/></Field></div>
        </div>
      </Section>}
      {step === 2 && <Section title="条件・写真" subtitle="写真なしでも掲載できます。重視する条件は掲載者本人の希望として表示され、運営者が相手選びや交渉を行うものではありません。">
        <div className="form-grid">
          <div className="span-two"><ImageUploadField images={draft.images} onChange={(images) => update({ images })} onUpload={onUploadImage} labels={draft.imageLabels} onLabelsChange={(imageLabels) => update({ imageLabels })} hasBuilding={!["土地", "空き地", "駐車場", "倉庫", "資材置き場", "畑・農地"].includes(draft.propertyType)}/></div>
          <FeaturePicker draft={draft} update={update}/>
          <Field label="問い合わせ受付状況"><select value={draft.availability} onChange={(e) => update({ availability: e.target.value })}><option value="open">受付中</option><option value="paused">一時停止</option><option value="closed">受付終了</option></select></Field>
          {!isRentDraft(draft) && <Field label="引渡し"><select value={draft.handover} onChange={(e) => update({ handover: e.target.value })}>{HANDOVER_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></Field>}
          <Field label="条件で重視すること"><select value={draft.selectionPriority} onChange={(e) => update({ selectionPriority: e.target.value })}>{Object.entries(SELECTION_PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
          <Field label={isRentDraft(draft) ? "希望する使い方（任意）" : "希望する活用方法（任意）"}><input maxLength={1000} value={draft.preferredUse} onChange={(e) => update({ preferredUse: e.target.value })} placeholder="例：居住用、地域活動、店舗など"/></Field>
          {!isRentDraft(draft) && <Field label="用途地域"><input id="f-zoning" value={draft.zoning} onChange={(e) => update({ zoning: e.target.value })} placeholder="例：無指定、第一種低層住宅専用"/></Field>}
          <ConditionFieldsGroup exclude={isRentDraft(draft) ? [] : VERIFIED_FIELDS} section="building" title="建物の状態" note="分からない項目は「わからない」を選べば大丈夫です。問い合わせのときに一緒に確認できます。" values={draft} onChange={(key, value) => update({ [key]: value } as Partial<typeof draft>)} hasBuilding={building}/>
          {!isRentDraft(draft) && <VerificationFields values={draft.verifications} onChange={(verifications) => update({ verifications })} propertyType={draft.propertyType}/>}
          {!isRentDraft(draft) && <ConditionFieldsGroup exclude={VERIFIED_FIELDS} section="land" title="権利・土地" note="登記や境界など、分からなくて当然の項目です。「わからない」のままでも掲載できます。" values={draft} onChange={(key, value) => update({ [key]: value } as Partial<typeof draft>)} hasBuilding={building}/>}
          {!isRentDraft(draft) && <><Field label="残置物の撤去費用（任意）" hint="価格とは別の費用。分かる範囲で。例：買主負担 約30万円 / 売主が撤去"><input maxLength={300} value={draft.removalCostNote} onChange={(e) => update({ removalCostNote: e.target.value })} placeholder="例：売主が撤去します"/></Field>
          <Field label="その他の条件付き費用（任意）" hint="引き取りの条件として発生する費用など"><input maxLength={500} value={draft.otherCostNote} onChange={(e) => update({ otherCostNote: e.target.value })} placeholder="例：農地転用の手続き費用は買主負担"/></Field></>}
          <Field label="交通・前面道路"><input id="f-access" value={draft.access} onChange={(e) => update({ access: e.target.value })} placeholder="例：南側4m公道に接道、駅から車15分"/></Field>
          <Field label="駐車場"><input id="f-parking" value={draft.parking} onChange={(e) => update({ parking: e.target.value })}/></Field>
          <Field label="修繕の目安"><input id="f-repairs" value={draft.repairs} onChange={(e) => update({ repairs: e.target.value })}/></Field>
          <Field label={isRentDraft(draft) ? "名義に関する情報" : "登記・権利に関する情報"} hint={isRentDraft(draft) ? "名義がほかの人・共有のときは、貸すことの了承を得ているかも書いてください。" : undefined}><input id="f-rights" value={draft.rights} onChange={(e) => update({ rights: e.target.value })} placeholder="例：単独名義、相続登記済み"/></Field>
          <div className="span-two"><SpecialNoteTagPicker value={normalizeSpecialNoteTags(draft.specialNoteTags)} onChange={(tags) => update({ specialNoteTags: tags })}/></div>
          <div className="span-two"><Field label="その他備考"><textarea rows={2} value={draft.notes} onChange={(e) => update({ notes: e.target.value })}/></Field></div>
          <div className="span-two"><Field label="告知事項"><textarea rows={2} value={draft.disclosure} onChange={(e) => update({ disclosure: e.target.value })}/></Field></div>
          <div className="span-two"><Field label="写真URL（任意、1行に1つ）"><textarea rows={2} value={draft.images.filter((src) => src.startsWith("https://")).join("\n")} onChange={(e) => update({ images: [...draft.images.filter((src) => src.startsWith("/api/uploads/")), ...e.target.value.split("\n")] })} placeholder="https://example.com/photo.jpg"/></Field></div>
        </div>
      </Section>}
      <div className="wizard-nav">
        {step > 0 && <button className="button button-outline" onClick={() => { setError(""); setStep(step - 1); }}>戻る</button>}
        <button className="button button-dark" onClick={next}>{step < 2 ? "次へ" : "内容確認へ"}</button>
        <button className="button button-outline" onClick={onSaveDraft}>下書き保存</button>
      </div>
    </div>
  </div>;
}

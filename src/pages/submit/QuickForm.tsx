import { useState } from "react";
import { ImageUploadField } from "../../components/ImageUploadField";
import { Field } from "../../components/ui";
import { isRentDraft, validateDraftForSubmit } from "../../domain/listingDraft";
import { GroupPicker, RentFields } from "./RentFields";
import { LocationFields } from "./LocationFields";
import { PriceFields } from "./PriceFields";
import { ErrorBox, Section, typesFor, type DraftProps } from "./shared";
import { GROUP_CHOICES } from "./shared";

/** C：簡単掲載。最低限の情報だけで仮掲載する（目安3分）。残りの項目は掲載後に追加できる。 */
export function QuickForm({ draft, update, onUploadImage, onNext }: DraftProps & { onUploadImage: (file: File) => Promise<string>; onNext: () => void }) {
  const [error, setError] = useState("");
  const next = () => {
    if (!draft.listingGroup) { setError("何を載せるか（貸す・売る・譲るなど）を選んでください。"); return; }
    const err = validateDraftForSubmit({ ...draft, category: draft.category });
    if (err && !err.startsWith("取引条件")) { setError(err); return; }
    setError(""); onNext();
  };
  return <div className="form-card quick-form">
    <Section title="3分で仮掲載" subtitle={GROUP_CHOICES.length > 1 ? "必要なのは「載せるもの・場所・金額」だけ。写真や面積などは、掲載後にマイページから追加できます。" : isRentDraft(draft) ? "必要なのは「物件種別・場所・契約の種類・家賃」だけ。写真や面積などは、掲載後にマイページから追加できます。" : "必要なのは「物件種別・場所・金額」だけ。写真や面積などは、掲載後にマイページから追加できます。"}>
      <ErrorBox message={error}/>
      <div className="form-grid">
        {GROUP_CHOICES.length > 1 && <div className="span-two"><div className="field-label">何を載せますか？<b>必須</b></div><GroupPicker draft={draft} update={update} compact/></div>}
        <div className="field"><span className="field-label">物件種別<b>必須</b></span>
          <div className="choice-chips" role="radiogroup" aria-label="物件種別">{typesFor(draft).map((type) => <button type="button" key={type} role="radio" aria-checked={draft.propertyType === type} className={draft.propertyType === type ? "is-selected" : ""} onClick={() => update({ propertyType: type })}>{type}</button>)}</div>
        </div>
        <LocationFields draft={draft} update={update}/>
        {isRentDraft(draft) ? <RentFields draft={draft} update={update}/> : <PriceFields draft={draft} update={update}/>}
        <div className="span-two"><Field label="写真（任意）" hint="なくても掲載できます。"><span/></Field><ImageUploadField images={draft.images} onChange={(images) => update({ images })} onUpload={onUploadImage} labels={draft.imageLabels} onLabelsChange={(imageLabels) => update({ imageLabels })} hasBuilding={!["土地", "空き地", "駐車場", "倉庫", "資材置き場", "畑・農地"].includes(draft.propertyType)}/></div>
      </div>
    </Section>
    <div className="wizard-nav"><button className="button button-dark" onClick={next}>内容確認へ</button></div>
  </div>;
}

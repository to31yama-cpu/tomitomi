import { useState } from "react";
import { ImageUploadField } from "../../components/ImageUploadField";
import { Field } from "../../components/ui";
import { validateDraftForSubmit } from "../../domain/listingDraft";
import { ContactFields } from "./ContactFields";
import { LocationFields } from "./LocationFields";
import { PriceFields } from "./PriceFields";
import { ErrorBox, PROPERTY_TYPES, Section, type DraftProps } from "./shared";

/** C：簡単掲載。最低限の情報だけで仮掲載する（目安3分）。残りの項目は掲載後に追加できる。 */
export function QuickForm({ draft, update, onUploadImage, onNext }: DraftProps & { onUploadImage: (file: File) => Promise<string>; onNext: () => void }) {
  const [error, setError] = useState("");
  const next = () => {
    const err = validateDraftForSubmit({ ...draft, category: draft.category });
    if (err && !err.startsWith("取引条件")) { setError(err); return; }
    setError(""); onNext();
  };
  return <div className="form-card quick-form">
    <Section title="3分で仮掲載" subtitle="必要なのは4項目だけ。写真や面積などは、掲載後に「掲載内容の管理」から追加できます。">
      <ErrorBox message={error}/>
      <div className="form-grid">
        <Field label="物件種別" required>
          <div className="choice-chips" role="radiogroup" aria-label="物件種別">{PROPERTY_TYPES.map((type) => <button type="button" key={type} role="radio" aria-checked={draft.propertyType === type} className={draft.propertyType === type ? "is-selected" : ""} onClick={() => update({ propertyType: type })}>{type}</button>)}</div>
        </Field>
        <LocationFields draft={draft} update={update}/>
        <PriceFields draft={draft} update={update}/>
        <ContactFields draft={draft} update={update}/>
        <div className="span-two"><Field label="写真（任意）" hint="なくても掲載できます。"><span/></Field><ImageUploadField images={draft.images} onChange={(images) => update({ images })} onUpload={onUploadImage}/></div>
      </div>
    </Section>
    <div className="wizard-nav"><button className="button button-dark" onClick={next}>内容確認へ　→</button></div>
  </div>;
}

import { Field } from "../../components/ui";
import { PREFECTURES } from "../../domain/constants";
import { IBARAKI_MUNICIPALITIES, municipalitiesFor } from "../../domain/municipalities";
import type { DraftProps } from "./shared";

/** 都道府県＋市区町村。茨城県は市町村の候補を出す（全国の住所は都道府県と市区町村の2段で持つ）。 */
export function LocationFields({ draft, update }: DraftProps) {
  const options = municipalitiesFor(draft.prefecture);
  return <>
    <Field label="都道府県" required><select value={draft.prefecture} onChange={(e) => update({ prefecture: e.target.value })}><option value="">選択してください</option>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field>
    <Field label="市区町村" required>
      <input value={draft.municipality} list={options.length ? "municipality-options" : undefined} placeholder="例：笠間市" onChange={(e) => update({ municipality: e.target.value, ...(!draft.prefecture && IBARAKI_MUNICIPALITIES.includes(e.target.value.trim()) ? { prefecture: "茨城県" } : {}) })}/>
      {options.length > 0 && <datalist id="municipality-options">{options.map((name) => <option key={name} value={name}/>)}</datalist>}
    </Field>
  </>;
}

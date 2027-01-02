import { Field } from "../../components/ui";
import { publicAreaProblem } from "../../domain/listingDraft";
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
    <Field label="公開する地域（町名・エリア名まで・任意）" hint={publicAreaProblem(draft.publicArea) || "一覧や物件ページに表示されます。番地は書かないでください。例：森の里"}>
      <input id="f-publicArea" maxLength={40} value={draft.publicArea} onChange={(e) => update({ publicArea: e.target.value })} placeholder="例：森の里" aria-invalid={Boolean(publicAreaProblem(draft.publicArea))}/>
    </Field>
    <details className="condition-group span-two detail-address" open={Boolean(draft.detailTown || draft.detailChome || draft.detailBanchi || draft.detailBuilding) || undefined}>
      <summary>詳しい住所（非公開）を入力する</summary>
      <p className="condition-note">一般には公開されません。運営者の確認用で、必要になったら掲載者がトークで相手に伝えます。上の「公開する地域」には自動で反映しません。</p>
      <div className="form-grid">
        <Field label="町名"><input id="f-detailTown" maxLength={60} value={draft.detailTown} onChange={(e) => update({ detailTown: e.target.value })} placeholder="例：森の里" autoComplete="off"/></Field>
        <Field label="丁目"><input id="f-detailChome" maxLength={20} value={draft.detailChome} onChange={(e) => update({ detailChome: e.target.value })} placeholder="例：2丁目" autoComplete="off"/></Field>
        <Field label="番地"><input id="f-detailBanchi" maxLength={40} value={draft.detailBanchi} onChange={(e) => update({ detailBanchi: e.target.value })} placeholder="例：75-6" autoComplete="off"/></Field>
        <Field label="建物名・部屋番号（必要な場合）"><input id="f-detailBuilding" maxLength={80} value={draft.detailBuilding} onChange={(e) => update({ detailBuilding: e.target.value })} autoComplete="off"/></Field>
      </div>
    </details>
  </>;
}

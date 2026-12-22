import { LuCheck } from "react-icons/lu";
import { Field } from "../../components/ui";
import { isRentDraft, priceOf, rentMoneyOf, type ListingDraft } from "../../domain/listingDraft";
import { formatYen } from "../../domain/price";
import { kindOf } from "../../domain/rent";
import { shownFeatures } from "../../domain/scope";
import { LeaseFields } from "../../components/Lease";
import { needsLease } from "../../domain/lease";
import { GROUP_CHOICES, typesFor, type DraftProps } from "./shared";

/** 「何を載せますか？」。選び直すと物件種別を、その種類の最初の選択肢にそろえる。 */
export function GroupPicker({ draft, update, compact = false }: DraftProps & { compact?: boolean }) {
  const pick = (value: ListingDraft["listingGroup"]) => {
    const next = { ...draft, listingGroup: value };
    const types = typesFor(next);
    update({ listingGroup: value, category: "", propertyType: types.includes(draft.propertyType) ? draft.propertyType : types[0], ...(value !== "sale" ? { ownerContributionText: "" } : {}) });
  };
  // 扱う種類が1つだけ（いまは賃貸だけ）なら選ぶ必要がないので出さない
  if (GROUP_CHOICES.length < 2) return null;
  return <div className={"group-picker" + (compact ? " is-compact" : "")} role="radiogroup" aria-label="載せるもの">
    {GROUP_CHOICES.map((choice) => <button type="button" key={choice.value} role="radio" aria-checked={draft.listingGroup === choice.value} className={draft.listingGroup === choice.value ? "is-selected" : ""} onClick={() => pick(choice.value)}>
      <span aria-hidden="true"><choice.icon className="icon"/></span><b>{choice.label}</b>{!compact && <small>{choice.hint}</small>}
    </button>)}
  </div>;
}

const RENT_EXAMPLES = ["1万円", "2万円", "3万円", "4万円", "5万円"];
const MONEY_CHIPS = ["なし", "1か月", "1万円", "3万円"];

/** 賃貸の条件：家賃・共益費・敷金・礼金・その他の初期費用（合計をその場で表示）、入居時期、契約期間、駅徒歩。 */
export function RentFields({ draft, update }: DraftProps) {
  const rent = priceOf(draft);
  const unit = draft.rentUnit || kindOf(draft.listingGroup)?.unit || "月";
  const money = (text: string) => rentMoneyOf(text, rent);
  const parts = [money(draft.depositText), money(draft.keyMoneyText), money(draft.otherInitialCostText)];
  const initial = parts.every((v) => v !== null) ? (parts as number[]).reduce((a, b) => a + b, 0) : null;
  const fee = money(draft.managementFeeText);
  const total = initial !== null && rent !== null && fee !== null ? initial + rent + fee : null;
  const moneyField = (key: "managementFeeText" | "depositText" | "keyMoneyText" | "otherInitialCostText", label: string, hint: string, chips = MONEY_CHIPS) => {
    const value = money(draft[key]);
    return <Field label={label} hint={hint}>
      <input value={draft[key]} placeholder="例：なし / 1か月 / 3万円" onChange={(e) => update({ [key]: e.target.value })} aria-label={label}/>
      <div className="choice-chips is-small">{chips.map((chip) => <button type="button" key={chip} onClick={() => update({ [key]: chip })}>{chip}</button>)}</div>
      {draft[key].trim() && <small className={"price-reading" + (value === null ? " is-error" : "")}>{value === null ? (rent === null ? "先に家賃を入れると「1か月」を計算できます" : "「3万円」「1か月」のように入力してください") : value === 0 ? "なし（0円）" : formatYen(value)}</small>}
    </Field>;
  };
  return <>
    {needsLease(draft.listingGroup) && <LeaseFields values={draft} onChange={update}/>}
    <Field label={`${kindOf(draft.listingGroup)?.priceLabel || "家賃"}（1${unit === "月" ? "か月" : unit}あたり）`} required hint="自由に入力できます。例：2万5千円、35000">
      <div className="rent-price-row">
        <input id="price" value={draft.priceText} placeholder="例：3万円" onChange={(e) => update({ priceText: e.target.value })} aria-label="家賃・賃料"/>
        {draft.listingGroup === "short-term" && <select value={unit} onChange={(e) => update({ rentUnit: e.target.value })} aria-label="賃料の単位"><option value="月">/月</option><option value="週">/週</option><option value="日">/日</option></select>}
      </div>
      <div className="choice-chips is-small">{RENT_EXAMPLES.map((chip) => <button type="button" key={chip} onClick={() => update({ priceText: chip })}>{chip}</button>)}</div>
      {draft.priceText.trim() && <small className={"price-reading" + (rent === null ? " is-error" : "")}>{rent === null ? "金額を読み取れませんでした。「3万円」のように入力してください。" : `${formatYen(rent)}/${unit}`}</small>}
    </Field>
    {moneyField("managementFeeText", "共益費・管理費（任意）", "毎月かかる場合だけ", ["なし", "2千円", "3千円", "5千円"])}
    {draft.listingGroup !== "space" && <>
      {moneyField("depositText", "敷金", "「1か月」と入れると家賃の1か月分で計算します")}
      {moneyField("keyMoneyText", "礼金", "")}
    </>}
    {moneyField("otherInitialCostText", "その他の初期費用（任意）", needsLease(draft.listingGroup) ? "鍵交換・清掃・保証会社などの合計" : "保証会社・鍵交換・清掃・仲介手数料などの合計", ["なし", "1万円", "2万円", "5万円"])}
    <Field label="その他の初期費用の内訳（任意）"><input id="f-initialCostNote" value={draft.initialCostNote} maxLength={300} placeholder="例：鍵交換1.5万円、保証会社 初回家賃の50%" onChange={(e) => update({ initialCostNote: e.target.value })}/></Field>
    <div className="rent-total span-two" role="status">
      <div><small>初期費用（敷金・礼金・その他）</small><b>{initial === null ? "—" : initial === 0 ? "0円" : formatYen(initial)}</b></div>
      <div><small>入居時の支払いの目安（初期費用＋家賃・共益費1{unit === "月" ? "か月" : unit}分）</small><b>{total === null ? "—" : formatYen(total)}</b></div>
    </div>
    <Field label="入居・利用できる時期（任意）"><input id="f-availableFrom" value={draft.availableFrom} maxLength={60} placeholder="例：即入居可 / 4月上旬" onChange={(e) => update({ availableFrom: e.target.value })}/></Field>
    {!needsLease(draft.listingGroup) && <Field label="契約期間（任意）"><input value={draft.contractTerm} maxLength={100} placeholder={draft.listingGroup === "short-term" ? "例：1か月から" : "例：2年（更新料なし）"} onChange={(e) => update({ contractTerm: e.target.value })}/></Field>}
  </>;
}

/** 駅・バス停からの徒歩分（探す側の「駅から近い順」「徒歩◯分以内」に使う）。 */
export function WalkField({ draft, update }: DraftProps) {
  return <Field label="最寄り駅・バス停から徒歩（分・任意）" hint="交通の欄に「徒歩15分」とあれば自動で読み取ります。"><input inputMode="numeric" value={draft.walkMinutesText} placeholder="例：10" onChange={(e) => update({ walkMinutesText: e.target.value })}/></Field>;
}

/** こだわり条件（ペット相談可・DIY可・保証人不要など）。種類に合うものだけ出す。 */
export function FeaturePicker({ draft, update }: DraftProps) {
  const category = isRentDraft(draft) ? draft.listingGroup : "free";
  const list = shownFeatures(category);
  if (!list.length) return null;
  const toggle = (id: string) => update({ features: draft.features.includes(id) ? draft.features.filter((x) => x !== id) : [...draft.features, id] });
  return <fieldset className="feature-picker span-two">
    <legend>こだわり条件（当てはまるものを選ぶと、条件で探す人に見つけてもらえます）</legend>
    <div className="choice-chips">{list.map((feature) => <button type="button" key={feature.id} aria-pressed={draft.features.includes(feature.id)} className={draft.features.includes(feature.id) ? "is-selected" : ""} onClick={() => toggle(feature.id)}>{draft.features.includes(feature.id) ? <LuCheck className="icon" aria-hidden="true"/> : null}{feature.label}</button>)}</div>
  </fieldset>;
}

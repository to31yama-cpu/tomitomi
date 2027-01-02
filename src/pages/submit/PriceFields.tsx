import { Field } from "../../components/ui";
import { canEnterContribution, contributionOf, dealSuggestionOf, priceOf } from "../../domain/listingDraft";
import { formatYen, parsePriceText } from "../../domain/price";
import { PriceChips, type DraftProps } from "./shared";

/** 希望価格（自由入力）と、所有者が負担する引取り・撤去費用（別項目）。読み取った金額と補助判定をその場で表示する。 */
export function PriceFields({ draft, update }: DraftProps) {
  const price = priceOf(draft);
  const contribution = contributionOf(draft);
  const suggestion = dealSuggestionOf(draft);
  const contributionEnabled = canEnterContribution(draft);
  /** 価格が0円以外になったら、入力済みの引取り費用は消す（0円のときだけの項目のため）。 */
  const setPrice = (priceText: string) => update({ priceText, category: "", ...(parsePriceText(priceText) === 0 ? {} : { ownerContributionText: "" }) });
  return <>
    <Field label="希望価格（売買価格）" required hint="自由に入力できます。例：0円、100万円、1,500万円">
      <input value={draft.priceText} inputMode="text" placeholder="例：100万円" onChange={(e) => setPrice(e.target.value)}/>
      <PriceChips onPick={setPrice}/>
    </Field>
    <Field label="引取り費用・撤去費用など（所有者が負担・任意）" hint={contributionEnabled ? "0円で譲る代わりに、所有者が相手に支払う予定の費用があれば入力します。" : "売却価格が0円のときだけ入力できます。"}>
      <input value={contributionEnabled ? draft.ownerContributionText : ""} placeholder={contributionEnabled ? "例：50万円" : "売却価格が0円のときに入力"} disabled={!contributionEnabled} onChange={(e) => update({ ownerContributionText: e.target.value, category: "" })}/>
    </Field>
    {draft.priceText.trim() && <p className={"price-reading" + (price === null ? " is-error" : "")} role="status">
      {price === null ? "金額を読み取れませんでした。「100万円」のように入力してください。" : <>読み取った金額：<b>{formatYen(price)}</b>{contribution ? <>／所有者負担 <b>{formatYen(contribution)}</b></> : null}{suggestion && <>　→ 判定（補助）：<b>{suggestion.kind}</b></>}</>}
    </p>}
  </>;
}

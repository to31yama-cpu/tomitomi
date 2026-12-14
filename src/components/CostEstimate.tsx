import { useMemo, useState } from "react";
import type { Property } from "../domain/types";
import { defaultCostInput, estimateCosts, type CostInput } from "../domain/costEstimate";

const yen = (n: number) => (n < 0 ? "−" : "") + new Intl.NumberFormat("ja-JP").format(Math.abs(n)) + "円";
/** 万円の入力欄の値 → 円（空なら null） */
const fromMan = (text: string) => {
  const value = Number(text.replace(/[,，\s]/g, ""));
  return text.trim() === "" || !Number.isFinite(value) || value < 0 ? null : Math.round(value * 10_000);
};

/**
 * 物件ページの「実際にかかる費用の目安」。物件価格に、登記・税金・片付け・解体・リフォームの概算を足して見せる。
 * 計算はこの画面の中だけで行い、どこにも保存・送信しない。
 */
export function CostEstimate({ property, onAskOwner }: { property: Property; onAskOwner?: () => void }) {
  const initial = useMemo(() => defaultCostInput(property), [property]);
  const [input, setInput] = useState<CostInput>(initial);
  const [landText, setLandText] = useState("");
  const [buildingText, setBuildingText] = useState("");
  const [clearanceText, setClearanceText] = useState(String(initial.clearance / 10_000));
  const [demolitionText, setDemolitionText] = useState(String(initial.demolition / 10_000));
  const [renovationText, setRenovationText] = useState("");
  const update = (patch: Partial<CostInput>) => setInput((current) => ({ ...current, ...patch }));
  const { lines, total, taxesKnown } = estimateCosts(input);

  return <section className="detail-card cost-estimate" aria-labelledby="cost-estimate-title">
    <div className="cost-head">
      <div><h2 id="cost-estimate-title">実際にかかる費用の目安</h2><p className="muted">物件価格のほかに、名義変更の税金や片付けなどの費用がかかります。数字を変えると計算し直します。</p></div>
      <div className="cost-total" aria-live="polite"><small>合計の目安{taxesKnown ? "" : "（税金を除く）"}</small><b>{total < 0 ? `${yen(-total)}を受け取る見込み` : yen(total)}</b></div>
    </div>

    <ul className="cost-lines">
      {lines.map((line) => <li key={line.key} className={line.amount === null ? "is-unknown" : line.amount === 0 && line.key !== "price" ? "is-zero" : ""}>
        <span><b>{line.label}</b>{line.note && <small>{line.note}</small>}</span>
        <strong>{line.amount === null ? "—" : yen(line.amount)}</strong>
      </li>)}
    </ul>

    <details className="cost-settings">
      <summary>条件を変える（評価額・片付け・解体・リフォーム）</summary>
      <div className="cost-grid">
        <label><span>土地の固定資産税評価額（万円）</span><input inputMode="decimal" value={landText} placeholder="例：120" onChange={(e) => { setLandText(e.target.value); update({ landValuation: fromMan(e.target.value) }); }}/></label>
        <label><span>建物の固定資産税評価額（万円）</span><input inputMode="decimal" value={buildingText} placeholder="例：30" onChange={(e) => { setBuildingText(e.target.value); update({ buildingValuation: fromMan(e.target.value) }); }}/></label>
        <p className="cost-hint span-two">評価額は、所有者に毎年届く固定資産税の納税通知書（課税明細書）に載っています。{onAskOwner ? <button type="button" className="text-link" onClick={onAskOwner}>掲載者にトークで聞く</button> : null}</p>
        <label className="cost-check span-two"><input type="checkbox" checked={input.buildingReduced} onChange={(e) => update({ buildingReduced: e.target.checked })}/>自分が住む家で、床面積50㎡以上・1982年以降の建築（または耐震基準に適合）→ 建物の登録免許税を0.3%で計算</label>
        <label className="cost-check span-two"><input type="checkbox" checked={input.useScrivener} onChange={(e) => update({ useScrivener: e.target.checked })}/>名義変更（登記）を司法書士に頼む</label>
        <label className="cost-check"><input type="checkbox" checked={input.includeClearance} onChange={(e) => update({ includeClearance: e.target.checked })}/>片付けを含める</label>
        <label><span>片付け（万円）</span><input inputMode="decimal" value={clearanceText} onChange={(e) => { setClearanceText(e.target.value); update({ clearance: fromMan(e.target.value) ?? 0 }); }}/></label>
        <label className="cost-check"><input type="checkbox" checked={input.includeDemolition} onChange={(e) => update({ includeDemolition: e.target.checked })}/>解体を含める</label>
        <label><span>解体（万円）</span><input inputMode="decimal" value={demolitionText} onChange={(e) => { setDemolitionText(e.target.value); update({ demolition: fromMan(e.target.value) ?? 0 }); }}/></label>
        <label className="span-two"><span>リフォーム・修繕（万円）</span><input inputMode="decimal" value={renovationText} placeholder="例：200" onChange={(e) => { setRenovationText(e.target.value); update({ renovation: fromMan(e.target.value) ?? 0 }); }}/></label>
      </div>
    </details>

    <p className="cost-disclaimer">あくまで目安です。税率は2026年12月時点の制度によります（土地の登録免許税1.5%は2029年3月末まで、不動産取得税3%と宅地の2分の1特例は2027年3月末まで）。軽減の条件や実際の金額は、司法書士・都道府県税事務所・各業者の見積りで確認してください。個人間の売買のため仲介手数料はかかりませんが、契約書の印紙代や測量費がかかることがあります。</p>
  </section>;
}

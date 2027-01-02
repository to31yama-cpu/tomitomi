// 物件情報の充実度：掲載者本人には%と足りない情報（入力欄への近道つき）を見せる。
// 購入・入居を考える人には%を見せず、まだ載っていない・未確認の情報だけを「その他の物件情報」として見せる。
import { useState } from "react";
import { categoryStateText, completenessOf, missingForBuyers, type Completeness } from "../domain/completeness";
import type { Property } from "../domain/types";

const DISCLAIMER = "充実度は入力の量を示す目安です。情報の正確さや物件の状態を保証するものではありません。";

function Bar({ percent }: { percent: number }) {
  return <div className="cmp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="物件情報の充実度"><span style={{ width: `${percent}%` }}/></div>;
}
function Categories({ result }: { result: Completeness }) {
  return <ul className="cmp-cats">{result.categories.map((c) => <li key={c.id} className={"is-" + c.state}><span>{c.label}</span><b>{categoryStateText[c.state]}</b></li>)}</ul>;
}

/** 掲載・編集画面（入力に合わせてその場で変わる）。掲載者本人だけが見る。 */
export function CompletenessEditor({ property, onJump }: { property: Partial<Property> & Record<string, unknown>; onJump?: (field: string) => void }) {
  const result = completenessOf(property);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  // 点の大きい項目から、最初は8件まで
  const missing = [...result.missing].sort((a, b) => (b.weight - b.points) - (a.weight - a.points));
  const shown = all ? missing : missing.slice(0, 8);
  return <section className="cmp-card is-owner" aria-label="物件情報の充実度">
    <div className="cmp-head"><b>物件情報の充実度</b><strong>{result.percent}<small>%</small></strong></div>
    <Bar percent={result.percent}/>
    <p className="cmp-note">入力情報が充実すると、購入希望者が物件を検討しやすくなります。（この%は掲載者だけに表示されます）</p>
    <div className="cmp-actions">
      <button type="button" className="cmp-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "閉じる" : `不足している項目（${missing.length}件）`}</button>
      {onJump && missing.length > 0 && <button type="button" className="button button-outline button-small" onClick={() => { setOpen(true); onJump(missing[0].field); }}>不足情報を入力する</button>}
    </div>
    {open && <>
      <Categories result={result}/>
      {missing.length > 0 && <div className="cmp-missing"><ul>{shown.map((item) => <li key={item.key}>{onJump ? <button type="button" onClick={() => onJump(item.field)}>{item.label}{item.state === "partial" ? "（もう1枚）" : ""} ›</button> : <span>{item.label}{item.state === "partial" ? "（もう1枚）" : ""}</span>}</li>)}</ul>{missing.length > shown.length && <button type="button" className="cmp-toggle" onClick={() => setAll(true)}>ほか{missing.length - shown.length}件を表示</button>}</div>}
      {result.unknown.length > 0 && <p className="cmp-unknown">「わからない・未確認」の項目（点には数えません）：{result.unknown.map((i) => i.label).join("・")}</p>}
      <small className="cmp-disclaimer">{DISCLAIMER}</small>
    </>}
  </section>;
}

/** 物件ページ（購入・入居を考える人向け）：%は出さず、載っていない・未確認の情報だけ。なければ出さない。 */
export function MissingInfoSection({ property }: { property: Property }) {
  const rows = missingForBuyers(property as Property & Record<string, unknown>);
  if (!rows.length) return null;
  return <section className="detail-card missing-info" aria-labelledby="missing-info-title">
    <h2 id="missing-info-title">その他の物件情報</h2>
    <p className="muted small">まだ掲載されていない情報と、掲載者も確認できていない情報です。気になる項目はトークで聞いてみてください。</p>
    <ul>{rows.map((row) => <li key={row.label + row.status} className={row.status === "未確認" ? "is-unknown" : "is-empty"}><span>{row.label}</span><b>{row.status}</b></li>)}</ul>
  </section>;
}

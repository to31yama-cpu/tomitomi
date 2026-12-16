// 物件情報の充実度：掲載者には「足りない情報」と入力欄への近道、購入を考える人には「載っていない情報」を見せる。
import { useState } from "react";
import { categoryStateText, completenessMessage, completenessOf, type Completeness } from "../domain/completeness";
import type { Property } from "../domain/types";

const DISCLAIMER = "充実度は入力の量を示す目安です。情報の正確さや物件の状態を保証するものではありません。";

function Bar({ percent }: { percent: number }) {
  return <div className="cmp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="物件情報の充実度"><span style={{ width: `${percent}%` }}/></div>;
}
function Categories({ result }: { result: Completeness }) {
  return <ul className="cmp-cats">{result.categories.filter((c) => c.items.some((i) => i.state !== "na")).map((c) => <li key={c.id} className={"is-" + c.state}><span>{c.label}</span><b>{categoryStateText[c.state]}</b></li>)}</ul>;
}

/** 掲載・編集画面（入力に合わせてその場で変わる）。 */
export function CompletenessEditor({ property, onJump }: { property: Partial<Property> & Record<string, unknown>; onJump?: (field: string) => void }) {
  const result = completenessOf(property);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  // 大事な項目を先に、最初は8件まで
  const missing = [...result.missing].sort((a, b) => Number(Boolean(b.important)) - Number(Boolean(a.important)));
  const shown = all ? missing : missing.slice(0, 8);
  return <section className="cmp-card is-owner" aria-label="物件情報の充実度">
    <div className="cmp-head"><b>物件情報の充実度</b><strong>{result.percent}<small>%</small></strong></div>
    <Bar percent={result.percent}/>
    {result.capped && <p className="cmp-note">再建築・接道・写真などの大事な項目が入ると、80%より上になります。</p>}
    <button type="button" className="cmp-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "閉じる" : `入力すると伝わりやすくなる情報（${result.missing.length}件）`}</button>
    {open && <>
      <Categories result={result}/>
      {result.missing.length > 0 && <div className="cmp-missing"><b>足りない情報</b><ul>{shown.map((item) => <li key={item.key}>{onJump ? <button type="button" onClick={() => onJump(item.field)}>{item.label}{item.important && <em>大事</em>} ›</button> : <span>{item.label}</span>}</li>)}</ul>{missing.length > shown.length && <button type="button" className="cmp-toggle" onClick={() => setAll(true)}>ほか{missing.length - shown.length}件を表示</button>}</div>}
      {result.unknown.length > 0 && <p className="cmp-unknown">「わからない・未確認」の項目（点には数えません）：{result.unknown.map((i) => i.label).join("・")}</p>}
      <small className="cmp-disclaimer">{DISCLAIMER}</small>
    </>}
  </section>;
}

/** 物件ページ（購入・入居を考える人向け）。 */
export function CompletenessSummary({ property }: { property: Property }) {
  const result = completenessOf(property as Property & Record<string, unknown>);
  return <section className="detail-card cmp-card is-buyer" aria-labelledby="cmp-title">
    <div className="cmp-head"><h2 id="cmp-title">物件情報の充実度</h2><strong>{result.percent}<small>%</small></strong></div>
    <Bar percent={result.percent}/>
    <p className="cmp-message">{completenessMessage(result.percent)}</p>
    <Categories result={result}/>
    {(result.missing.length > 0 || result.unknown.length > 0) && <details className="cmp-details">
      <summary>載っていない情報を見る（{result.missing.length + result.unknown.length}件）</summary>
      {result.missing.length > 0 && <p><b>未掲載：</b>{result.missing.map((i) => i.label).join("・")}</p>}
      {result.unknown.length > 0 && <p><b>掲載者も「わからない・未確認」：</b>{result.unknown.map((i) => i.label).join("・")}</p>}
      <p className="muted small">気になる項目は、トークで掲載者に聞いてみてください。</p>
    </details>}
    <small className="cmp-disclaimer">※{DISCLAIMER}</small>
  </section>;
}

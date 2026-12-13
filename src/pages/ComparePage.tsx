import { money } from "../domain/format";
import { SELECTION_PRIORITY_LABELS, CAT } from "../domain/constants";
import type { Property } from "../domain/types";
import { Breadcrumbs } from "../components/ui";
import { Cover } from "../components/PropertyCard";

export function ComparePage({ go, properties, compare, toggleCompare, toast }: { go: (to: string) => void; properties: Property[]; compare: string[]; toggleCompare: (id: string) => void; toast: (value: string) => void }) {
  const rows = properties.filter((p) => compare.includes(p.id));
  const fields: { key: string; label: string; get: (p: Property) => string }[] = [
    { key: "category", label: "掲載区分", get: (p) => CAT[p.category] },
    { key: "price", label: "希望価格・譲渡代金", get: (p) => money(p.price) },
    { key: "ownerContribution", label: "所有者の費用負担目安", get: (p) => p.ownerContribution > 0 ? money(p.ownerContribution) : "記載なし" },
    { key: "prefecture", label: "都道府県", get: (p) => p.prefecture },
    { key: "municipality", label: "市町村", get: (p) => p.municipality },
    { key: "propertyType", label: "物件種別", get: (p) => p.propertyType },
    { key: "floorPlan", label: "間取り", get: (p) => p.floorPlan || "記載なし" },
    { key: "landArea", label: "土地面積", get: (p) => p.landArea ? p.landArea + "㎡" : "記載なし" },
    { key: "buildingArea", label: "建物面積", get: (p) => p.buildingArea ? p.buildingArea + "㎡" : "記載なし" },
    { key: "structure", label: "構造", get: (p) => p.structure || "記載なし" },
    { key: "builtYear", label: "築年", get: (p) => p.builtYear || "記載なし" },
    { key: "occupancy", label: "現況", get: (p) => p.occupancy || "記載なし" },
    { key: "handover", label: "引渡し", get: (p) => p.handover || "記載なし" },
    { key: "zoning", label: "用途地域", get: (p) => p.zoning || "記載なし" },
    { key: "taxAmount", label: "税額（目安）", get: (p) => p.taxAmount || "記載なし" },
    { key: "selectionPriority", label: "条件で重視すること", get: (p) => SELECTION_PRIORITY_LABELS[p.selectionPriority] ?? "特に指定なし" },
    { key: "preferredUse", label: "希望する活用方法", get: (p) => p.preferredUse || "記載なし" },
    { key: "repairs", label: "修繕の目安", get: (p) => p.repairs || "記載なし" },
  ];
  return <div className="wrap page-wrap">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "物件を比較" }]} />
    <div className="page-heading"><div><div className="kicker">COMPARE</div><h1>物件を比較する</h1><p>最大3件まで比較できます。比較から外す場合は各物件の「外す」ボタンを使ってください。</p></div>{rows.length > 0 && <button className="button button-outline" onClick={() => { compare.forEach(toggleCompare); toast("比較をすべて解除しました。"); }}>すべて外す</button>}</div>
    {rows.length === 0 ? <div className="empty-state"><span>⇄</span><h2>比較する物件がありません</h2><p>物件一覧や詳細から「⇄ 比較に追加」で最大3件まで追加できます。</p></div> : <div className="compare-wrap table-wrap"><table><thead><tr><th>項目</th>{rows.map((p) => <th key={p.id}><div className="compare-head"><Cover property={p}/><b>{p.title}</b><button onClick={() => { toggleCompare(p.id); toast("比較から外しました。"); }}>外す</button></div></th>)}</tr></thead><tbody>{fields.map((f) => <tr key={f.key}><th>{f.label}</th>{rows.map((p) => <td key={p.id}>{f.get(p)}</td>)}</tr>)}</tbody></table></div>}
  </div>;
}


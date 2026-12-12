import { useMemo, useState } from "react";
import { PREFECTURES, money, type Filters, type Property } from "../types";
import { activeFilterCount, applyFilters, emptyFilters, filtersFromSearch } from "../filters";
import { Field, Link, PageIntro, SampleNote } from "../ui";
import { PropertyCard } from "./PropertyCard";

const OCCUPANCY_OPTIONS = ["空き家", "居住中", "賃貸中", "その他"];
const TYPE_OPTIONS = ["戸建て", "土地", "マンション", "店舗", "倉庫", "その他"];
const FLOOR_PLAN_OPTIONS = ["1K", "1DK", "1LDK", "2K", "2DK", "2LDK", "3K", "3DK", "3LDK", "4K", "4DK", "4LDK", "5K", "5DK", "5LDK", "6DK以上"];
const RECRUITMENT_OPTIONS = [
  { value: "public", label: "公開中のみ" },
  { value: "all", label: "公開中を含まない（確認待ち等）" },
];

export function ListingsPage({ go, search, properties, favorites, toggleFavorite, savedSearches, setSavedSearches, toast, compare, toggleCompare }: {
  go: (to: string) => void; search: string; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void;
  savedSearches: string[]; setSavedSearches: (values: string[]) => void; toast: (value: string) => void; compare: string[]; toggleCompare: (id: string) => void;
}) {
  const initial = useMemo(() => filtersFromSearch(search), [search]);
  const [f, setF] = useState<Filters>(initial);
  const put = (key: keyof Filters, value: string) => setF((old) => ({ ...old, [key]: value }));
  const filtered = useMemo(() => applyFilters(properties, f, (p) => p.status === "public"), [properties, f]);
  const count = activeFilterCount(f);
  const saveSearch = () => {
    const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== "" && v !== emptyFilters.prefecture || v === f.prefecture).map(([k, v]) => [k, String(v)])).toString();
    const key = "?" + q;
    if (savedSearches.includes(key)) { toast("この検索条件は保存済みです。"); return; }
    setSavedSearches([key, ...savedSearches].slice(0, 12));
    toast("検索条件を保存しました。");
  };
  return <div className="wrap page-wrap">
    <div className="breadcrumb"><button onClick={() => go("/")}>ホーム</button>　/　物件を探す</div>
    <div className="page-heading"><div><div className="kicker">PROPERTY SEARCH</div><h1>全国の空き家情報</h1><p>初期表示は茨城県です。都道府県を切り替えて全国の掲載例を探せます。</p></div><Link go={go} to="/submit" className="button button-dark">物件を掲載する　→</Link></div>
    <SampleNote/>
    <div className="listing-layout">
      <aside className="filter-panel">
        <div className="filter-heading"><b>絞り込み検索{count > 0 && <span className="filter-count">（{count}件適用）</span>}</b><button onClick={() => setF({ ...emptyFilters })}>リセット</button></div>
        <Field label="公開・募集状況"><select value={f.recruitment} onChange={(e) => put("recruitment", e.target.value)}>{RECRUITMENT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
        <Field label="都道府県"><select value={f.prefecture} onChange={(e) => put("prefecture", e.target.value)}><option value="">全国</option>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="市町村"><input value={f.municipality} onChange={(e) => put("municipality", e.target.value)} placeholder="例：笠間市"/></Field>
        <Field label="掲載区分"><select value={f.category} onChange={(e) => put("category", e.target.value)}><option value="">すべて</option><option value="free">0円譲渡</option><option value="bargain">格安売買</option><option value="paid-transfer">有償譲渡</option></select></Field>
        <Field label="物件種別"><select value={f.type} onChange={(e) => put("type", e.target.value)}><option value="">すべて</option>{TYPE_OPTIONS.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="現況"><select value={f.occupancy} onChange={(e) => put("occupancy", e.target.value)}><option value="">すべて</option>{OCCUPANCY_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></Field>
        <Field label="間取り"><select value={f.floorPlan} onChange={(e) => put("floorPlan", e.target.value)}><option value="">指定しない</option>{FLOOR_PLAN_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></Field>
        <div className="filter-range"><Field label="価格（下限・円）"><input type="number" min="0" value={f.minPrice} onChange={(e) => put("minPrice", e.target.value)} placeholder="下限なし"/></Field><Field label="価格（上限・円）"><input type="number" min="0" value={f.maxPrice} onChange={(e) => put("maxPrice", e.target.value)} placeholder="上限なし"/></Field></div>
        <div className="filter-range"><Field label="土地面積（㎡以上）"><input type="number" min="0" value={f.minLand} onChange={(e) => put("minLand", e.target.value)} placeholder="下限なし"/></Field><Field label="土地面積（㎡以下）"><input type="number" min="0" value={f.maxLand} onChange={(e) => put("maxLand", e.target.value)} placeholder="上限なし"/></Field></div>
        <Field label="建物面積（㎡以上）"><input type="number" min="0" value={f.minBuilding} onChange={(e) => put("minBuilding", e.target.value)} placeholder="下限なし"/></Field>
        <Field label="フリーワード"><input value={f.keyword} onChange={(e) => put("keyword", e.target.value)} placeholder="駅名・間取り・特徴など"/></Field>
        <button className="button button-outline button-full" onClick={saveSearch}>☆ この条件を保存</button>
        <div className="filter-legal">物件情報は掲載者による申告内容です。価格以外に税金・登記・修繕などの費用が発生する場合があります。</div>
      </aside>
      <div className="results">
        <div className="results-top"><b>{filtered.length}件</b><label>並び順 <select value={f.sort} onChange={(e) => put("sort", e.target.value)}><option value="newest">新着順</option><option value="price-asc">価格が安い順</option><option value="price-desc">価格が高い順</option><option value="land-desc">土地が広い順</option><option value="views">閲覧数順</option></select></label></div>
        {filtered.length ? <div className="card-grid">{filtered.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite} inCompare={compare.includes(p.id)} toggleCompare={toggleCompare}/>)}</div> : <div className="empty-state"><span>⌕</span><h2>条件に合う物件がありません</h2><p>条件を広げて、もう一度お試しください。</p></div>}
        {filtered.length > 0 && <div className="results-legal">表示価格は{money(0)}を含む希望条件です。実費用は詳細ページをご確認ください。</div>}
      </div>
    </div>
  </div>;
}

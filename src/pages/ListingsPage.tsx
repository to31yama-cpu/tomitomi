import { useEffect, useMemo, useState } from "react";
import { CAT, CATEGORIES, LISTED_STATUSES, PREFECTURES } from "../domain/constants";
import type { Filters, Property } from "../domain/types";
import { activeFilterCount, applyFilters, BUILDING_STATES, emptyFilters, filtersFromSearch, tagList } from "../domain/filters";
import { Breadcrumbs, Field, Link, SampleNote } from "../components/ui";
import { PropertyCard } from "../components/PropertyCard";
import { SpecialNoteTagPicker } from "../components/SpecialNoteTags";
import { municipalitiesFor } from "../domain/municipalities";
import { MunicipalityMapEntry } from "../components/MunicipalityMapEntry";

const OCCUPANCY_OPTIONS = ["空き家", "居住中", "賃貸中", "その他"];
const TYPE_OPTIONS = ["戸建て", "古民家", "土地", "空き地", "マンション", "店舗", "倉庫", "その他"];
const FLOOR_PLAN_OPTIONS = ["1K", "1DK", "1LDK", "2K", "2DK", "2LDK", "3K", "3DK", "3LDK", "4K", "4DK", "4LDK", "5K", "5DK", "5LDK", "6DK以上"];
const AVAILABILITY_OPTIONS = [
  { value: "", label: "すべて" },
  { value: "open", label: "問い合わせ受付中" },
  { value: "paused", label: "受付を一時停止" },
  { value: "closed", label: "受付終了" },
];

export function ListingsPage({ go, search, properties, favorites, toggleFavorite, savedSearches, setSavedSearches, toast }: {
  go: (to: string) => void; search: string; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void;
  savedSearches: string[]; setSavedSearches: (values: string[]) => void; toast: (value: string) => void;
}) {
  const initial = useMemo(() => filtersFromSearch(search), [search]);
  const [f, setF] = useState<Filters>(initial);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  useEffect(() => setF(initial), [initial]);
  useEffect(() => setPage(1), [f, pageSize]);
  const put = (key: keyof Filters, value: string) => setF((old) => ({ ...old, [key]: value }));
  // 掲載中に加えて、掲載休止中・成約済みも一覧に出す（仕様書 v0.2 の 8-3・8-6）
  const filtered = useMemo(() => applyFilters(properties, f, (p) => LISTED_STATUSES.includes(p.status)), [properties, f]);
  const totalPages = Math.ceil(filtered.length / pageSize);
  const currentPage = Math.min(page, totalPages || 1);
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const count = activeFilterCount(f);
  const municipalityOptions = useMemo(() => municipalitiesFor(f.prefecture, properties.filter((p) => p.status === "public" && (!f.prefecture || p.prefecture === f.prefecture)).map((p) => p.municipality)), [properties, f.prefecture]);
  const searchQuery = () => {
    const params = new URLSearchParams();
    (Object.keys(f) as (keyof Filters)[]).forEach((key) => {
      if (f[key] !== emptyFilters[key]) params.set(key, f[key]);
    });
    const query = params.toString();
    return query ? "?" + query : "";
  };
  const saveSearch = () => {
    const key = searchQuery() || "?";
    if (savedSearches.includes(key)) { toast("この検索条件は保存済みです。"); return; }
    setSavedSearches([key, ...savedSearches].slice(0, 12));
    toast("検索条件を保存しました。");
  };
  const shareSearch = async () => {
    const url = window.location.origin + "/listings" + searchQuery();
    try { await navigator.clipboard.writeText(url); toast("検索URLをコピーしました。"); }
    catch { toast("検索URLをコピーできませんでした。ブラウザーの共有機能をご利用ください。"); }
  };
  return <div className="wrap page-wrap">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "物件を探す" }]} />
    <div className="page-heading"><div><div className="kicker">FIND YOUR PLACE</div><h1>条件で、家と出会う</h1><p>写真から気軽に見つけても、条件からじっくり探してもOK。茨城県から全国の掲載情報へ。</p></div><Link go={go} to="/submit" className="button button-dark">家をのせる　→</Link></div>
    <SampleNote/>
    <div className="listing-layout">
      <aside className="filter-panel">
        <div className="filter-heading"><b>絞り込み検索{count > 0 && <span className="filter-count">（{count}件適用）</span>}</b><button onClick={() => setF({ ...emptyFilters })}>リセット</button></div>
        <Field label="問い合わせ受付状況"><select value={f.availability} onChange={(e) => put("availability", e.target.value)}>{AVAILABILITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
        <Field label="都道府県"><select value={f.prefecture} onChange={(e) => setF((old) => ({ ...old, prefecture: e.target.value, municipality: "" }))}><option value="">全国</option>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="市町村"><input list="municipality-options" value={f.municipality} onChange={(e) => put("municipality", e.target.value)} placeholder="例：笠間市"/><datalist id="municipality-options">{municipalityOptions.map((m) => <option key={m} value={m}/>)}</datalist></Field>
        <Field label="譲渡のかたち"><select value={f.category} onChange={(e) => put("category", e.target.value)}><option value="">すべて</option>{CATEGORIES.map((value) => <option key={value} value={value}>{CAT[value]}</option>)}</select></Field>
        <Field label="物件種別"><select value={f.type} onChange={(e) => put("type", e.target.value)}><option value="">すべて</option>{TYPE_OPTIONS.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="現況"><select value={f.occupancy} onChange={(e) => put("occupancy", e.target.value)}><option value="">すべて</option>{OCCUPANCY_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></Field>
        <Field label="間取り"><select value={f.floorPlan} onChange={(e) => put("floorPlan", e.target.value)}><option value="">指定しない</option>{FLOOR_PLAN_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></Field>
        <div className="filter-range"><Field label="価格（下限・円）"><input type="number" min="0" value={f.minPrice} onChange={(e) => put("minPrice", e.target.value)} placeholder="下限なし"/></Field><Field label="価格（上限・円）"><input type="number" min="0" value={f.maxPrice} onChange={(e) => put("maxPrice", e.target.value)} placeholder="上限なし"/></Field></div>
        <div className="filter-range"><Field label="土地面積（㎡以上）"><input type="number" min="0" value={f.minLand} onChange={(e) => put("minLand", e.target.value)} placeholder="下限なし"/></Field><Field label="土地面積（㎡以下）"><input type="number" min="0" value={f.maxLand} onChange={(e) => put("maxLand", e.target.value)} placeholder="上限なし"/></Field></div>
        <Field label="建物面積（㎡以上）"><input type="number" min="0" value={f.minBuilding} onChange={(e) => put("minBuilding", e.target.value)} placeholder="下限なし"/></Field>
        <div className="filter-range"><Field label="築年（西暦・下限）"><input type="number" min="1868" max="2100" value={f.minBuiltYear} onChange={(e) => put("minBuiltYear", e.target.value)} placeholder="例：1970"/></Field><Field label="築年（西暦・上限）"><input type="number" min="1868" max="2100" value={f.maxBuiltYear} onChange={(e) => put("maxBuiltYear", e.target.value)} placeholder="例：1990"/></Field></div>
        <Field label="築年数"><select value={f.minBuiltYear && !f.maxBuiltYear ? String(new Date().getFullYear() - Number(f.minBuiltYear)) : ""} onChange={(e) => setF((old) => ({ ...old, minBuiltYear: e.target.value ? String(new Date().getFullYear() - Number(e.target.value)) : "", maxBuiltYear: "" }))}><option value="">指定しない</option>{[10, 20, 30, 40, 50].map((years) => <option key={years} value={years}>{years}年以内</option>)}</select></Field>
        <Field label="建物の状態"><select value={f.buildingState} onChange={(e) => put("buildingState", e.target.value)}><option value="">指定しない</option>{BUILDING_STATES.map((state) => <option key={state}>{state}</option>)}</select></Field>
        <label className="filter-check"><input type="checkbox" checked={f.hasPhoto === "1"} onChange={(e) => put("hasPhoto", e.target.checked ? "1" : "")}/>写真ありのみ</label>
        <label className="filter-check"><input type="checkbox" checked={f.parking === "1"} onChange={(e) => put("parking", e.target.checked ? "1" : "")}/>駐車場あり</label>
        {(f.minBuiltYear || f.maxBuiltYear) && <small className="note-hint">築年が不明な物件は、築年で絞り込むと表示されません。</small>}
        <Field label="掲載時期"><select value={f.postedWithin} onChange={(e) => put("postedWithin", e.target.value)}><option value="">指定しない</option><option value="7">掲載から7日以内</option><option value="30">掲載から30日以内</option><option value="90">掲載から90日以内</option></select></Field>
        <SpecialNoteTagPicker legend="特記事項タグ（すべて含む物件）" value={tagList(f.tags)} onChange={(tags) => put("tags", tags.join(","))} hint={false}/>
        <Field label="フリーワード"><input value={f.keyword} onChange={(e) => put("keyword", e.target.value)} placeholder="駅名・間取り・特徴など"/></Field>
        <button className="button button-outline button-full" onClick={saveSearch}>☆ この条件を保存</button>
        <div className="filter-legal">物件情報は掲載者による申告内容です。価格以外に税金・登記・修繕などの費用が発生する場合があります。</div>
      </aside>
      <div className="results">
        <div className="results-top"><b>{filtered.length}件</b><div className="results-controls"><button className="text-link" onClick={shareSearch}>検索URLをコピー</button><label>表示件数 <select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}><option value={12}>12件</option><option value={24}>24件</option><option value={48}>48件</option></select></label><label>並び順 <select value={f.sort} onChange={(e) => put("sort", e.target.value)}><option value="newest">新着順</option><option value="price-asc">価格が安い順</option><option value="price-desc">価格が高い順</option><option value="land-desc">土地が広い順</option><option value="views">閲覧数順</option></select></label></div></div>
        <MunicipalityMapEntry prefecture={f.prefecture} municipality={f.municipality} options={municipalityOptions} onSelect={(m) => put("municipality", m)}/>
        {filtered.length ? <><div className="card-grid">{pageRows.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</div>{totalPages > 1 && <nav className="pagination" aria-label="物件一覧のページ"><span>{currentPage} / {totalPages}ページ</span><button disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>前へ</button><button disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>次へ</button></nav>}</> : <div className="empty-state"><span>⌕</span><h2>条件に合う物件がありません</h2><p>条件を広げて、もう一度お試しください。</p></div>}
        {filtered.length > 0 && <div className="results-legal">表示価格は掲載者の希望です。所有者による費用負担の希望がある物件は、詳細ページに別項目として表示します。実際の条件や登記・修繕などの費用は当事者間でご確認ください。</div>}
      </div>
    </div>
  </div>;
}

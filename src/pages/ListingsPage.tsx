import { useEffect, useMemo, useState } from "react";
import { CAT, LISTED_STATUSES, PREFECTURES, SALE_ONLY } from "../domain/constants";
import type { Filters, Property } from "../domain/types";
import { activeFilterCount, applyFilters, BUILDING_STATES, emptyFilters, filtersFromSearch, SORT_OPTIONS, tagList } from "../domain/filters";
import { FEATURES, GROUP_TABS, KINDS, shortYen } from "../domain/rent";
import { Breadcrumbs, Field, Link, SampleNote } from "../components/ui";
import { ExploreTile, PropertyRow } from "../components/PropertyCard";
import { SpecialNoteTagPicker } from "../components/SpecialNoteTags";
import { municipalitiesFor } from "../domain/municipalities";
import { MunicipalityMapEntry } from "../components/MunicipalityMapEntry";

const OCCUPANCY_OPTIONS = ["空き家", "居住中", "賃貸中", "その他"];
const SALE_TYPES = ["戸建て", "古民家", "土地", "空き地", "マンション", "店舗", "倉庫", "その他"];
const typeOptions = (group: string) => {
  const kinds = group === "sale" ? [] : KINDS.filter((k) => k.group === "rent" && (!group || k.id === group));
  return [...new Set([...kinds.flatMap((k) => k.types), ...(group === "" || group === "sale" ? SALE_TYPES : [])])];
};
const RENT_MAX = [10000, 20000, 30000, 40000, 50000, 60000, 80000, 100000];
const SPACE_MAX = [3000, 5000, 10000, 20000, 30000];
const SALE_MAX = [0, 300000, 1000000, 3000000, 5000000, 10000000, 30000000];
const INITIAL_MAX = [0, 30000, 50000, 100000, 150000, 200000];
const WALK_MAX = [5, 10, 15, 20, 30];
const priceSteps = (group: string) => group === "space" ? SPACE_MAX : group === "sale" ? SALE_MAX : group ? RENT_MAX : [...RENT_MAX, 300000, 1000000, 3000000, 10000000];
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
  const [pageSize, setPageSize] = useState(24);
  const [view, setView] = useState<"board" | "grid">(() => { try { return localStorage.getItem("akimatch:view") === "board" ? "board" : "grid"; } catch { return "grid"; } });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const changeView = (value: "board" | "grid") => { setView(value); try { localStorage.setItem("akimatch:view", value); } catch { /* 保存できなくても表示は切り替える */ } };
  useEffect(() => setF(initial), [initial]);
  useEffect(() => setPage(1), [f, pageSize]);
  const put = (key: keyof Filters, value: string) => setF((old) => ({ ...old, [key]: value }));
  // 掲載中に加えて、掲載休止中・成約済みも一覧に出す（仕様書 v0.2 の 8-3・8-6）
  const filtered = useMemo(() => applyFilters(properties, f, (p) => LISTED_STATUSES.includes(p.status)), [properties, f]);
  const totalPages = Math.ceil(filtered.length / pageSize);
  const currentPage = Math.min(page, totalPages || 1);
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const count = activeFilterCount(f);
  const groupCounts = useMemo(() => Object.fromEntries(GROUP_TABS.map((tab) => [tab.id, applyFilters(properties, { ...f, group: tab.id, category: "" }, (p) => LISTED_STATUSES.includes(p.status)).length])), [properties, f]);
  const rentish = f.group !== "sale";
  const saleish = f.group === "sale" || f.group === "";
  const features = FEATURES.filter((feature) => !f.group || f.group === "sale" ? feature.for.includes(f.group === "sale" ? "free" : "rent") || !f.group : feature.for.includes(f.group));
  const selectedFeatures = tagList(f.features);
  const toggleFeature = (id: string) => put("features", (selectedFeatures.includes(id) ? selectedFeatures.filter((x) => x !== id) : [...selectedFeatures, id]).join(","));
  const pickGroup = (group: string) => setF((old) => ({ ...old, group, category: "", type: "", maxInitial: group === "sale" ? "" : old.maxInitial, noDepositKey: group === "sale" ? "" : old.noDepositKey, minPrice: "", maxPrice: "", sort: group === "sale" && ["initial-asc", "movein-asc"].includes(old.sort) ? "newest" : old.sort }));
  const priceWord = f.group === "sale" ? "価格" : f.group ? (KINDS.find((k) => k.id === f.group)?.priceLabel ?? "家賃") : "家賃・価格";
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
  return <div className="wrap page-wrap listings-page">
    <h1 className="visually-hidden">{f.group ? GROUP_TABS.find((t) => t.id === f.group)?.label : "物件"}を探す</h1>
    <div className="explore-search" role="search">
      <label className="explore-search-box"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M11 5a6 6 0 1 0 0 12a6 6 0 1 0 0-12zM16 16l4 4"/></svg><input type="search" value={f.keyword} onChange={(e) => put("keyword", e.target.value)} placeholder="駅名・市区町村・ペット相談可 など" aria-label="キーワードで探す"/></label>
    </div>
    <nav className="group-tabs" aria-label="種類">{GROUP_TABS.map((tab) => <button key={tab.id} type="button" className={f.group === tab.id ? "is-active" : ""} aria-pressed={f.group === tab.id} onClick={() => pickGroup(tab.id)}>{tab.label}<small>{groupCounts[tab.id] ?? 0}</small></button>)}</nav>
    <div className="quick-chips" aria-label="よく使う条件">
      {f.group !== "sale" && f.group !== "space" && <>
        {[20000, 30000, 50000].map((v) => <button key={v} type="button" className={f.maxPrice === String(v) ? "is-selected" : ""} onClick={() => put("maxPrice", f.maxPrice === String(v) ? "" : String(v))}>家賃{shortYen(v)}以下</button>)}
        <button type="button" className={f.noDepositKey ? "is-selected" : ""} onClick={() => put("noDepositKey", f.noDepositKey ? "" : "1")}>敷金・礼金0</button>
        <button type="button" className={f.maxInitial === "50000" ? "is-selected" : ""} onClick={() => put("maxInitial", f.maxInitial === "50000" ? "" : "50000")}>初期費用5万円以下</button>
        <button type="button" className={selectedFeatures.includes("pet-ok") ? "is-selected" : ""} onClick={() => toggleFeature("pet-ok")}>ペット相談可</button>
        <button type="button" className={selectedFeatures.includes("no-guarantor") ? "is-selected" : ""} onClick={() => toggleFeature("no-guarantor")}>保証人不要</button>
      </>}
      {f.group === "sale" && <>
        <button type="button" className={f.maxPrice === "0" ? "is-selected" : ""} onClick={() => put("maxPrice", f.maxPrice === "0" ? "" : "0")}>0円物件</button>
        {[1000000, 3000000].map((v) => <button key={v} type="button" className={f.maxPrice === String(v) ? "is-selected" : ""} onClick={() => put("maxPrice", f.maxPrice === String(v) ? "" : String(v))}>{shortYen(v)}以下</button>)}
      </>}
      <button type="button" className={f.maxWalk === "10" ? "is-selected" : ""} onClick={() => put("maxWalk", f.maxWalk === "10" ? "" : "10")}>駅徒歩10分以内</button>
      <button type="button" className={f.hasPhoto ? "is-selected" : ""} onClick={() => put("hasPhoto", f.hasPhoto ? "" : "1")}>写真あり</button>
    </div>
    <div className="listing-layout">
      <button type="button" className="filter-toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>⚲ 絞り込み{count > 0 ? `（${count}）` : ""}<span>{filtersOpen ? "閉じる ▲" : "開く ▼"}</span></button>
      <aside className={"filter-panel" + (filtersOpen ? " is-open" : "")}>
        <div className="filter-heading"><b>絞り込み{count > 0 && <span className="filter-count">（{count}件適用）</span>}</b><button onClick={() => setF({ ...emptyFilters, group: f.group })}>リセット</button></div>
        <Field label="フリーワード"><input value={f.keyword} onChange={(e) => put("keyword", e.target.value)} placeholder="駅名・間取り・特徴など"/></Field>
        <Field label="都道府県"><select value={f.prefecture} onChange={(e) => setF((old) => ({ ...old, prefecture: e.target.value, municipality: "" }))}><option value="">全国</option>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="市区町村"><input list="municipality-options" value={f.municipality} onChange={(e) => put("municipality", e.target.value)} placeholder="例：水戸市"/><datalist id="municipality-options">{municipalityOptions.map((m) => <option key={m} value={m}/>)}</datalist></Field>
        <div className="filter-range">
          <Field label={`${priceWord}（下限）`}><select value={f.minPrice} onChange={(e) => put("minPrice", e.target.value)}><option value="">下限なし</option>{priceSteps(f.group).filter((v) => v > 0).map((v) => <option key={v} value={v}>{shortYen(v)}</option>)}</select></Field>
          <Field label={`${priceWord}（上限）`}><select value={f.maxPrice} onChange={(e) => put("maxPrice", e.target.value)}><option value="">上限なし</option>{priceSteps(f.group).map((v) => <option key={v} value={v}>{v === 0 ? "0円のみ" : shortYen(v) + "以下"}</option>)}</select></Field>
        </div>
        {rentish && <>
          <Field label="初期費用（敷金・礼金・その他）"><select value={f.maxInitial} onChange={(e) => put("maxInitial", e.target.value)}><option value="">指定しない</option>{INITIAL_MAX.map((v) => <option key={v} value={v}>{v === 0 ? "0円のみ" : shortYen(v) + "以下"}</option>)}</select></Field>
          <label className="filter-check"><input type="checkbox" checked={f.noDepositKey === "1"} onChange={(e) => put("noDepositKey", e.target.checked ? "1" : "")}/>敷金・礼金なし</label>
        </>}
        <Field label="駅・バス停から"><select value={f.maxWalk} onChange={(e) => put("maxWalk", e.target.value)}><option value="">指定しない</option>{WALK_MAX.map((v) => <option key={v} value={v}>徒歩{v}分以内</option>)}</select></Field>
        <Field label="種別"><select value={f.type} onChange={(e) => put("type", e.target.value)}><option value="">すべて</option>{typeOptions(f.group).map((t) => <option key={t}>{t}</option>)}</select></Field>
        {f.group !== "space" && <Field label="間取り"><select value={f.floorPlan} onChange={(e) => put("floorPlan", e.target.value)}><option value="">指定しない</option>{FLOOR_PLAN_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></Field>}
        <div className="filter-range"><Field label="広さ（㎡以上）"><input type="number" min="0" value={f.minBuilding} onChange={(e) => put("minBuilding", e.target.value)} placeholder="下限なし"/></Field>
          <Field label="築年数"><select value={f.minBuiltYear && !f.maxBuiltYear ? String(new Date().getFullYear() - Number(f.minBuiltYear)) : ""} onChange={(e) => setF((old) => ({ ...old, minBuiltYear: e.target.value ? String(new Date().getFullYear() - Number(e.target.value)) : "", maxBuiltYear: "" }))}><option value="">指定しない</option>{[10, 20, 30, 40].map((y) => <option key={y} value={y}>築{y}年以内</option>)}</select></Field></div>
        {(f.minBuiltYear || f.maxBuiltYear) && <small className="note-hint">築年が不明な物件は、築年で絞り込むと表示されません。</small>}
        {features.length > 0 && <fieldset className="filter-features"><legend>こだわり条件（すべて満たす）</legend>{features.map((feature) => <label key={feature.id} className="filter-check"><input type="checkbox" checked={selectedFeatures.includes(feature.id)} onChange={() => toggleFeature(feature.id)}/>{feature.label}</label>)}</fieldset>}
        <label className="filter-check"><input type="checkbox" checked={f.hasPhoto === "1"} onChange={(e) => put("hasPhoto", e.target.checked ? "1" : "")}/>写真ありのみ</label>
        <label className="filter-check"><input type="checkbox" checked={f.parking === "1"} onChange={(e) => put("parking", e.target.checked ? "1" : "")}/>駐車場あり</label>
        <Field label="投稿日"><select value={f.postedWithin} onChange={(e) => put("postedWithin", e.target.value)}><option value="">指定しない</option><option value="1">今日・昨日</option><option value="7">7日以内</option><option value="30">30日以内</option></select></Field>
        <Field label="問い合わせ受付状況"><select value={f.availability} onChange={(e) => put("availability", e.target.value)}>{AVAILABILITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
        {saleish && <details className="filter-more" open={Boolean(f.category || f.occupancy || f.minLand || f.maxLand || f.buildingState || f.tags)}>
          <summary>売買・譲渡の詳しい条件</summary>
          <Field label="譲渡のかたち"><select value={f.category} onChange={(e) => put("category", e.target.value)}><option value="">すべて</option>{SALE_ONLY.map((value) => <option key={value} value={value}>{CAT[value]}</option>)}</select></Field>
          <Field label="現況"><select value={f.occupancy} onChange={(e) => put("occupancy", e.target.value)}><option value="">すべて</option>{OCCUPANCY_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></Field>
          <div className="filter-range"><Field label="土地（㎡以上）"><input type="number" min="0" value={f.minLand} onChange={(e) => put("minLand", e.target.value)} placeholder="下限なし"/></Field><Field label="土地（㎡以下）"><input type="number" min="0" value={f.maxLand} onChange={(e) => put("maxLand", e.target.value)} placeholder="上限なし"/></Field></div>
          <Field label="建物の状態"><select value={f.buildingState} onChange={(e) => put("buildingState", e.target.value)}><option value="">指定しない</option>{BUILDING_STATES.map((state) => <option key={state}>{state}</option>)}</select></Field>
          <SpecialNoteTagPicker legend="特記事項タグ（すべて含む物件）" value={tagList(f.tags)} onChange={(tags) => put("tags", tags.join(","))} hint={false}/>
        </details>}
        <button className="button button-outline button-full" onClick={saveSearch}>☆ この条件を保存</button>
        <button className="button button-dark button-full filter-apply" onClick={() => { setFiltersOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}>{filtered.length}件を見る</button>
        <div className="filter-legal">物件情報は投稿者の申告です。家賃・価格以外に、保証会社・火災保険・税金・登記などの費用がかかる場合があります。</div>
      </aside>
      <div className="results">
        <div className="results-top"><b>{filtered.length}件</b><div className="results-controls">
          <label>並び順 <select value={f.sort} onChange={(e) => put("sort", e.target.value)} aria-label="並び順">{SORT_OPTIONS.filter((o) => rentish || !["initial-asc", "movein-asc"].includes(o.value)).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          <span className="view-switch" role="group" aria-label="表示">
            <button type="button" className={view === "grid" ? "is-active" : ""} aria-pressed={view === "grid"} onClick={() => changeView("grid")} aria-label="写真で並べる"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg>写真</button>
            <button type="button" className={view === "board" ? "is-active" : ""} aria-pressed={view === "board"} onClick={() => changeView("board")} aria-label="リストで並べる"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>リスト</button>
          </span>
          <label>表示件数 <select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}><option value={24}>24件</option><option value={48}>48件</option><option value={96}>96件</option></select></label>
          <button className="text-link" onClick={shareSearch}>検索URLをコピー</button>
        </div></div>
        {filtered.length ? <>{view === "board"
          ? <ul className="board-list">{pageRows.map((p) => <PropertyRow key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</ul>
          : <ul className="explore-grid">{pageRows.map((p) => <ExploreTile key={p.id} property={p} go={go}/>)}</ul>}
          {totalPages > 1 && <nav className="pagination" aria-label="物件一覧のページ"><span>{currentPage} / {totalPages}ページ</span><button className="button button-outline" disabled={currentPage <= 1} onClick={() => { setPage(currentPage - 1); window.scrollTo({ top: 0 }); }}>← 前へ</button><button className="button button-outline" disabled={currentPage >= totalPages} onClick={() => { setPage(currentPage + 1); window.scrollTo({ top: 0 }); }}>次へ →</button></nav>}</>
          : <div className="empty-state"><b>条件に合う投稿はまだありません。</b><p>条件をいくつか外すか、新着を保存した条件でお知らせを待ってください。</p><button className="button button-outline" onClick={() => setF({ ...emptyFilters, group: f.group })}>条件をリセット</button></div>}
        <MunicipalityMapEntry prefecture={f.prefecture} municipality={f.municipality} options={municipalityOptions} onSelect={(m) => put("municipality", m)}/>
        {filtered.length > 0 && <div className="results-legal">表示している金額は投稿者の申告です。初期費用は敷金・礼金・その他の合計で、保証会社・火災保険・仲介手数料などが別にかかることがあります。契約前に必ず確認してください。</div>}
      </div>
    </div>
  </div>;
}

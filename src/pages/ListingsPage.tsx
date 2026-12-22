import { LuChevronDown, LuX, LuChevronUp, LuLayoutGrid, LuList, LuSlidersHorizontal } from "react-icons/lu";
import { useEffect, useMemo, useRef, useState } from "react";
import { CAT, LISTED_STATUSES, PREFECTURES, SALE_ONLY } from "../domain/constants";
import type { Filters, Property } from "../domain/types";
import { activeFilterCount, applyFilters, BUILDING_STATES, emptyFilters, filtersFromSearch, MAIN_SORTS, relaxSuggestions, SORT_OPTIONS, tagList } from "../domain/filters";
import { FEATURES, GROUP_TABS, KINDS, shortYen } from "../domain/rent";
import { Breadcrumbs, Field, Link, SampleNote } from "../components/ui";
import { PropertyCard, PropertyRow } from "../components/PropertyCard";
import { SpecialNoteTagPicker } from "../components/SpecialNoteTags";
import { municipalitiesFor } from "../domain/municipalities";
import { MunicipalityMapEntry } from "../components/MunicipalityMapEntry";
import { SaveSearchButton, SavedSearchShortcuts } from "../components/SavedSearches";
import { findSaved, newSince, type SavedSearch } from "../domain/savedSearch";
import { ONLY_GROUP, RENT_HOME_TYPES, RENT_ONLY_MODE, SALE_ONLY_MODE, shownFeatures } from "../domain/scope";
import { LEASE_NOTE, LEASE_TEXT, LEASE_TYPES } from "../domain/lease";

const OCCUPANCY_OPTIONS = ["空き家", "居住中", "賃貸中", "その他"];
const SALE_TYPES = ["戸建て", "古民家", "土地", "空き地", "マンション", "店舗", "倉庫", "その他"];
const typeOptions = (group: string) => {
  if (RENT_ONLY_MODE) return RENT_HOME_TYPES;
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

/** 空き家の一戸建てを借りるときに使う、建物の条件 */
const HOME_CHIPS = [
  { label: "残置物あり", kind: "tag", value: "leftover-items" }, { label: "修繕必要", kind: "repair", value: "1" }, { label: "DIY向け", kind: "tag", value: "for-diy" },
] as const;
type AkiyaChip = { label: string; kind: "category" | "tag" | "repair"; value: string };
/** 仕様書 v0.4「空き家特化検索」：押すだけで絞り込める条件。 */
const AKIYA_CHIPS: AkiyaChip[] = [
  { label: "0円物件", kind: "category", value: "free" }, { label: "有償譲渡", kind: "category", value: "owner-pays" }, { label: "通常売買", kind: "category", value: "paid-transfer" },
  { label: "残置物あり", kind: "tag", value: "leftover-items" }, { label: "修繕必要", kind: "repair", value: "1" }, { label: "再建築不可", kind: "tag", value: "no-rebuild" },
  { label: "DIY向け", kind: "tag", value: "for-diy" }, { label: "相続物件", kind: "tag", value: "inheritance" }, { label: "即時引き渡し", kind: "tag", value: "immediate" },
];

export function ListingsPage({ go, search, properties, favorites, toggleFavorite, savedSearches, setSavedSearches, toast }: {
  go: (to: string) => void; search: string; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void;
  savedSearches: SavedSearch[]; setSavedSearches: (values: SavedSearch[]) => void; toast: (value: string) => void;
}) {
  // 扱う種類が1つだけのときは、種類の指定がなくても（ほかの種類でも）その種類として探す
  const initial = useMemo(() => { const parsed = filtersFromSearch(search); return ONLY_GROUP ? { ...parsed, group: ONLY_GROUP } : parsed; }, [search]);
  const [f, setF] = useState<Filters>(initial);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);
  const [view, setView] = useState<"board" | "cards">(() => { try { return localStorage.getItem("akimatch:view") === "cards" ? "cards" : "board"; } catch { return "board"; } });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const changeView = (value: "board" | "cards") => { setView(value); try { localStorage.setItem("akimatch:view", value); } catch { /* 保存できなくても表示は切り替える */ } };
  useEffect(() => setF(initial), [initial]);
  useEffect(() => setPage(1), [f, pageSize]);
  const put = (key: keyof Filters, value: string) => setF((old) => ({ ...old, [key]: value }));
  // 掲載中に加えて、掲載休止中・成約済みも一覧に出す（仕様書 v0.2 の 8-3・8-6）
  const filtered = useMemo(() => applyFilters(properties, f, (p) => LISTED_STATUSES.includes(p.status)), [properties, f]);
  const totalPages = Math.ceil(filtered.length / pageSize);
  const currentPage = Math.min(page, totalPages || 1);
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const count = activeFilterCount(f);
  const suggestions = useMemo(() => filtered.length ? [] : relaxSuggestions(properties, f, (p) => LISTED_STATUSES.includes(p.status)), [filtered.length, properties, f]);
  const groupCounts = useMemo(() => Object.fromEntries(GROUP_TABS.map((tab) => [tab.id, applyFilters(properties, { ...f, group: tab.id, category: "" }, (p) => LISTED_STATUSES.includes(p.status)).length])), [properties, f]);
  const rentish = f.group !== "sale";
  const saleish = f.group === "sale" || f.group === "";
  const features = RENT_ONLY_MODE ? shownFeatures("rent") : FEATURES.filter((feature) => !f.group || f.group === "sale" ? feature.for.includes(f.group === "sale" ? "free" : "rent") || !f.group : feature.for.includes(f.group));
  const selectedFeatures = tagList(f.features);
  const toggleFeature = (id: string) => put("features", (selectedFeatures.includes(id) ? selectedFeatures.filter((x) => x !== id) : [...selectedFeatures, id]).join(","));
  const pickGroup = (group: string) => setF((old) => ({ ...old, group, category: "", type: "", maxInitial: group === "sale" ? "" : old.maxInitial, noDepositKey: group === "sale" ? "" : old.noDepositKey, minPrice: "", maxPrice: "", sort: group === "sale" && ["initial-asc", "movein-asc"].includes(old.sort) ? "newest" : old.sort }));
  const chipOn = (chip: AkiyaChip) => chip.kind === "category" ? f.category === chip.value : chip.kind === "tag" ? tagList(f.tags).includes(chip.value) : f.repair === "1";
  const toggleChip = (chip: AkiyaChip) => {
    const on = chipOn(chip);
    if (chip.kind === "category") setF((old) => ({ ...old, group: old.group || "sale", category: on ? "" : chip.value }));
    else if (chip.kind === "tag") { const tags = tagList(f.tags); put("tags", (on ? tags.filter((t) => t !== chip.value) : [...tags, chip.value]).join(",")); }
    else put("repair", on ? "" : "1");
  };
  const priceWord = f.group === "sale" ? "価格" : f.group ? (KINDS.find((k) => k.id === f.group)?.priceLabel ?? "家賃") : "家賃・価格";
  const municipalityOptions = useMemo(() => municipalitiesFor(f.prefecture, properties.filter((p) => p.status === "public" && (!f.prefecture || p.prefecture === f.prefecture)).map((p) => p.municipality)), [properties, f.prefecture]);
  const searchQuery = () => {
    const params = new URLSearchParams();
    (Object.keys(f) as (keyof Filters)[]).forEach((key) => {
      if (f[key] !== emptyFilters[key] && !(ONLY_GROUP && key === "group")) params.set(key, f[key]);
    });
    const query = params.toString();
    return query ? "?" + query : "";
  };
  const isListed = (p: Property) => LISTED_STATUSES.includes(p.status);
  // 保存した条件から開いたとき：前回から増えた物件の数を一度だけ知らせ、「前回見た日時」を今にする
  const [arrival, setArrival] = useState<{ name: string; count: number } | null>(null);
  const markedFor = useRef("");
  useEffect(() => {
    const saved = findSaved(savedSearches, search || "?");
    if (!saved || !search || !properties.length || markedFor.current === saved.id + search) return;
    markedFor.current = saved.id + search;
    const fresh = newSince(applyFilters(properties, filtersFromSearch(saved.query), isListed), saved).length;
    setArrival(fresh ? { name: saved.name, count: fresh } : null);
    setSavedSearches(savedSearches.map((item) => item.id === saved.id ? { ...item, seenAt: new Date().toISOString() } : item));
  }, [search, properties.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const shareSearch = async () => {
    const url = window.location.origin + "/listings" + searchQuery();
    try { await navigator.clipboard.writeText(url); toast("検索URLをコピーしました。"); }
    catch { toast("検索URLをコピーできませんでした。ブラウザーの共有機能をご利用ください。"); }
  };
  return <div className="wrap page-wrap listings-page">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "探す" }]} />
    <div className="page-heading"><div><h1>{RENT_ONLY_MODE ? "貸家を探す" : SALE_ONLY_MODE ? "家・土地を探す" : f.group ? GROUP_TABS.find((t) => t.id === f.group)?.label + "を探す" : "家・部屋・土地を探す"}</h1><p>条件で絞り込んで、一覧で見比べる。{f.group === "sale" ? "再建築や上下水道などの確認状況でも絞り込めます。" : RENT_ONLY_MODE ? "契約の種類・DIYの可否・建物の状態でも絞り込めます。" : f.group ? "家賃・初期費用・駅からの距離でも絞り込めます。" : ""}<button type="button" className="text-link" onClick={() => go("/discover")}>1件ずつ見るなら「出会う」</button></p></div><Link go={go} to="/submit" className="button button-dark">掲載する</Link></div>
    {RENT_ONLY_MODE
      ? <nav className="group-tabs" aria-label="契約の種類">{[{ id: "", label: "すべて" }, ...LEASE_TYPES].map((tab) => { const n = applyFilters(properties, { ...f, leaseType: tab.id }, isListed).length; return <button key={tab.id} type="button" className={f.leaseType === tab.id ? "is-active" : ""} aria-pressed={f.leaseType === tab.id} onClick={() => put("leaseType", tab.id)}>{tab.label}<small>{n}</small></button>; })}</nav>
      : SALE_ONLY_MODE
      ? <nav className="group-tabs" aria-label="譲渡のかたち">{[{ id: "", label: "すべて" }, ...SALE_ONLY.map((id) => ({ id, label: CAT[id] }))].map((tab) => { const n = applyFilters(properties, { ...f, category: tab.id }, isListed).length; return <button key={tab.id} type="button" className={f.category === tab.id ? "is-active" : ""} aria-pressed={f.category === tab.id} onClick={() => put("category", tab.id)}>{tab.label}<small>{n}</small></button>; })}</nav>
      : <nav className="group-tabs" aria-label="種類">{GROUP_TABS.map((tab) => <button key={tab.id} type="button" className={f.group === tab.id ? "is-active" : ""} aria-pressed={f.group === tab.id} onClick={() => pickGroup(tab.id)}>{tab.label}<small>{groupCounts[tab.id] ?? 0}</small></button>)}</nav>}
    {RENT_ONLY_MODE && <details className="filter-more lease-help"><summary>定期借家と普通借家のちがい</summary>
      <dl>{LEASE_TYPES.map((type) => <div key={type.id}><dt>{type.label}</dt><dd>{LEASE_TEXT[type.id].summary}{LEASE_TEXT[type.id].points[0]}</dd></div>)}</dl><p className="lease-note">{LEASE_NOTE}</p></details>}
    <div className="quick-chips" aria-label="よく使う条件">
      {RENT_ONLY_MODE && ["diy-ok", "farming-ok"].map((id) => <button key={id} type="button" className={selectedFeatures.includes(id) ? "is-selected" : ""} onClick={() => toggleFeature(id)}>{FEATURES.find((x) => x.id === id)?.label}</button>)}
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
      {!RENT_ONLY_MODE && <button type="button" className={f.maxWalk === "10" ? "is-selected" : ""} onClick={() => put("maxWalk", f.maxWalk === "10" ? "" : "10")}>駅徒歩10分以内</button>}
      {RENT_ONLY_MODE && <button type="button" className={f.parking ? "is-selected" : ""} onClick={() => put("parking", f.parking ? "" : "1")}>駐車場あり</button>}
      <button type="button" className={f.hasPhoto ? "is-selected" : ""} onClick={() => put("hasPhoto", f.hasPhoto ? "" : "1")}>写真あり</button>
    </div>
    <SampleNote/>
    <div className="listing-layout">
      <button type="button" className="filter-toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}><LuSlidersHorizontal className="icon" aria-hidden="true"/>絞り込み{count > 0 ? `（${count}）` : ""}<span>{filtersOpen ? <>閉じる<LuChevronUp className="icon" aria-hidden="true"/></> : <>開く<LuChevronDown className="icon" aria-hidden="true"/></>}</span></button>
      <aside className={"filter-panel" + (filtersOpen ? " is-open" : "")}>
        <SavedSearchShortcuts searches={savedSearches} properties={properties} isListed={isListed} go={go} current={searchQuery() || "?"}/>
        <div className="filter-heading"><b>絞り込み{count > 0 && <span className="filter-count">（{count}件適用）</span>}</b><button onClick={() => setF({ ...emptyFilters, group: f.group })}>リセット</button></div>
        <Field label="フリーワード"><input value={f.keyword} onChange={(e) => put("keyword", e.target.value)} placeholder={RENT_ONLY_MODE ? "地名・間取り・特徴など" : "駅名・間取り・特徴など"}/></Field>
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
        {(saleish || RENT_ONLY_MODE) && <fieldset className="akiya-filters">
          <legend>{RENT_ONLY_MODE ? "建物の状態で探す" : SALE_ONLY_MODE ? "家・土地の条件で探す" : "空き家の条件で探す"}</legend>
          <div className="akiya-chips">{(RENT_ONLY_MODE ? HOME_CHIPS as readonly AkiyaChip[] : AKIYA_CHIPS).map((chip) => { const on = chipOn(chip); return <button type="button" key={chip.label} className={"choice-chip" + (on ? " is-on" : "")} aria-pressed={on} onClick={() => toggleChip(chip)}>{chip.label}</button>; })}</div>
          <div className="akiya-checks">
            <label className="filter-check"><input type="checkbox" checked={f.noLeak === "1"} onChange={(e) => put("noLeak", e.target.checked ? "1" : "")}/>雨漏りなし</label>
            <label className="filter-check"><input type="checkbox" checked={f.noTermite === "1"} onChange={(e) => put("noTermite", e.target.checked ? "1" : "")}/>シロアリ被害なし</label>
            <label className="filter-check"><input type="checkbox" checked={f.plumbingOk === "1"} onChange={(e) => put("plumbingOk", e.target.checked ? "1" : "")}/>水回りが使える</label>
          </div>
          {RENT_ONLY_MODE && <><Field label="建物の状態"><select value={f.buildingState} onChange={(e) => put("buildingState", e.target.value)}><option value="">指定しない</option>{BUILDING_STATES.filter((state) => !state.startsWith("解体")).map((state) => <option key={state} value={state}>{state === "不明" ? "わからない" : state}</option>)}</select></Field>
          <Field label="土地（㎡以上）"><input type="number" min="0" value={f.minLand} onChange={(e) => put("minLand", e.target.value)} placeholder="下限なし"/></Field></>}
          <small className="note-hint">「わからない」と回答された物件は、状態の条件で絞り込むと表示されません。</small>
        </fieldset>}
        {saleish && <details className="filter-more" open={Boolean(f.category || f.occupancy || f.minLand || f.maxLand || f.buildingState || f.tags)}>
          <summary>売買・譲渡の詳しい条件</summary>
          <Field label="譲渡のかたち"><select value={f.category} onChange={(e) => put("category", e.target.value)}><option value="">すべて</option>{SALE_ONLY.map((value) => <option key={value} value={value}>{CAT[value]}</option>)}</select></Field>
          <Field label="現況"><select value={f.occupancy} onChange={(e) => put("occupancy", e.target.value)}><option value="">すべて</option>{OCCUPANCY_OPTIONS.map((o) => <option key={o}>{o}</option>)}</select></Field>
          <div className="filter-range"><Field label="土地（㎡以上）"><input type="number" min="0" value={f.minLand} onChange={(e) => put("minLand", e.target.value)} placeholder="下限なし"/></Field><Field label="土地（㎡以下）"><input type="number" min="0" value={f.maxLand} onChange={(e) => put("maxLand", e.target.value)} placeholder="上限なし"/></Field></div>
          <Field label="建物の状態"><select value={f.buildingState} onChange={(e) => put("buildingState", e.target.value)}><option value="">指定しない</option>{BUILDING_STATES.map((state) => <option key={state} value={state}>{state === "不明" ? "わからない" : state}</option>)}</select></Field>
          <SpecialNoteTagPicker legend="問題点・特徴タグ（すべて含む物件）" value={tagList(f.tags)} onChange={(tags) => put("tags", tags.join(","))} hint={false}/>
        </details>}
        <button className="button button-dark button-full filter-apply" onClick={() => { setFiltersOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}>{filtered.length}件を見る</button>
        <div className="filter-legal">{RENT_ONLY_MODE ? "物件情報は投稿者の申告です。家賃のほかに、保証会社・火災保険・修繕・片付けなどの費用がかかる場合があります。" : SALE_ONLY_MODE ? "物件情報は投稿者の申告です。価格のほかに、登記・税金・仲介手数料・修繕などの費用がかかる場合があります。" : "物件情報は投稿者の申告です。家賃・価格以外に、保証会社・火災保険・税金・登記などの費用がかかる場合があります。"}</div>
      </aside>
      <div className="results">
        {arrival && <div className="arrival-note" role="status"><span>「{arrival.name}」に、前回から <b>新着{arrival.count}件</b></span>{f.sort !== "newest" && <button type="button" className="text-link" onClick={() => put("sort", "newest")}>新しい順にする</button>}<button type="button" className="icon-button" aria-label="閉じる" title="閉じる" onClick={() => setArrival(null)}><LuX className="icon" aria-hidden="true"/></button></div>}
        <div className="results-top"><b>{filtered.length}件</b><div className="results-controls">
          <SaveSearchButton className="is-compact" query={searchQuery() || "?"} searches={savedSearches} setSearches={setSavedSearches} toast={toast}/>
          <label>並び順 <select value={f.sort} onChange={(e) => put("sort", e.target.value)} aria-label="並び順">{SORT_OPTIONS.filter((o) => MAIN_SORTS.includes(o.value) || o.value === f.sort || (o.value === "initial-asc" && Boolean(f.group) && f.group !== "sale")).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
          <span className="view-switch" role="group" aria-label="表示">
            <button type="button" className={view === "board" ? "is-active" : ""} aria-pressed={view === "board"} onClick={() => changeView("board")}><LuList className="icon" aria-hidden="true"/>リスト</button>
            <button type="button" className={view === "cards" ? "is-active" : ""} aria-pressed={view === "cards"} onClick={() => changeView("cards")}><LuLayoutGrid className="icon" aria-hidden="true"/>カード</button>
          </span>
          <label>表示件数 <select value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}><option value={24}>24件</option><option value={48}>48件</option><option value={96}>96件</option></select></label>
          <button className="text-link" onClick={shareSearch}>検索URLをコピー</button>
        </div></div>
        <MunicipalityMapEntry prefecture={f.prefecture} municipality={f.municipality} options={municipalityOptions} onSelect={(m) => put("municipality", m)}/>
        {filtered.length ? <>{view === "board"
          ? <ul className="board-list">{pageRows.map((p) => <PropertyRow key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</ul>
          : <div className="card-grid">{pageRows.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</div>}
          {totalPages > 1 && <nav className="pagination" aria-label="物件一覧のページ"><span>{currentPage} / {totalPages}ページ</span><button className="button button-outline" disabled={currentPage <= 1} onClick={() => { setPage(currentPage - 1); window.scrollTo({ top: 0 }); }}>前へ</button><button className="button button-outline" disabled={currentPage >= totalPages} onClick={() => { setPage(currentPage + 1); window.scrollTo({ top: 0 }); }}>次へ</button></nav>}</>
          : <div className="empty-suggest" role="status">
            <h2>条件に合う物件がありません</h2>
            {suggestions.length ? <><p>条件を1つ外すと、次の件数が見つかります。</p>
              <ul>{suggestions.map((item) => <li key={item.key}><button type="button" onClick={() => setF((old) => ({ ...old, [item.key]: emptyFilters[item.key], ...(item.key === "minBuiltYear" || item.key === "maxBuiltYear" ? { minBuiltYear: "", maxBuiltYear: "" } : {}), ...(item.key === "group" ? { category: "" } : {}) }))}>「{item.label}」を外す<small>{item.count}件</small></button></li>)}</ul></>
              : <p>まだ掲載がありません。条件を保存しておくと、マイページで新しい掲載を確かめられます。</p>}
            <div className="button-row"><button className="button button-outline" onClick={() => setF({ ...emptyFilters, group: f.group })}>条件をすべてリセット</button><SaveSearchButton className="is-inline" query={searchQuery() || "?"} searches={savedSearches} setSearches={setSavedSearches} toast={toast}/></div>
          </div>}
        {filtered.length > 0 && <div className="results-legal">{RENT_ONLY_MODE ? "表示している金額と契約の種類は投稿者の申告です。初期費用は敷金・礼金・その他の合計で、保証会社・火災保険などが別にかかることがあります。契約の前に、書面で必ず確認してください。" : SALE_ONLY_MODE ? "表示している金額は投稿者の申告です。価格のほかに、登記・税金・仲介手数料などの費用がかかることがあります。取引の前に必ず確認してください。" : "表示している金額は投稿者の申告です。初期費用は敷金・礼金・その他の合計で、保証会社・火災保険・仲介手数料などが別にかかることがあります。契約前に必ず確認してください。"}</div>}
      </div>
    </div>
  </div>;
}

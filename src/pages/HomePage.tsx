import { LuCalendarClock, LuSprout, LuCalendarDays, LuCamera, LuDroplets, LuHammer, LuLandPlot, LuShowerHead, LuTrees, LuChevronDown, LuChevronUp, LuCoins, LuGift, LuHandCoins, LuHouse, LuKeyRound, LuLayers, LuPawPrint, LuPlus, LuSearch, LuSquareParking, LuTrainFront, LuUserCheck, LuUsers, LuWallet } from "react-icons/lu";
import type { IconType } from "react-icons";
import { GROUP_TABS, shortYen } from "../domain/rent";
import { AreaLinks } from "./AreaPage";
import { useState, type FormEvent } from "react";
import { CAT, LISTED_STATUSES, PREFECTURES, SALE_ONLY } from "../domain/constants";
import { ONLY_GROUP, RENT_ONLY_MODE, SALE_ONLY_MODE, SITE_TAGLINE } from "../domain/scope";
import { LEASE_TYPES } from "../domain/lease";
import { applyFilters, emptyFilters } from "../domain/filters";
import type { Property } from "../domain/types";
import { LegalNotice, Link, SampleNote } from "../components/ui";
import { PropertyRow } from "../components/PropertyCard";

const ALL_STORIES: { mark: IconType; label: string; query: Record<string, string> }[] = [
  { mark: LuKeyRound, label: "賃貸", query: { group: "rent" } },
  { mark: LuUsers, label: "シェアハウス", query: { group: "share" } },
  { mark: LuCalendarDays, label: "短期賃貸", query: { group: "short-term" } },
  { mark: LuSquareParking, label: "駐車場・倉庫", query: { group: "space" } },
  { mark: LuGift, label: "0円物件", query: { group: "sale", maxPrice: "0" } },
  { mark: LuWallet, label: "敷金・礼金0", query: { noDepositKey: "1" } },
  { mark: LuPawPrint, label: "ペット相談可", query: { features: "pet-ok" } },
  { mark: LuCoins, label: "家賃3万円以下", query: { group: "rent", maxPrice: "30000" } },
];
/** 売買・譲渡だけを扱っているときの「よく探される条件」 */
const SALE_STORIES: { mark: IconType; label: string; query: Record<string, string> }[] = [
  { mark: LuGift, label: "0円の家", query: { maxPrice: "0" } },
  { mark: LuCoins, label: "100万円以下", query: { maxPrice: "1000000" } },
  { mark: LuWallet, label: "300万円以下", query: { maxPrice: "3000000" } },
  { mark: LuHouse, label: "すぐ住める", query: { buildingState: "すぐ住める" } },
  { mark: LuTrees, label: "古民家", query: { type: "古民家" } },
  { mark: LuLandPlot, label: "土地", query: { type: "土地" } },
  { mark: LuSquareParking, label: "駐車場あり", query: { parking: "1" } },
  { mark: LuCamera, label: "写真あり", query: { hasPhoto: "1" } },
];
const SALE_MORE: { mark: IconType; label: string; query: Record<string, string> }[] = [
  { mark: LuGift, label: "無償譲渡", query: { category: "free" } },
  { mark: LuHandCoins, label: "有償譲渡", query: { category: "owner-pays" } },
  { mark: LuHouse, label: "通常売買", query: { category: "paid-transfer" } },
  { mark: LuDroplets, label: "雨漏りなし", query: { noLeak: "1" } },
  { mark: LuShowerHead, label: "水回りが使える", query: { plumbingOk: "1" } },
  { mark: LuHammer, label: "修繕が必要な家", query: { repair: "1" } },
];
/** 空き家の一戸建てを貸す掲示板の「よく探される条件」 */
const RENT_STORIES: { mark: IconType; label: string; query: Record<string, string> }[] = [
  { mark: LuHammer, label: "DIY可", query: { features: "diy-ok" } },
  { mark: LuPawPrint, label: "ペット相談可", query: { features: "pet-ok" } },
  { mark: LuSprout, label: "家庭菜園・畑OK", query: { features: "farming-ok" } },
  { mark: LuTrees, label: "古民家", query: { type: "古民家" } },
  { mark: LuHouse, label: "すぐ住める", query: { buildingState: "すぐ住める" } },
  { mark: LuCoins, label: "家賃3万円以下", query: { maxPrice: "30000" } },
  { mark: LuWallet, label: "敷金・礼金0", query: { noDepositKey: "1" } },
  { mark: LuSquareParking, label: "駐車場あり", query: { parking: "1" } },
];
const RENT_MORE: { mark: IconType; label: string; query: Record<string, string> }[] = [
  { mark: LuCalendarClock, label: "定期借家", query: { leaseType: "fixed" } },
  { mark: LuKeyRound, label: "普通借家", query: { leaseType: "ordinary" } },
  { mark: LuShowerHead, label: "水回りが使える", query: { plumbingOk: "1" } },
  { mark: LuDroplets, label: "雨漏りなし", query: { noLeak: "1" } },
  { mark: LuUserCheck, label: "保証人不要", query: { features: "no-guarantor" } },
  { mark: LuCamera, label: "写真あり", query: { hasPhoto: "1" } },
];
const stories = RENT_ONLY_MODE ? RENT_STORIES : SALE_ONLY_MODE ? SALE_STORIES : ALL_STORIES;
const PRICE_CHOICES: Record<string, number[]> = {
  "": [20000, 30000, 50000, 100000, 1000000, 3000000],
  rent: [20000, 30000, 40000, 50000, 70000],
  share: [20000, 30000, 40000, 50000],
  "short-term": [30000, 50000, 80000, 100000],
  space: [3000, 5000, 10000, 20000],
  sale: [0, 300000, 1000000, 3000000, 5000000],
};

export function HomePage({ go, properties, favorites, toggleFavorite }: {
  go: (to: string) => void; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void;
}) {
  const [keyword, setKeyword] = useState("");
  const [group, setGroup] = useState(ONLY_GROUP); const [prefecture, setPrefecture] = useState(""); const [maxPrice, setMaxPrice] = useState("");
  const posts = [...properties].filter((property) => property.status === "public" && property.availability !== "closed")
    .sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt));
  /** トップのかんたん検索（種類・都道府県・金額・キーワード）。 */
  const search = (event?: FormEvent) => {
    event?.preventDefault();
    const query = new URLSearchParams();
    if (group && !ONLY_GROUP) query.set("group", group);
    if (prefecture) query.set("prefecture", prefecture);
    if (keyword.trim()) query.set("keyword", keyword.trim());
    if (maxPrice) query.set("maxPrice", maxPrice);
    go("/listings" + (query.toString() ? "?" + query.toString() : ""));
  };
  const openStory = (story: typeof stories[number]) => go("/listings?" + new URLSearchParams(story.query).toString());
  const priceWord = group === "sale" ? "価格" : RENT_ONLY_MODE ? "家賃" : group ? "家賃・賃料" : "金額";

  const listed = (p: Property) => LISTED_STATUSES.includes(p.status);
  // 一覧（/listings）の種類タブと同じ数え方にそろえる
  const groupCounts = RENT_ONLY_MODE
    ? [{ id: "", label: "すべて", query: "", count: applyFilters(properties, { ...emptyFilters, group: "rent" }, listed).length },
      ...LEASE_TYPES.map((type) => ({ id: type.id as string, label: type.label, query: "leaseType=" + type.id, count: applyFilters(properties, { ...emptyFilters, group: "rent", leaseType: type.id }, listed).length }))]
    : SALE_ONLY_MODE
    ? [{ id: "", label: "すべて", query: "", count: applyFilters(properties, { ...emptyFilters, group: "sale" }, listed).length },
      ...SALE_ONLY.map((id) => ({ id, label: CAT[id], query: "category=" + id, count: applyFilters(properties, { ...emptyFilters, group: "sale", category: id }, listed).length }))]
    : GROUP_TABS.map((tab) => ({ ...tab, query: "group=" + tab.id, count: applyFilters(properties, { ...emptyFilters, group: tab.id }, listed).length }));
  const [moreOpen, setMoreOpen] = useState(false);

  return <div className="wrap social-home home-v5">
    <div className="social-home-title"><div><h1>{SITE_TAGLINE}</h1><p>{RENT_ONLY_MODE ? "DIYできる家、田舎の家を、持ち主から直接借りる。掲載は無料です" : "全国・個人も業者も無料で掲載できます"}</p></div><Link go={go} to="/submit" className="button button-dark"><LuPlus className="icon" aria-hidden="true"/>掲載する</Link></div>
    <form className="home-search" onSubmit={search} role="search" aria-label="かんたん検索">
      <label className="home-search-keyword"><LuSearch className="icon" aria-hidden="true"/><input aria-label="キーワード" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={RENT_ONLY_MODE ? "市区町村・DIY・畑付きなど" : SALE_ONLY_MODE ? "市区町村・古民家・駐車場など" : "駅名・市区町村・ペット可など"}/></label>
      {!ONLY_GROUP && <select aria-label="種類" value={group} onChange={(e) => { setGroup(e.target.value); setMaxPrice(""); }}>{GROUP_TABS.map((tab) => <option key={tab.id} value={tab.id}>{tab.id ? tab.label : "種類（すべて）"}</option>)}</select>}
      <select aria-label="都道府県" value={prefecture} onChange={(e) => setPrefecture(e.target.value)}><option value="">全国</option>{PREFECTURES.map((name) => <option key={name}>{name}</option>)}</select>
      <select aria-label={priceWord} value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)}><option value="">{priceWord}（上限なし）</option>{(PRICE_CHOICES[group] ?? PRICE_CHOICES[""]).map((yen) => <option key={yen} value={yen}>{yen === 0 ? "0円のみ" : shortYen(yen) + "以下"}</option>)}</select>
      <button type="submit" className="button button-dark button-small">探す</button>
    </form>

    <section className="home-shortcuts" aria-label="よく探される条件">
      {[...stories, ...(moreOpen ? (RENT_ONLY_MODE ? RENT_MORE : SALE_ONLY_MODE ? SALE_MORE : MORE_STORIES) : [])].map((story) => <button type="button" className="home-shortcut" key={story.label} onClick={() => openStory(story)}>
        <story.mark className="icon" aria-hidden="true"/>{story.label}
      </button>)}
      <button type="button" className="home-shortcut is-more" aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)}>{moreOpen ? <><LuChevronUp className="icon" aria-hidden="true"/>閉じる</> : <><LuChevronDown className="icon" aria-hidden="true"/>もっと見る</>}</button>
    </section>

    <div className="home-layout">
      <main className="home-main">
        <div className="feed-section-head"><h2>新着</h2><button className="feed-sort" type="button" onClick={() => go("/listings?sort=newest")}>すべて見る（{groupCounts[0].count}件）</button></div>
        <SampleNote/>
        {posts.length
          ? <ul className="board-list is-compact">{posts.slice(0, 12).map((p) => <PropertyRow key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</ul>
          : <div className="empty-state"><span><LuHouse className="icon" aria-hidden="true"/></span><h2>まだ家がありません</h2><Link go={go} to="/submit" className="button button-dark">最初の家を掲載する</Link></div>}
        {posts.length > 12 && <button type="button" className="button button-outline home-more" onClick={() => go("/listings?sort=newest")}>新着をもっと見る</button>}
      </main>
      <aside className="home-side">
        <nav className="home-intents" aria-label="目的から選ぶ">
          <h2>目的から選ぶ</h2>
          {RENT_ONLY_MODE ? <>
            <button type="button" onClick={() => go("/listings")}><LuKeyRound className="icon" aria-hidden="true"/><span><b>家を借りたい</b><small>一戸建ての空き家を条件で探す</small></span></button>
            <button type="button" onClick={() => go("/listings?features=diy-ok")}><LuHammer className="icon" aria-hidden="true"/><span><b>自分で直して住みたい</b><small>DIY可の家を探す</small></span></button>
            <button type="button" onClick={() => go("/submit")}><LuPlus className="icon" aria-hidden="true"/><span><b>空き家を貸したい</b><small>持ち主が直接、無料で募集する</small></span></button>
          </> : SALE_ONLY_MODE ? <>
            <button type="button" onClick={() => go("/listings?maxPrice=0")}><LuGift className="icon" aria-hidden="true"/><span><b>タダで譲り受けたい</b><small>0円（無償譲渡）の家・土地を探す</small></span></button>
            <button type="button" onClick={() => go("/listings")}><LuHouse className="icon" aria-hidden="true"/><span><b>買いたい</b><small>有償譲渡・通常売買の家・土地を探す</small></span></button>
            <button type="button" onClick={() => go("/submit")}><LuPlus className="icon" aria-hidden="true"/><span><b>売りたい・譲りたい</b><small>個人も業者も無料で掲載する</small></span></button>
          </> : <>
            <button type="button" onClick={() => go("/listings?group=rent")}><LuKeyRound className="icon" aria-hidden="true"/><span><b>住みたい</b><small>賃貸・シェアハウス・短期の部屋を探す</small></span></button>
            <button type="button" onClick={() => go("/listings?group=sale")}><LuHouse className="icon" aria-hidden="true"/><span><b>譲り受けたい・買いたい</b><small>0円の家・有償譲渡・売買を探す</small></span></button>
            <button type="button" onClick={() => go("/submit")}><LuPlus className="icon" aria-hidden="true"/><span><b>貸したい・譲りたい</b><small>個人も業者も無料で掲載する</small></span></button>
          </>}
        </nav>
        <section className="home-counts" aria-label={RENT_ONLY_MODE ? "契約の種類別の件数" : "種類別の件数"}>
          <h2>掲載中の件数</h2>
          <ul>{groupCounts.filter((tab) => tab.id).map((tab) => <li key={tab.id}><button type="button" onClick={() => go("/listings?" + tab.query)}>{tab.label}<b>{tab.count}件</b></button></li>)}</ul>
          <p>合計 {groupCounts[0].count}件{properties.some((p) => p.isSample) ? "（掲載例のサンプルを含む）" : ""}</p>
        </section>
        <button type="button" className="home-discover-link" onClick={() => go("/discover")}><LuLayers className="icon" aria-hidden="true"/><span><b>家と出会う</b><small>おすすめを1件ずつ見る</small></span></button>
      </aside>
    </div>
    <AreaLinks go={go}/>
    <LegalNotice small/>
  </div>;
}

/** 「もっと見る」でその場に足す条件（一覧の絞り込みと同じキーを使う） */
const MORE_STORIES: { mark: IconType; label: string; query: Record<string, string> }[] = [
  { mark: LuGift, label: "無償譲渡", query: { group: "sale", category: "free" } },
  { mark: LuHandCoins, label: "有償譲渡", query: { group: "sale", category: "owner-pays" } },
  { mark: LuHouse, label: "通常売買", query: { group: "sale", category: "paid-transfer" } },
  { mark: LuTrainFront, label: "駅徒歩10分以内", query: { maxWalk: "10" } },
  { mark: LuUserCheck, label: "保証人不要", query: { features: "no-guarantor" } },
  { mark: LuCamera, label: "写真あり", query: { hasPhoto: "1" } },
];


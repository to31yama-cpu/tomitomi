import { LuCalendarDays, LuCoins, LuGift, LuHeart, LuHouse, LuInfo, LuKeyRound, LuPawPrint, LuPlus, LuSearch, LuSquareParking, LuUsers, LuWallet } from "react-icons/lu";
import type { IconType } from "react-icons";
import { GROUP_TABS, isRent, listPrice, shortYen, placeOf } from "../domain/rent";
import { AreaLinks } from "./AreaPage";
import { CardVerifications } from "../components/Verification";
import { withoutVerifiedTags } from "../domain/verification";
import { problemTagsOf } from "../domain/conditionFields";
import { useState, type FormEvent } from "react";
import { PREFECTURES } from "../domain/constants";
import { money } from "../domain/format";
import type { Property } from "../domain/types";
import { CategoryTag, LegalNotice, Link, PropertyStats } from "../components/ui";
import { Cover, PropertyRow } from "../components/PropertyCard";
import { RentSummary } from "../components/RentSummary";
import { SpecialNoteBadges } from "../components/SpecialNoteTags";
import { normalizeSpecialNoteTags } from "../domain/specialNotes";

const stories: { mark: IconType; label: string; query: Record<string, string> }[] = [
  { mark: LuKeyRound, label: "賃貸", query: { group: "rent" } },
  { mark: LuUsers, label: "シェアハウス", query: { group: "share" } },
  { mark: LuCalendarDays, label: "短期賃貸", query: { group: "short-term" } },
  { mark: LuSquareParking, label: "駐車場・倉庫", query: { group: "space" } },
  { mark: LuGift, label: "0円物件", query: { group: "sale", maxPrice: "0" } },
  { mark: LuWallet, label: "敷金・礼金0", query: { noDepositKey: "1" } },
  { mark: LuPawPrint, label: "ペット相談可", query: { features: "pet-ok" } },
  { mark: LuCoins, label: "家賃3万円以下", query: { group: "rent", maxPrice: "30000" } },
];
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
  const [group, setGroup] = useState(""); const [prefecture, setPrefecture] = useState(""); const [maxPrice, setMaxPrice] = useState("");
  const posts = [...properties].filter((property) => property.status === "public" && property.availability !== "closed")
    .sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt));
  /** トップのかんたん検索（種類・都道府県・金額・キーワード）。 */
  const search = (event?: FormEvent) => {
    event?.preventDefault();
    const query = new URLSearchParams();
    if (group) query.set("group", group);
    if (prefecture) query.set("prefecture", prefecture);
    if (keyword.trim()) query.set("keyword", keyword.trim());
    if (maxPrice) query.set("maxPrice", maxPrice);
    go("/listings" + (query.toString() ? "?" + query.toString() : ""));
  };
  const openStory = (story: typeof stories[number]) => go("/listings?" + new URLSearchParams(story.query).toString());
  const priceWord = group === "sale" ? "価格" : group ? "家賃・賃料" : "金額";

  return <div className="wrap social-home">
    <div className="social-home-title"><div><h1>家・部屋・土地の掲示板</h1><p>全国・個人も業者も無料で投稿できます</p></div><Link go={go} to="/submit" className="button button-dark">＋ 無料で投稿</Link></div>
    <form className="feed-search" onSubmit={search} role="search"><LuSearch className="icon" aria-hidden="true"/><input aria-label="物件を検索" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="駅名・市区町村・ペット可などで検索"/></form>
    <div className="quick-search" role="group" aria-label="かんたん検索">
      <select aria-label="種類" value={group} onChange={(e) => { setGroup(e.target.value); setMaxPrice(""); }}>{GROUP_TABS.map((tab) => <option key={tab.id} value={tab.id}>{tab.id ? tab.label : "種類（すべて）"}</option>)}</select>
      <select aria-label="都道府県" value={prefecture} onChange={(e) => setPrefecture(e.target.value)}><option value="">全国</option>{PREFECTURES.map((name) => <option key={name}>{name}</option>)}</select>
      <select aria-label={priceWord} value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)}><option value="">{priceWord}（上限なし）</option>{(PRICE_CHOICES[group] ?? PRICE_CHOICES[""]).map((yen) => <option key={yen} value={yen}>{yen === 0 ? "0円のみ" : shortYen(yen) + "以下"}</option>)}</select>
      <button type="button" className="button button-dark button-small" onClick={search}>この条件で探す</button>
    </div>

    <section className="feed-stories" aria-label="よく探される条件">
      {stories.map((story) => <button type="button" className="story-item" key={story.label} onClick={() => openStory(story)}>
        <span className="story-ring"><span><story.mark className="icon" aria-hidden="true"/></span></span><small>{story.label}</small>
      </button>)}
      <button type="button" className="story-item story-more" onClick={() => go("/listings")}><span className="story-ring"><span><LuPlus className="icon" aria-hidden="true"/></span></span><small>もっと見る</small></button>
    </section>

    {posts.length > 0 && <section className="home-board" aria-label="新着の投稿">
      <div className="feed-section-head"><h2>新着の投稿</h2><button className="feed-sort" type="button" onClick={() => go("/listings?sort=newest")}>すべて見る</button></div>
      <ul className="board-list">{posts.slice(0, 8).map((p) => <PropertyRow key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</ul>
    </section>}

    <div className="feed-layout">
      <main className="feed-main">
        <div className="feed-section-head"><h2>写真で見る</h2><button className="feed-sort" type="button" onClick={() => go("/discover")}>スワイプで見る</button></div>
        <div className="sample-note"><span><LuInfo className="icon" aria-hidden="true"/></span>掲載例は架空サンプル</div>
        {posts.length ? <div className="feed-posts">{posts.map((property) => <FeedPost key={property.id} property={property} go={go} favorite={favorites.includes(property.id)} toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state"><span><LuHouse className="icon" aria-hidden="true"/></span><h2>まだ家がありません</h2><Link go={go} to="/submit" className="button button-dark">最初の家を投稿する</Link></div>}
      </main>
      <aside className="feed-sidebar">
        <section className="feed-side-card feed-profile-card"><span className="feed-avatar">家</span><div><b>おうち掲示板</b><small>全国の家・部屋・土地の掲示板</small></div></section>
        <section className="feed-side-card"><div className="feed-stats"><div><b>{posts.length}</b><small>掲載</small></div><div><b>{posts.filter((item) => isRent(item.category)).length}</b><small>賃貸など</small></div><div><b>{favorites.length}</b><small>保存</small></div></div></section>
        <section className="feed-side-card feed-post-cta"><h3>貸したい・売りたい・譲りたい方へ</h3><p className="muted small">個人も業者も投稿は無料。URLやCSVからまとめて載せることもできます。</p><Link go={go} to="/submit" className="text-link">無料で投稿する</Link></section>
      </aside>

    </div>
    <AreaLinks go={go}/>
    <LegalNotice small/>
  </div>;
}

function FeedPost({ property, go, favorite, toggleFavorite }: { property: Property; go: (to: string) => void; favorite: boolean; toggleFavorite: (id: string) => void }) {
  const detail = () => go("/properties/" + property.id);
  return <article className="feed-post">
    <header className="feed-post-header"><span className="feed-post-avatar">家</span><div><b>{property.isSample ? "掲載例（サンプル）" : "掲載者"}</b><small>{placeOf(property, " · ")}{property.isSample ? " · サンプル" : ""}</small></div><button type="button" className="feed-post-menu" onClick={detail} aria-label="投稿の詳細を開く">•••</button></header>
    <div className="feed-photo" onClick={detail} role="button" tabIndex={0} aria-label={`${property.title}の詳細を見る`} onKeyDown={(event) => { if (event.key === "Enter") detail(); }}><Cover property={property} large/></div>
    <div className="feed-post-content">
      <div className="feed-post-actions"><button type="button" className={"feed-like" + (favorite ? " is-liked" : "")} onClick={() => toggleFavorite(property.id)} aria-label={favorite ? "気になるリストから外す" : "気になるリストに保存する"}><LuHeart className="icon" aria-hidden="true" fill={favorite ? "currentColor" : "none"}/></button><button type="button" className="feed-save" onClick={detail}>詳しく見る</button></div>
      <PropertyStats views={property.views} likes={property.likes} className="feed-post-stats"/>
      <div className="feed-post-tags"><CategoryTag category={property.category}/>{property.isSample && <span className="tag tag-sample">掲載例</span>}{property.ownerContribution > 0 && <span className="contribution-chip">所有者負担あり</span>}</div>
      <p className="feed-post-price">{listPrice(property)}{property.ownerContribution > 0 && <small>　所有者の費用負担目安 {money(property.ownerContribution)}</small>}</p>
      <h2><Link go={go} to={`/properties/${property.id}`}>{property.title}</Link></h2>
      <div className="feed-post-conditions">
        <div className="feed-condition-row" aria-label="物件の条件">
          {property.propertyType && <span className="feed-condition-chip">{property.propertyType}</span>}
          {property.floorPlan && <span className="feed-condition-chip is-key">間取り {property.floorPlan}</span>}
          {property.buildingArea && <span className="feed-condition-chip is-key">建物 {property.buildingArea}㎡</span>}
          {property.landArea && <span className="feed-condition-chip">土地 {property.landArea}㎡</span>}
          {property.occupancy && !isRent(property.category) && <span className="feed-condition-chip">{property.occupancy}</span>}
        </div>
        {isRent(property.category) || (property.features || []).length ? <RentSummary property={property} limit={4}/> : null}
        {!isRent(property.category) && <div className="feed-condition-row feed-condition-row-notes">
          <CardVerifications property={property}/>
          {withoutVerifiedTags(problemTagsOf(property)).length
            ? <SpecialNoteBadges tags={withoutVerifiedTags(problemTagsOf(property))} limit={3} compact/>
            : <><span className="feed-condition-chip is-soft">引渡し {property.handover || "相談"}</span>{property.parking && <span className="feed-condition-chip is-soft">{property.parking.includes("なし") ? "駐車場なし" : "駐車場あり"}</span>}</>}
        </div>}
      </div>
      {property.condition && <p className="feed-post-description">{property.condition}</p>}
      <button type="button" className="feed-open-detail" onClick={detail}>詳細と条件をみる</button>
    </div>
  </article>;
}

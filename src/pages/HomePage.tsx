import { useState, type FormEvent } from "react";
import { CAT } from "../domain/constants";
import { IBARAKI_MUNICIPALITIES } from "../domain/municipalities";
import { money } from "../domain/format";
import type { Category, Property } from "../domain/types";
import { CategoryTag, LegalNotice, Link, PropertyStats } from "../components/ui";
import { Cover } from "../components/PropertyCard";
import { SpecialNoteBadges } from "../components/SpecialNoteTags";
import { normalizeSpecialNoteTags } from "../domain/specialNotes";

const stories: { mark: string; label: string; category?: Category; type?: string; prefecture?: string }[] = [
  { mark: "茨", label: "茨城県", prefecture: "茨城県" },
  { mark: "0", label: CAT.free, category: "free" },
  { mark: "＋", label: CAT["owner-pays"], category: "owner-pays" },
  { mark: "¥", label: CAT.bargain, category: "bargain" },
  { mark: "↗", label: CAT["paid-transfer"], category: "paid-transfer" },
  { mark: "古", label: "古民家", type: "古民家" },
  { mark: "土", label: "空き地", type: "空き地" },
];

export function HomePage({ go, properties, favorites, toggleFavorite }: {
  go: (to: string) => void; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void;
}) {
  const [keyword, setKeyword] = useState("");
  const [area, setArea] = useState(""); const [maxPrice, setMaxPrice] = useState(""); const [type, setType] = useState("");
  const posts = [...properties].filter((property) => property.status === "public" && property.availability !== "closed")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  /** トップのかんたん検索（キーワード・エリア・価格・物件種別）。 */
  const search = (event?: FormEvent) => {
    event?.preventDefault();
    const query = new URLSearchParams();
    query.set("prefecture", "茨城県");
    if (keyword.trim()) query.set("keyword", keyword.trim());
    if (area) query.set("municipality", area);
    if (maxPrice) query.set("maxPrice", maxPrice);
    if (type) query.set("type", type);
    go("/listings?" + query.toString());
  };
  const openStory = (story: typeof stories[number]) => {
    const query = new URLSearchParams();
    if (story.prefecture) query.set("prefecture", story.prefecture);
    if (story.category) query.set("category", story.category);
    if (story.type) query.set("type", story.type);
    go("/listings?" + query.toString());
  };

  return <div className="wrap social-home">
    <div className="social-home-title"><div><h1>家との出会い</h1><p>茨城の空き家・土地</p></div><Link go={go} to="/submit" className="button button-dark">＋ 家を投稿</Link></div>
    <form className="feed-search" onSubmit={search} role="search"><span aria-hidden="true">⌕</span><input aria-label="茨城県の物件を検索" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="市町村・間取り・キーワードで検索"/><button type="submit">探す</button></form>
    <div className="quick-search" role="group" aria-label="かんたん検索">
      <select aria-label="エリア" value={area} onChange={(e) => setArea(e.target.value)}><option value="">エリア（茨城県すべて）</option>{IBARAKI_MUNICIPALITIES.map((name) => <option key={name}>{name}</option>)}</select>
      <select aria-label="価格" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)}><option value="">価格（指定なし）</option><option value="0">0円のみ</option>{[1000000, 3000000, 5000000, 10000000].map((yen) => <option key={yen} value={yen}>{yen / 10000}万円以下</option>)}</select>
      <select aria-label="物件種別" value={type} onChange={(e) => setType(e.target.value)}><option value="">種別（すべて）</option>{["戸建て", "古民家", "土地", "空き地", "マンション", "店舗", "倉庫"].map((t) => <option key={t}>{t}</option>)}</select>
      <button type="button" className="button button-dark button-small" onClick={search}>この条件で探す</button>
    </div>

    <section className="feed-stories" aria-label="テーマから探す">
      {stories.map((story) => <button type="button" className="story-item" key={story.label} onClick={() => openStory(story)}>
        <span className="story-ring"><span>{story.mark}</span></span><small>{story.label}</small>
      </button>)}
      <button type="button" className="story-item story-more" onClick={() => go("/listings")}><span className="story-ring"><span>＋</span></span><small>もっと見る</small></button>
    </section>

    <div className="feed-layout">
      <main className="feed-main">
        <div className="feed-section-head"><h2>家</h2><button className="feed-sort" type="button" onClick={() => go("/listings")}>一覧　→</button></div>
        <div className="sample-note"><span>ⓘ</span>掲載例は架空サンプル</div>
        {posts.length ? <div className="feed-posts">{posts.map((property) => <FeedPost key={property.id} property={property} go={go} favorite={favorites.includes(property.id)} toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state"><span>⌂</span><h2>まだ家がありません</h2><Link go={go} to="/submit" className="button button-dark">最初の家を投稿する</Link></div>}
      </main>
      <aside className="feed-sidebar">
        <section className="feed-side-card feed-profile-card"><span className="feed-avatar">家</span><div><b>アキマッチ</b><small>茨城県</small></div></section>
        <section className="feed-side-card"><div className="feed-stats"><div><b>{posts.length}</b><small>掲載</small></div><div><b>{posts.filter((item) => item.category === "free").length}</b><small>{CAT.free}</small></div><div><b>{favorites.length}</b><small>保存</small></div></div></section>
        <section className="feed-side-card feed-post-cta"><h3>家を譲りたい方へ</h3><Link go={go} to="/submit" className="text-link">家を投稿する →</Link></section>
      </aside>

    </div>
    <LegalNotice small/>
  </div>;
}

function FeedPost({ property, go, favorite, toggleFavorite }: { property: Property; go: (to: string) => void; favorite: boolean; toggleFavorite: (id: string) => void }) {
  const detail = () => go("/properties/" + property.id);
  return <article className="feed-post">
    <header className="feed-post-header"><span className="feed-post-avatar">家</span><div><b>{property.isSample ? "アキマッチ掲載例" : "掲載者"}</b><small>{property.prefecture} · {property.municipality}{property.isSample ? " · サンプル" : ""}</small></div><button type="button" className="feed-post-menu" onClick={detail} aria-label="投稿の詳細を開く">•••</button></header>
    <div className="feed-photo" onClick={detail} role="button" tabIndex={0} aria-label={`${property.title}の詳細を見る`} onKeyDown={(event) => { if (event.key === "Enter") detail(); }}><Cover property={property} large/></div>
    <div className="feed-post-content">
      <div className="feed-post-actions"><button type="button" className={"feed-like" + (favorite ? " is-liked" : "")} onClick={() => toggleFavorite(property.id)} aria-label={favorite ? "気になるリストから外す" : "気になるリストに保存する"}>{favorite ? "♥" : "♡"}</button><button type="button" className="feed-comment" onClick={detail} aria-label="詳細・トークを見る">▢</button><button type="button" className="feed-save" onClick={() => toggleFavorite(property.id)}>{favorite ? "保存済み" : "保存"}</button></div>
      <PropertyStats views={property.views} likes={property.likes} className="feed-post-stats"/>
      <div className="feed-post-tags"><CategoryTag category={property.category}/>{property.isSample && <span className="tag tag-sample">掲載例</span>}{property.ownerContribution > 0 && <span className="contribution-chip">所有者負担あり</span>}</div>
      <p className="feed-post-price">{money(property.price)}{property.ownerContribution > 0 && <small>　所有者の費用負担目安 {money(property.ownerContribution)}</small>}</p>
      <h2><Link go={go} to={`/properties/${property.id}`}>{property.title}</Link></h2>
      <div className="feed-post-conditions">
        <div className="feed-condition-row" aria-label="物件の条件">
          {property.propertyType && <span className="feed-condition-chip">{property.propertyType}</span>}
          {property.floorPlan && <span className="feed-condition-chip">間取り {property.floorPlan}</span>}
          {property.landArea && <span className="feed-condition-chip">土地 {property.landArea}㎡</span>}
          {property.buildingArea && <span className="feed-condition-chip">建物 {property.buildingArea}㎡</span>}
          {property.occupancy && <span className="feed-condition-chip">{property.occupancy}</span>}
        </div>
        <div className="feed-condition-row feed-condition-row-notes">
          {normalizeSpecialNoteTags(property.specialNoteTags, property.specialNotes).length
            ? <SpecialNoteBadges tags={normalizeSpecialNoteTags(property.specialNoteTags, property.specialNotes)} limit={4} compact/>
            : <><span className="feed-condition-chip is-soft">引渡し {property.handover || "相談"}</span>{property.parking && <span className="feed-condition-chip is-soft">{property.parking.includes("なし") ? "駐車場なし" : "駐車場あり"}</span>}</>}
        </div>
      </div>
      {property.condition && <p className="feed-post-description">{property.condition}</p>}
      <button type="button" className="feed-open-detail" onClick={detail}>詳細と条件をみる　→</button>
    </div>
  </article>;
}

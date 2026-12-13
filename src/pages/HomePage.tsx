import { useState, type FormEvent } from "react";
import { LEGAL, money, type Category, type Property } from "../types";
import { CategoryTag, LegalNotice, Link } from "../ui";
import { Cover } from "./PropertyCard";
import { SpecialNoteBadges } from "../SpecialNoteTags";
import { normalizeSpecialNoteTags } from "../specialNotes";

const stories: { mark: string; label: string; category?: Category; type?: string; prefecture?: string }[] = [
  { mark: "茨", label: "茨城県", prefecture: "茨城県" },
  { mark: "0", label: "0円譲渡", category: "free" },
  { mark: "¥", label: "お手頃物件", category: "bargain" },
  { mark: "↗", label: "有償譲渡", category: "paid-transfer" },
  { mark: "古", label: "古民家", type: "古民家" },
  { mark: "土", label: "空き地", type: "空き地" },
];

export function HomePage({ go, properties, favorites, toggleFavorite, indicators }: {
  go: (to: string) => void; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void;
  indicators: { label: string; value: string; note: string }[];
}) {
  const [keyword, setKeyword] = useState("");
  const posts = [...properties].filter((property) => property.status === "public" && property.availability !== "closed")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const search = (event: FormEvent) => {
    event.preventDefault();
    const query = new URLSearchParams();
    query.set("prefecture", "茨城県");
    if (keyword.trim()) query.set("keyword", keyword.trim());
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
    <div className="social-home-title"><div><span className="kicker">家マッチのフィード</span><h1>家との出会いをのぞいてみよう</h1><p>気になったら保存。写真から、次の暮らしを探せます。</p></div><Link go={go} to="/submit" className="button button-dark">＋ 家を投稿</Link></div>
    <form className="feed-search" onSubmit={search} role="search"><span aria-hidden="true">⌕</span><input aria-label="茨城県の物件を検索" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="市町村・間取り・キーワードで検索"/><button type="submit">探す</button></form>

    <section className="feed-stories" aria-label="テーマから探す">
      {stories.map((story) => <button type="button" className="story-item" key={story.label} onClick={() => openStory(story)}>
        <span className="story-ring"><span>{story.mark}</span></span><small>{story.label}</small>
      </button>)}
      <button type="button" className="story-item story-more" onClick={() => go("/listings")}><span className="story-ring"><span>＋</span></span><small>もっと見る</small></button>
    </section>

    <div className="feed-layout">
      <main className="feed-main">
        <div className="feed-section-head"><div><span className="kicker">TIMELINE</span><h2>おすすめの家</h2></div><button className="feed-sort" type="button" onClick={() => go("/listings")}>一覧で見る　→</button></div>
        <div className="sample-note"><span>ⓘ</span>掲載例は動作確認用の架空サンプルです。実在の物件・価格・条件ではありません。</div>
        {posts.length ? <div className="feed-posts">{posts.map((property) => <FeedPost key={property.id} property={property} go={go} favorite={favorites.includes(property.id)} toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state"><span>⌂</span><h2>フィードはまだ空です</h2><p>物件が掲載されると、ここに新しい投稿が並びます。</p><Link go={go} to="/submit" className="button button-dark">最初の家を投稿する</Link></div>}
      </main>

      <aside className="feed-sidebar">
        <section className="feed-side-card feed-profile-card"><span className="feed-avatar">家</span><div><b>家マッチ</b><small>家との新しい出会いを。</small></div><span className="feed-online-dot" aria-label="茨城県からスタート"/></section>
        <section className="feed-side-card"><div className="feed-side-title"><b>今のフィード</b><span>試作データ</span></div><div className="feed-stats"><div><b>{posts.length}</b><small>掲載例</small></div><div><b>{posts.filter((item) => item.category === "free").length}</b><small>0円譲渡</small></div></div><p>物件や地域の情報を少しずつ見て、自分に合う家を探してみましょう。</p></section>
        <section className="feed-side-card feed-post-cta"><span>家を探している人へ</span><h3>条件が決まっているなら</h3><p>価格、地域、広さなどを選んでじっくり検索できます。</p><Link go={go} to="/listings" className="text-link">条件を指定して探す →</Link></section>
        <section className="feed-side-card feed-post-cta"><span>家を譲りたい人へ</span><h3>あなたの家も投稿できます</h3><p>掲載申請後、運営者の確認を経て公開されます。</p><Link go={go} to="/submit" className="text-link">家を投稿する →</Link></section>
        {indicators.length > 0 && <section className="feed-side-card feed-hints"><b>空き家のヒント</b>{indicators.slice(0, 2).map((indicator) => <div key={indicator.label}><span>{indicator.label}</span><strong>{indicator.value}</strong><small>{indicator.note}</small></div>)}<small className="feed-hint-disclaimer">※試作用の架空データです。</small></section>}
        <p className="feed-legal">{LEGAL}</p>
      </aside>
    </div>
    <div className="feed-bottom-links"><Link go={go} to="/favorites">♡ 気になるリスト</Link><Link go={go} to="/wish">希望条件を登録</Link><Link go={go} to="/faq">使い方を見る</Link></div>
    <LegalNotice small/>
  </div>;
}

function FeedPost({ property, go, favorite, toggleFavorite }: { property: Property; go: (to: string) => void; favorite: boolean; toggleFavorite: (id: string) => void }) {
  const detail = () => go("/properties/" + property.id);
  return <article className="feed-post">
    <header className="feed-post-header"><span className="feed-post-avatar">家</span><div><b>{property.isSample ? "家マッチ掲載例" : "掲載者"}</b><small>{property.prefecture} · {property.municipality}{property.isSample ? " · サンプル" : ""}</small></div><button type="button" className="feed-post-menu" onClick={detail} aria-label="投稿の詳細を開く">•••</button></header>
    <button type="button" className="feed-photo" onClick={detail} aria-label={`${property.title}の詳細を見る`}><Cover property={property} large/></button>
    <div className="feed-post-content">
      <div className="feed-post-actions"><button type="button" className={"feed-like" + (favorite ? " is-liked" : "")} onClick={() => toggleFavorite(property.id)} aria-label={favorite ? "気になるリストから外す" : "気になるリストに保存する"}>{favorite ? "♥" : "♡"}</button><button type="button" className="feed-comment" onClick={detail} aria-label="詳細・問い合わせを見る">▢</button><button type="button" className="feed-save" onClick={() => toggleFavorite(property.id)}>{favorite ? "保存済み" : "保存"}</button></div>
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

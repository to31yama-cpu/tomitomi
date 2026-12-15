import { GROUP_TABS, shortYen } from "../domain/rent";
import { useState, type FormEvent } from "react";
import { PREFECTURES } from "../domain/constants";
import type { Property } from "../domain/types";
import { Link } from "../components/ui";
import { PropertyCard } from "../components/PropertyCard";
import { Price } from "../components/Price";

/** 「条件から探す」：よく使われる条件を、意味の分かる言葉のリンクで並べる。 */
const SHORTCUTS: { title: string; links: { label: string; query: Record<string, string> }[] }[] = [
  { title: "お金で", links: [
    { label: "家賃2万円以下", query: { group: "rent", maxPrice: "20000" } },
    { label: "敷金・礼金なし", query: { noDepositKey: "1" } },
    { label: "初期費用5万円以下", query: { maxInitial: "50000" } },
    { label: "0円で譲られる空き家", query: { group: "sale", maxPrice: "0" } },
  ] },
  { title: "暮らし方で", links: [
    { label: "ペット相談可", query: { features: "pet-ok" } },
    { label: "保証人不要", query: { features: "no-guarantor" } },
    { label: "生活保護の方も相談可", query: { features: "welfare-ok" } },
    { label: "DIY・リフォーム可", query: { features: "diy-ok" } },
  ] },
  { title: "種類で", links: [
    { label: "シェアハウス", query: { group: "share" } },
    { label: "マンスリー・短期", query: { group: "short-term" } },
    { label: "駐車場・倉庫・土地", query: { group: "space" } },
    { label: "古民家・空き家を買う", query: { group: "sale" } },
  ] },
];
const PRICE_CHOICES: Record<string, number[]> = {
  "": [20000, 30000, 50000, 100000, 1000000, 3000000],
  rent: [20000, 30000, 40000, 50000, 70000],
  share: [20000, 30000, 40000, 50000],
  "short-term": [30000, 50000, 80000, 100000],
  space: [3000, 5000, 10000, 20000],
  sale: [0, 300000, 1000000, 3000000, 5000000],
};
const SEARCH_TABS = GROUP_TABS.filter((tab) => tab.id);

export function HomePage({ go, properties, favorites, toggleFavorite }: {
  go: (to: string) => void; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void;
}) {
  const [keyword, setKeyword] = useState("");
  const [group, setGroup] = useState("rent"); const [prefecture, setPrefecture] = useState(""); const [maxPrice, setMaxPrice] = useState("");
  const posts = [...properties].filter((property) => property.status === "public" && property.availability !== "closed")
    .sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt));
  const featured = posts.find((p) => (p.images || []).length > 0);
  /** トップの検索（種類・都道府県・金額・キーワード）。 */
  const search = (event?: FormEvent) => {
    event?.preventDefault();
    const query = new URLSearchParams();
    if (group) query.set("group", group);
    if (prefecture) query.set("prefecture", prefecture);
    if (keyword.trim()) query.set("keyword", keyword.trim());
    if (maxPrice) query.set("maxPrice", maxPrice);
    go("/listings" + (query.toString() ? "?" + query.toString() : ""));
  };
  const priceWord = group === "sale" ? "価格の上限" : "家賃の上限";
  const to = (query: Record<string, string>) => "/listings?" + new URLSearchParams(query).toString();

  return <div className="home">
    <section className="home-hero wrap">
      <div className="home-hero-text">
        <h1>全国の、安い家と<br/>部屋と土地。</h1>
        <p className="home-lead">家賃1万円台の部屋から、0円で譲られる空き家まで。個人も不動産会社も、無料で載せられます。</p>
        <form className="home-search" onSubmit={search} role="search" aria-label="物件を探す">
          <div className="home-search-tabs" role="tablist" aria-label="探すもの">{SEARCH_TABS.map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={group === tab.id} className={group === tab.id ? "is-active" : ""} onClick={() => { setGroup(tab.id); setMaxPrice(""); }}>{tab.id === "sale" ? "売買・0円物件" : tab.label}</button>)}</div>
          <div className="home-search-fields">
            <label className="field"><span className="field-label">エリア</span><select value={prefecture} onChange={(e) => setPrefecture(e.target.value)}><option value="">全国</option>{PREFECTURES.map((name) => <option key={name}>{name}</option>)}</select></label>
            <label className="field"><span className="field-label">{priceWord}</span><select value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)}><option value="">上限なし</option>{(PRICE_CHOICES[group] ?? PRICE_CHOICES[""]).map((yen) => <option key={yen} value={yen}>{yen === 0 ? "0円のみ" : shortYen(yen) + "まで"}</option>)}</select></label>
            <label className="field home-search-keyword"><span className="field-label">駅名・市区町村など</span><input aria-label="物件を検索" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="例：水戸市　ペット"/></label>
          </div>
          <div className="home-search-foot">
            <p>よく使われる条件：<Link go={go} to={to({ noDepositKey: "1" })}>敷金・礼金なし</Link>、<Link go={go} to={to({ features: "pet-ok" })}>ペット相談可</Link>、<Link go={go} to={to({ group: "sale", maxPrice: "0" })}>0円の空き家</Link></p>
            <button type="submit" className="button button-dark">この条件で探す</button>
          </div>
        </form>
      </div>
      {featured && <figure className="home-featured">
        <a href={"/properties/" + featured.id} onClick={(event) => { event.preventDefault(); go("/properties/" + featured.id); }} className="home-featured-photo"><img src={featured.images[0]} alt={featured.title}/></a>
        <figcaption>
          <span><small>新着　{featured.prefecture}{featured.municipality}</small><Link go={go} to={"/properties/" + featured.id}>{featured.title}</Link></span>
          <Price property={featured}/>
        </figcaption>
      </figure>}
    </section>

    {posts.length > 0 && <section className="home-band" aria-labelledby="home-new">
      <div className="wrap">
        <div className="home-section-head"><h2 id="home-new">新着の物件</h2><Link go={go} to="/listings?sort=newest" className="text-link">新着をすべて見る</Link></div>
        <div className="card-grid home-grid">{posts.slice(0, 8).map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</div>
      </div>
    </section>}

    <section className="home-shortcuts wrap" aria-labelledby="home-shortcuts">
      <h2 id="home-shortcuts">条件から探す</h2>
      {SHORTCUTS.map((group) => <div key={group.title} className="home-shortcut-col"><h3>{group.title}</h3><ul>{group.links.map((link) => <li key={link.label}><Link go={go} to={to(link.query)}>{link.label}</Link></li>)}</ul></div>)}
    </section>

    <section className="home-owners" aria-labelledby="home-owners">
      <div className="wrap home-owners-inner">
        <div>
          <h2 id="home-owners">使っていない家や部屋を、<br/>必要な人に届けませんか。</h2>
          <p>掲載は無料です。連絡はサイト内のトークで行うので、電話番号やメールアドレスを公開する必要はありません。</p>
          <Link go={go} to="/submit" className="button home-owners-button">物件を載せる</Link>
        </div>
        <ol>
          <li><b className="num">1</b><span><b>文章で書くだけ</b>「家賃3万、敷金なし、ペット可」と書けば、項目は自動で入ります。</span></li>
          <li><b className="num">2</b><span><b>運営者が内容を確認</b>おとり広告や二重投稿がないかを見てから公開します。</span></li>
          <li><b className="num">3</b><span><b>トークでやりとり</b>問い合わせはマイページに届き、見学や条件をトークで相談できます。</span></li>
        </ol>
      </div>
    </section>
  </div>;
}

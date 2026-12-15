// トップ：写真が主役のフィード。上に「新着のある地域」、種類のタブ、投稿が並ぶ。
import { useMemo, useState } from "react";
import { GROUP_TABS } from "../domain/rent";
import type { Property } from "../domain/types";
import { Link } from "../components/ui";
import { FeedPost } from "../components/FeedPost";

const TABS = [{ id: "", label: "おすすめ" }, ...GROUP_TABS.filter((t) => t.id).map((t) => ({ id: t.id, label: t.id === "sale" ? "売買・0円" : t.id === "space" ? "駐車場・倉庫" : t.id === "short-term" ? "短期" : t.id === "share" ? "シェア" : t.label }))];
/** よく使われる条件（ハッシュタグの形で並べる）。 */
const POPULAR: { label: string; note: string; query: Record<string, string> }[] = [
  { label: "敷金礼金0", note: "初期費用をおさえたい人に", query: { noDepositKey: "1" } },
  { label: "ペット相談可", note: "犬や猫と暮らせる部屋", query: { features: "pet-ok" } },
  { label: "0円物件", note: "無償で譲られる空き家", query: { group: "sale", maxPrice: "0" } },
  { label: "保証人不要", note: "保証人を頼めない人に", query: { features: "no-guarantor" } },
  { label: "駅徒歩10分以内", note: "車がなくても暮らせる", query: { maxWalk: "10" } },
];
const PAGE = 10;
const WEEK = 7 * 24 * 60 * 60 * 1000;

export function HomePage({ go, properties, favorites, toggleFavorite }: {
  go: (to: string) => void; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void;
}) {
  const [tab, setTab] = useState("");
  const [shown, setShown] = useState(PAGE);
  const posts = useMemo(() => [...properties].filter((p) => p.status === "public" && p.availability !== "closed")
    .sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt)), [properties]);
  const cats = GROUP_TABS.find((t) => t.id === tab)?.categories ?? [];
  const visible = tab ? posts.filter((p) => cats.includes(p.category)) : posts;
  // 「新着のある地域」：都道府県ごとに、いちばん新しい投稿の写真で並べる（1週間以内の投稿があれば輪を藍に）
  const areas = useMemo(() => {
    const map = new Map<string, { pref: string; image: string; fresh: boolean; count: number }>();
    for (const p of posts) {
      const a = map.get(p.prefecture) || { pref: p.prefecture, image: "", fresh: false, count: 0 };
      a.count += 1; if (!a.image && p.images?.[0]) a.image = p.images[0];
      if (Date.now() - Date.parse(p.publishedAt || p.createdAt) < WEEK) a.fresh = true;
      map.set(p.prefecture, a);
    }
    return [...map.values()].sort((a, b) => Number(b.fresh) - Number(a.fresh) || b.count - a.count).slice(0, 12);
  }, [posts]);

  return <div className="feed-page">
    <div className="feed-column">
      <nav className="stories" aria-label="新着のある地域">
        <Link go={go} to="/submit" className="story"><span className="story-ring is-own"><span className="story-plus" aria-hidden="true">＋</span></span><small>載せる</small></Link>
        {areas.map((a) => <Link key={a.pref} go={go} to={"/listings?" + new URLSearchParams({ prefecture: a.pref }).toString()} className="story"><span className={"story-ring" + (a.fresh ? " is-fresh" : "")}>{a.image ? <img src={a.image} alt=""/> : <span className="story-empty"/>}</span><small>{a.pref}</small></Link>)}
      </nav>
      <nav className="feed-tabs" aria-label="種類">{TABS.map((t) => <button key={t.id} type="button" className={tab === t.id ? "is-active" : ""} aria-pressed={tab === t.id} onClick={() => { setTab(t.id); setShown(PAGE); }}>{t.label}</button>)}</nav>
      <h1 className="visually-hidden">新着の物件</h1>
      {visible.length === 0 ? <div className="feed-empty"><p>この種類の投稿はまだありません。</p><Link go={go} to="/submit" className="button button-dark">最初の投稿をする</Link></div>
        : <div className="feed-list">{visible.slice(0, shown).map((p) => <FeedPost key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</div>}
      {visible.length > shown && <button type="button" className="button button-outline feed-more" onClick={() => setShown((n) => n + PAGE)}>もっと見る</button>}
    </div>
    <aside className="feed-rail" aria-label="よく使われる条件">
      <p className="feed-rail-head">よく使われる条件</p>
      <ul>{POPULAR.map((item) => <li key={item.label}><span><Link go={go} to={"/listings?" + new URLSearchParams(item.query).toString()}>#{item.label}</Link><small>{item.note}</small></span></li>)}</ul>
      <div className="feed-rail-owner"><b>使っていない家や部屋はありますか？</b><p>文章で書くだけで載せられます。掲載は無料、連絡はサイト内のトークで。</p><Link go={go} to="/submit" className="button button-dark button-small">物件を載せる</Link></div>
    </aside>
  </div>;
}

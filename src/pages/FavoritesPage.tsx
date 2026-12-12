import { type Property } from "../types";
import { SectionTitle } from "../ui";
import { PropertyCard } from "./PropertyCard";

export function FavoritesPage({ go, properties, favorites, toggleFavorite, searches, recent }: { go: (to: string) => void; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void; searches: string[]; recent: string[] }) {
  const favRows = properties.filter((p) => favorites.includes(p.id));
  const recentRows = properties.filter((p) => recent.includes(p.id));
  return <div className="wrap page-wrap">
    <div className="breadcrumb">ホーム　/　お気に入り</div>
    <PageIntro kicker="YOUR SHORTLIST" title="お気に入りと閲覧履歴" text="お気に入り、最近見た物件、保存した検索条件はこのブラウザーに保存されます。"/>
    <section className="shortlist-section"><SectionTitle kicker="SAVED HOMES" title="お気に入り"/>{favRows.length ? <div className="card-grid">{favRows.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state compact-empty">お気に入りはまだありません。物件カードのハートから保存できます。</div>}</section>
    <section className="shortlist-section"><SectionTitle kicker="RECENTLY VIEWED" title="最近見た物件"/>{recentRows.length ? <div className="card-grid">{recentRows.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state compact-empty">閲覧履歴はありません。</div>}</section>
    <section className="shortlist-section"><SectionTitle kicker="SAVED SEARCHES" title="保存した検索条件"/>{searches.length ? <div className="saved-searches">{searches.map((key, i) => <button key={key} onClick={() => go("/listings" + key)}>保存した条件 {i + 1}<span>この条件で探す　→</span></button>)}</div> : <div className="empty-state compact-empty">物件一覧で条件を保存すると、ここから再検索できます。</div>}</section>
  </div>;
}

function PageIntro({ kicker, title, text }: { kicker: string; title: string; text: string }) {
  return <div className="page-intro"><div className="kicker">{kicker}</div><h1>{title}</h1><p>{text}</p></div>;
}

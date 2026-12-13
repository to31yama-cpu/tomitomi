import { type Property } from "../types";
import { applyFilters, filtersFromSearch } from "../filters";
import { Breadcrumbs, SectionTitle } from "../ui";
import { PropertyCard } from "./PropertyCard";

export function FavoritesPage({ go, properties, favorites, toggleFavorite, searches, setSearches, recent }: { go: (to: string) => void; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void; searches: string[]; setSearches: (values: string[]) => void; recent: string[] }) {
  const favRows = properties.filter((p) => favorites.includes(p.id));
  const recentRows = properties.filter((p) => recent.includes(p.id));
  const searchResults = searches.map((key, index) => ({ key, index, rows: applyFilters(properties, filtersFromSearch(key), (p) => p.status === "public") }));
  const recommendedRows = searchResults.flatMap((search) => search.rows)
    .filter((property, index, rows) => !favorites.includes(property.id) && rows.findIndex((item) => item.id === property.id) === index)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
  return <div className="wrap page-wrap">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "お気に入り" }]} />
    <PageIntro kicker="YOUR SHORTLIST" title="お気に入りと閲覧履歴" text="お気に入り、最近見た物件、保存した検索条件はこのブラウザーに保存されます。"/>
    <section className="shortlist-section"><SectionTitle kicker="MATCHED FOR YOU" title="保存した条件に合う物件" text="保存した検索条件に一致する公開物件です。条件はこのブラウザーに保存され、メール通知は行われません。"/>
      {recommendedRows.length ? <div className="card-grid">{recommendedRows.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</div>
        : searches.length ? <div className="empty-state compact-empty">保存条件に一致する物件はありません。条件を開いて調整できます。</div>
        : <div className="empty-state compact-empty">物件一覧で検索条件を保存すると、合う物件をここで確認できます。<button className="button button-outline" onClick={() => go("/listings")}>物件を探す　→</button></div>}
    </section>
    <section className="shortlist-section"><SectionTitle kicker="SAVED HOMES" title="お気に入り"/>{favRows.length ? <div className="card-grid">{favRows.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state compact-empty">お気に入りはまだありません。物件カードのハートから保存できます。</div>}</section>
    <section className="shortlist-section"><SectionTitle kicker="RECENTLY VIEWED" title="最近見た物件"/>{recentRows.length ? <div className="card-grid">{recentRows.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state compact-empty">閲覧履歴はありません。</div>}</section>
    <section className="shortlist-section"><SectionTitle kicker="SAVED SEARCHES" title="保存した検索条件"/>{searches.length ? <div className="saved-searches">{searchResults.map(({ key, index, rows }) => <div className="saved-search-row" key={key}><button className="saved-search-open" onClick={() => go("/listings" + key)}><span>保存した条件 {index + 1}</span><small>{rows.length}件が一致 · この条件で再検索 →</small></button><button className="saved-search-remove" aria-label={`保存した条件 ${index + 1} を削除`} onClick={() => setSearches(searches.filter((_, i) => i !== index))}>削除</button></div>)}</div> : <div className="empty-state compact-empty">物件一覧で条件を保存すると、ここから再検索できます。</div>}</section>
  </div>;
}

function PageIntro({ kicker, title, text }: { kicker: string; title: string; text: string }) {
  return <div className="page-intro"><div className="kicker">{kicker}</div><h1>{title}</h1><p>{text}</p></div>;
}

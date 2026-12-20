import type { Property } from "../domain/types";
import { applyFilters, filtersFromSearch } from "../domain/filters";
import { Breadcrumbs, PageIntro, SectionTitle } from "../components/ui";
import { PropertyCard } from "../components/PropertyCard";
import { SavedSearchList } from "../components/SavedSearches";
import type { SavedSearch } from "../domain/savedSearch";
import { LISTED_STATUSES } from "../domain/constants";
import { isRent, listPrice } from "../domain/rent";
import { unconfirmedCount } from "../domain/checklist";
import { CAT } from "../domain/constants";

export function FavoritesPage({ go, properties, favorites, toggleFavorite, searches, setSearches, recent, skipped, setSkipped }: { go: (to: string) => void; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void; searches: SavedSearch[]; setSearches: (values: SavedSearch[]) => void; recent: string[]; skipped: string[]; setSkipped: (values: string[]) => void }) {
  const favRows = properties.filter((p) => favorites.includes(p.id));
  const recentRows = properties.filter((p) => recent.includes(p.id));
  const skippedRows = properties.filter((p) => skipped.includes(p.id));
  const isListed = (p: Property) => LISTED_STATUSES.includes(p.status);
  const searchResults = searches.map((item) => ({ key: item.id, rows: applyFilters(properties, filtersFromSearch(item.query), (p) => p.status === "public") }));
  const recommendedRows = searchResults.flatMap((search) => search.rows)
    .filter((property, index, rows) => !favorites.includes(property.id) && rows.findIndex((item) => item.id === property.id) === index)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
  return <div className="wrap page-wrap">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "気になる" }]} />
    <PageIntro kicker="" title="気になる" text="「気になる」に追加した家を見比べられます。追加しても掲載者に問い合わせは送られません。このブラウザーに保存されます。"/>
    <section className="shortlist-section" aria-labelledby="fav-title"><h2 id="fav-title" className="shortlist-title">「気になる」に追加した家<small>{favRows.length}件</small></h2>
      {favRows.length > 1 && <CompareTable rows={favRows} go={go}/>}
      {favRows.length ? <div className="card-grid">{favRows.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state compact-empty">「気になる」はまだありません。物件のハートか、「家と出会う」で追加できます。<button className="button button-outline" onClick={() => go("/discover")}>家と出会う</button></div>}
    </section>
    <section className="shortlist-section" id="saved-searches" aria-labelledby="saved-title"><h2 id="saved-title" className="shortlist-title">保存した検索条件<small>{searches.length}件</small></h2>
      <SavedSearchList searches={searches} setSearches={setSearches} properties={properties} isListed={isListed} go={go}/>
    </section>
    <section className="shortlist-section"><SectionTitle kicker="" title="保存した条件に合う物件" text="保存した検索条件に合う、受付中の物件（新しい順）。メールでのお知らせはまだありません。"/>
      {recommendedRows.length ? <div className="card-grid">{recommendedRows.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</div>
        : searches.length ? <div className="empty-state compact-empty">保存条件に一致する物件はありません。条件を開いて調整できます。</div>
        : <div className="empty-state compact-empty">物件一覧で検索条件を保存すると、合う物件をここで確認できます。<button className="button button-outline" onClick={() => go("/listings")}>物件を探す</button></div>}
    </section>
    <section className="shortlist-section"><SectionTitle kicker="" title="最近見た物件"/>{recentRows.length ? <div className="card-grid">{recentRows.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state compact-empty">閲覧履歴はありません。</div>}</section>
    <section className="shortlist-section"><SectionTitle kicker="" title="今回はパスした家" text="カードの「今回はパス」で非表示にした家です。いつでもリストに戻せます。"/>{skippedRows.length ? <div className="card-grid">{skippedRows.map((p) => <article className="skipped-card" key={p.id}><PropertyCard property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/><button className="button button-outline button-full" onClick={() => setSkipped(skipped.filter((id) => id !== p.id))}>リストに戻す</button></article>)}</div> : <div className="empty-state compact-empty">パスした家はありません。</div>}</section>
  </div>;
}


/** 「気になる」の比較表（価格・面積・築年・未確認の項目数）。 */
function CompareTable({ rows, go }: { rows: Property[]; go: (to: string) => void }) {
  // TODO: 「0円でもかかる総額の目安」の列は、表示するかどうかの判断待ち（以前「金額の目安は不要」と指示あり）
  return <div className="compare-wrap">
    <table className="compare-table">
      <caption>見比べる（掲載者の申告。空欄は記載なし）</caption>
      <thead><tr><th scope="col">物件</th><th scope="col">種類</th><th scope="col">価格・家賃</th><th scope="col">建物</th><th scope="col">土地</th><th scope="col">築年</th><th scope="col">未確認の項目</th></tr></thead>
      <tbody>{rows.map((p) => { const open = unconfirmedCount(p); return <tr key={p.id}>
        <th scope="row"><a href={"/properties/" + p.id} onClick={(event) => { event.preventDefault(); go("/properties/" + p.id); }}>{p.title}</a><small>{p.municipality}</small></th>
        <td>{CAT[p.category]}</td>
        <td className="num">{listPrice(p)}</td>
        <td className="num">{p.buildingArea ? `${p.buildingArea}㎡` : ""}{p.floorPlan ? <small>{p.floorPlan}</small> : null}</td>
        <td className="num">{p.landArea && !isRent(p.category) ? `${p.landArea}㎡` : ""}</td>
        <td>{p.builtYear || ""}</td>
        <td className="num">{open === null ? "—" : open === 0 ? "なし" : `${open}項目`}</td>
      </tr>; })}</tbody>
    </table>
  </div>;
}

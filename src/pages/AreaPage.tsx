// 地域別ページ（/area/ibaraki/tsukuba など）：その市区町村の家・土地。検索エンジンから来た人の入口。
import { useEffect, useMemo } from "react";
import { PropertyRow } from "../components/PropertyCard";
import { Breadcrumbs } from "../components/ui";
import { areaPath, FEATURED_AREAS } from "../domain/areas";
import { isRent } from "../domain/rent";
import { setPageTitle } from "../lib/pageTitle";
import type { Property } from "../domain/types";
import { ONLY_GROUP, RENT_ONLY_MODE } from "../domain/scope";

const WORD = RENT_ONLY_MODE ? "貸家" : "家・土地";
const GROUP = ONLY_GROUP || "sale";

function setMeta(name: string, content: string) {
  let tag = document.querySelector(`meta[name="${name}"]`);
  if (!tag) { tag = document.createElement("meta"); tag.setAttribute("name", name); document.head.appendChild(tag); }
  tag.setAttribute("content", content);
}

export function AreaPage({ prefecture, municipality, properties, go, favorites, toggleFavorite }: { prefecture: string; municipality: string; properties: Property[]; go: (to: string) => void; favorites: string[]; toggleFavorite: (id: string) => void }) {
  const here = useMemo(() => properties.filter((p) => p.status === "public" && p.prefecture === prefecture && p.municipality.includes(municipality)), [properties, prefecture, municipality]);
  const sale = here.filter((p) => !isRent(p.category)).sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt));
  const rent = here.filter((p) => isRent(p.category));
  const free = sale.filter((p) => p.price === 0).length;
  useEffect(() => {
    const restore = setPageTitle(`${municipality}の${RENT_ONLY_MODE ? "空き家の貸家" : "家・土地"} | おうち掲示板`);
    setMeta("description", RENT_ONLY_MODE ? `${prefecture}${municipality}で、持ち主が直接貸す一戸建ての空き家の一覧。定期借家・普通借家の別、DIYの可否、建物の状態まで掲載者の回答を確認できます。掲載・問い合わせは無料です。` : `${prefecture}${municipality}の家・土地の一覧。建物の状態や再建築の可否、残置物の有無まで掲載者の回答を確認できます。掲載・問い合わせは無料です。`);
    return restore;
  }, [prefecture, municipality]);
  const search = `/listings?group=${GROUP}&prefecture=${encodeURIComponent(prefecture)}&municipality=${encodeURIComponent(municipality)}`;
  return <div className="wrap page-wrap area-page">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: `${prefecture}の${WORD}`, to: `/listings?group=${GROUP}&prefecture=${encodeURIComponent(prefecture)}` }, { label: municipality }]}/>
    <header className="area-head">
      <h1>{municipality}の{RENT_ONLY_MODE ? "空き家の貸家" : WORD}</h1>
      <p>{RENT_ONLY_MODE ? `${prefecture}${municipality}で、持ち主などが直接募集している一戸建ての貸家です。家賃だけでなく、契約の種類（定期借家・普通借家）やDIYの可否、雨漏り・水回りの状態など、掲載者の回答を問い合わせ前に確認できます。` : `${prefecture}${municipality}で、手放したい人が直接掲載している家・土地です。価格だけでなく、雨漏りや再建築の可否、残置物など、掲載者が答えた建物の状態を問い合わせ前に確認できます。`}</p>
      <ul className="area-stats">{RENT_ONLY_MODE ? <><li><b>{rent.length}</b>件 貸家</li><li><b>{rent.filter((p) => (p.features || []).includes("diy-ok")).length}</b>件 DIY可</li></> : <><li><b>{sale.length}</b>件 売買・譲渡</li><li><b>{free}</b>件 0円</li>{rent.length > 0 && <li><b>{rent.length}</b>件 賃貸</li>}</>}</ul>
      <div className="area-actions">
        <button className="button button-dark" onClick={() => go(search)}>条件をしぼって探す</button>
        <button className="button button-outline" onClick={() => go("/submit")}>{municipality}の{RENT_ONLY_MODE ? "空き家" : WORD}を掲載する（無料）</button>
      </div>
    </header>
    {(RENT_ONLY_MODE ? rent : sale).length
      ? <ul className="board-list">{(RENT_ONLY_MODE ? rent : sale).map((p) => <PropertyRow key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</ul>
      : <div className="empty-state"><b>{municipality}の{WORD}はまだ掲載がありません。</b><p>{RENT_ONLY_MODE ? "使っていない家があれば、場所・契約の種類・家賃だけで募集を始められます。写真がなくても大丈夫です。" : "手放したい家・土地があれば、市区町村と価格だけで掲載できます。写真がなくても大丈夫です。"}</p><button className="button button-dark" onClick={() => go("/submit")}>無料で掲載する</button></div>}
    {!RENT_ONLY_MODE && rent.length > 0 && <section className="area-rent"><h2>{municipality}の賃貸</h2><ul className="board-list">{rent.slice(0, 10).map((p) => <PropertyRow key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</ul></section>}
    <AreaLinks go={go} current={municipality}/>
  </div>;
}

/** 茨城県の市町村から探す（トップページ・地域別ページの下）。 */
export function AreaLinks({ go, current = "" }: { go: (to: string) => void; current?: string }) {
  return <nav className="area-links" aria-label="茨城県の市町村から探す">
    <h2>茨城県の市町村から{WORD}を探す</h2>
    <ul>{FEATURED_AREAS.filter((area) => area.municipality !== current).map((area) => { const to = areaPath(area.prefecture, area.municipality); return <li key={area.slug}><a href={to} onClick={(e) => { e.preventDefault(); go(to); }}>{area.municipality}の{RENT_ONLY_MODE ? "貸家" : "空き家"}</a></li>; })}</ul>
  </nav>;
}

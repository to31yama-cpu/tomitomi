import { isRent, walkMinutesOf } from "../domain/rent";
import { useState } from "react";
import { RentSummary } from "./RentSummary";
import { Price } from "./Price";
import { PriceTag } from "./FeedPost";
import { money } from "../domain/format";
import type { Property } from "../domain/types";
import { AvailabilityBadge, CategoryTag, Link, PropertyStats } from "./ui";
import { SpecialNoteBadges } from "./SpecialNoteTags";
import { normalizeSpecialNoteTags } from "../domain/specialNotes";

export function PropertyCard({ property, go, favorite, toggleFavorite }: {
  property: Property; go: (to: string) => void; favorite: boolean; toggleFavorite: (id: string) => void;
}) {
  const [popping, setPopping] = useState(false);
  return <article className="property-card"><div className="cover-button" onClick={() => go("/properties/" + property.id)} role="button" tabIndex={0} aria-label={property.title} onKeyDown={(event) => { if (event.key === "Enter") go("/properties/" + property.id); }}><Cover property={property}/>{(property.status === "expired" || property.status === "sold") && <span className="listing-label">{property.status === "sold" ? "成約済み" : "掲載休止中"}</span>}</div>
    <div className="property-body">
      <div className="card-top"><CategoryTag category={property.category}/><AvailabilityBadge availability={property.availability}/><div className="card-top-actions"><button className={"favorite " + (favorite ? "is-favorite" : "") + (popping ? " is-popping" : "")} onClick={() => { if (!favorite) setPopping(true); toggleFavorite(property.id); }} onAnimationEnd={() => setPopping(false)} aria-pressed={favorite} aria-label={favorite ? "お気に入りを解除" : "お気に入りに追加"}><HeartIcon filled={favorite}/></button></div></div>
      <p className="price"><Price property={property} withInitial/></p>{property.ownerContribution > 0 && <p className="owner-contribution">持ち主が {money(property.ownerContribution)} を負担</p>}<Link go={go} to={"/properties/" + property.id} className="property-title">{property.title}</Link><p className="location">{property.prefecture} {property.municipality}</p>
      <div className="fact-row"><span>{property.propertyType}</span>{property.floorPlan && <span>{property.floorPlan}</span>}{property.landArea && <span>土地 {property.landArea}㎡</span>}{property.occupancy && !isRent(property.category) && <span>{property.occupancy}</span>}{property.buildingArea && isRent(property.category) && <span>{property.buildingArea}㎡</span>}</div>
      <RentSummary property={property}/>
      <SpecialNoteBadges tags={normalizeSpecialNoteTags(property.specialNoteTags, property.specialNotes)} limit={3} compact/>
      <div className="card-footer"><span>{property.isSample ? "掲載例" : property.listingRole === "business" ? "不動産会社の投稿" : "個人の投稿"}</span><PropertyStats views={property.views} likes={property.likes} className="card-stats"/></div>
    </div>
  </article>;
}

/** 掲示板型の1行（写真・金額・場所・要点を詰めて、たくさん見比べられるように）。 */
export function PropertyRow({ property, go, favorite, toggleFavorite }: {
  property: Property; go: (to: string) => void; favorite: boolean; toggleFavorite: (id: string) => void;
}) {
  const image = (property.images || [])[0];
  const posted = property.publishedAt || property.createdAt;
  const date = posted ? new Date(posted) : null;
  const walk = walkMinutesOf(property);
  const facts = [property.propertyType, property.floorPlan, property.buildingArea && isRent(property.category) ? `${property.buildingArea}㎡` : "", !isRent(property.category) && property.landArea ? `土地${property.landArea}㎡` : "", walk !== null ? `駅から徒歩${walk}分` : ""].filter(Boolean);
  const to = "/properties/" + property.id;
  return <li className={"board-row" + (property.summaryOnly || property.status === "sold" || property.status === "expired" ? " is-closed" : "")}>
    <a href={to} className="board-thumb" onClick={(event) => { event.preventDefault(); go(to); }} tabIndex={-1} aria-hidden="true">
      {image ? <img src={image} alt="" loading="lazy" decoding="async" onError={(event) => { event.currentTarget.style.display = "none"; }}/> : <span>写真なし</span>}
      {(property.images || []).length > 1 && <small>{property.images.length}枚</small>}
      {(property.status === "expired" || property.status === "sold") && <span className="listing-label">{property.status === "sold" ? "成約済み" : "掲載休止中"}</span>}
    </a>
    <div className="board-main">
      <p className="board-price"><Price property={property} withInitial/>{property.ownerContribution > 0 && <small>持ち主が {money(property.ownerContribution)} を負担</small>}</p>
      <Link go={go} to={to} className="board-title">{property.title}</Link>
      <p className="board-meta">{property.prefecture}{property.municipality}</p>
      {facts.length > 0 && <p className="board-facts">{facts.join("　")}</p>}
      <div className="board-tags"><CategoryTag category={property.category}/><AvailabilityBadge availability={property.availability}/>{property.listingRole === "business" && <span className="poster-badge">不動産会社</span>}<RentSummary property={property} limit={2}/></div>
    </div>
    <div className="board-side">
      <button className={"favorite " + (favorite ? "is-favorite" : "")} onClick={() => toggleFavorite(property.id)} aria-pressed={favorite} aria-label={favorite ? "お気に入りを解除" : "お気に入りに追加"}><HeartIcon filled={favorite}/></button>
      {date && !Number.isNaN(date.getTime()) && <time dateTime={posted}>{date.getMonth() + 1}月{date.getDate()}日</time>}
    </div>
  </li>;
}

export function Cover({ property, large = false }: { property: Property; large?: boolean }) {
  const [failed, setFailed] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [touchX, setTouchX] = useState<number | null>(null);
  const images = (property.images || []).filter((src) => src && !failed.includes(src));
  const current = images.length ? Math.min(index, images.length - 1) : 0;
  const move = (delta: number) => (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (images.length > 1) setIndex((value) => (value + delta + images.length) % images.length);
  };
  return <div className={"cover " + (property.category === "free" || property.category === "owner-pays" ? "cover-moss" : property.category === "bargain" ? "cover-clay" : "cover-blue") + (large ? " cover-large" : "")}
    onTouchStart={(event) => setTouchX(event.touches[0]?.clientX ?? null)}
    onTouchEnd={(event) => {
      if (touchX === null || images.length < 2) return;
      const delta = (event.changedTouches[0]?.clientX ?? touchX) - touchX;
      if (Math.abs(delta) > 42) setIndex((value) => (value + (delta < 0 ? 1 : -1) + images.length) % images.length);
      setTouchX(null);
    }}>
    {images.length ? <img key={images[current]} src={images[current]} alt={property.title + " の画像" + (current + 1)} loading="lazy" decoding="async" onError={() => setFailed((all) => [...all, images[current]])}/> : <div className="cover-art"><div className="sun"></div><div className="hill hill-one"></div><div className="hill hill-two"></div><div className="house-shape"><span></span></div><div className="cover-caption"><span>{property.prefecture} · {property.municipality}</span><b>{property.propertyType}</b></div></div>}
    {property.isSample && <span className="cover-sample">サンプル</span>}
    {images.length > 1 && <>
      <button type="button" className="cover-arrow cover-arrow-prev" onClick={move(-1)} onPointerDown={(event) => event.stopPropagation()} aria-label="前の画像"><span>‹</span></button>
      <button type="button" className="cover-arrow cover-arrow-next" onClick={move(1)} onPointerDown={(event) => event.stopPropagation()} aria-label="次の画像"><span>›</span></button>
      <span className="cover-count">{current + 1} / {images.length}</span>
      <span className="cover-dots">{images.map((src, i) => <button type="button" key={src + i} className={"cover-dot" + (i === current ? " is-active" : "")} aria-label={`画像${i + 1}を表示`} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.preventDefault(); event.stopPropagation(); setIndex(i); }}/>)}</span>
    </>}
  </div>;
}


/** お気に入りのハート（線のアイコン）。 */
export function HeartIcon({ filled = false }: { filled?: boolean }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/></svg>;
}

/** 探す画面の写真グリッドの1マス（写真と値札だけ。触れるとタイトルと場所）。 */
export function ExploreTile({ property, go }: { property: Property; go: (to: string) => void }) {
  const image = (property.images || [])[0];
  const to = "/properties/" + property.id;
  return <li className={"explore-tile" + (property.status === "sold" || property.status === "expired" ? " is-closed" : "")}>
    <a href={to} onClick={(event) => { event.preventDefault(); go(to); }} aria-label={`${property.title}（${property.prefecture}${property.municipality}）`}>
      {image ? <img src={image} alt="" loading="lazy" decoding="async"/> : <span className="explore-empty"/>}
      <span className="explore-price"><PriceTag property={property}/></span>
      {(property.images || []).length > 1 && <span className="explore-multi" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2"><path d="M7 4h12v12H7zM4 7v13h13"/></svg></span>}
      <span className="explore-hover"><b>{property.title}</b><small>{property.prefecture}{property.municipality}</small></span>
      {(property.status === "expired" || property.status === "sold") && <span className="listing-label">{property.status === "sold" ? "成約済み" : "掲載休止中"}</span>}
    </a>
  </li>;
}

import { useState } from "react";
import { CAT } from "../domain/constants";
import { money } from "../domain/format";
import type { Property } from "../domain/types";
import { AvailabilityBadge, CategoryTag, Link } from "./ui";
import { SpecialNoteBadges } from "./SpecialNoteTags";
import { normalizeSpecialNoteTags } from "../domain/specialNotes";

export function PropertyCard({ property, go, favorite, toggleFavorite, inCompare, toggleCompare }: {
  property: Property; go: (to: string) => void; favorite: boolean; toggleFavorite: (id: string) => void; inCompare?: boolean; toggleCompare?: (id: string) => void;
}) {
  const [popping, setPopping] = useState(false);
  return <article className="property-card"><div className="cover-button" onClick={() => go("/properties/" + property.id)} role="button" tabIndex={0} aria-label={property.title} onKeyDown={(event) => { if (event.key === "Enter") go("/properties/" + property.id); }}><Cover property={property}/></div>
    <div className="property-body">
      <div className="card-top"><CategoryTag category={property.category}/><AvailabilityBadge availability={property.availability}/><div className="card-top-actions"><button className={"favorite " + (favorite ? "is-favorite" : "") + (popping ? " is-popping" : "")} onClick={() => { if (!favorite) setPopping(true); toggleFavorite(property.id); }} onAnimationEnd={() => setPopping(false)} aria-pressed={favorite} aria-label={favorite ? "お気に入りを解除" : "お気に入りに追加"}>{favorite ? "♥" : "♡"}</button>{toggleCompare && <button className={"compare-toggle" + (inCompare ? " is-active" : "")} onClick={() => toggleCompare(property.id)} aria-label="比較に追加">{inCompare ? "✓" : "⇄"}</button>}</div></div>
      <Link go={go} to={"/properties/" + property.id} className="property-title">{property.title}</Link><p className="location">{property.prefecture} {property.municipality}</p><p className="price">{money(property.price)}</p>{property.ownerContribution > 0 && <p className="owner-contribution">所有者負担の目安　{money(property.ownerContribution)}</p>}
      <div className="fact-row"><span>{property.propertyType}</span>{property.floorPlan && <span>{property.floorPlan}</span>}{property.landArea && <span>土地 {property.landArea}㎡</span>}{property.occupancy && <span>{property.occupancy}</span>}</div>
      <SpecialNoteBadges tags={normalizeSpecialNoteTags(property.specialNoteTags, property.specialNotes)} limit={3} compact/>
      <div className="card-footer"><span>{property.isSample ? "掲載例" : "掲載申請"}</span><Link go={go} to={"/properties/" + property.id}>詳細を見る　→</Link></div>
    </div>
  </article>;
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

export function compareLabel(p: Property): string { return CAT[p.category]; }

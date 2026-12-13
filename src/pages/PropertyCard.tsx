import { useState } from "react";
import { CAT, money, type Property } from "../types";
import { AvailabilityBadge, CategoryTag, Link } from "../ui";
import { SpecialNoteBadges } from "../SpecialNoteTags";
import { normalizeSpecialNoteTags } from "../specialNotes";

export function PropertyCard({ property, go, favorite, toggleFavorite, inCompare, toggleCompare }: {
  property: Property; go: (to: string) => void; favorite: boolean; toggleFavorite: (id: string) => void; inCompare?: boolean; toggleCompare?: (id: string) => void;
}) {
  const [popping, setPopping] = useState(false);
  return <article className="property-card"><button className="cover-button" onClick={() => go("/properties/" + property.id)} aria-label={property.title}><Cover property={property}/></button>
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
  const [imageFailed, setImageFailed] = useState(false);
  const image = property.images?.[0];
  return <div className={"cover " + (property.category === "free" ? "cover-moss" : property.category === "bargain" ? "cover-clay" : "cover-blue") + (large ? " cover-large" : "")}>
    {image && !imageFailed ? <img src={image} alt={property.title} loading="lazy" decoding="async" onError={() => setImageFailed(true)}/> : <div className="cover-art"><div className="sun"></div><div className="hill hill-one"></div><div className="hill hill-two"></div><div className="house-shape"><span></span></div><div className="cover-caption"><span>{property.prefecture} · {property.municipality}</span><b>{property.propertyType}</b></div></div>}
    {property.isSample && <span className="cover-sample">サンプル</span>}
  </div>;
}

export function compareLabel(p: Property): string { return CAT[p.category]; }

import { LuCircleAlert, LuHeart } from "react-icons/lu";
import { unconfirmedCount } from "../domain/checklist";
import { isRent, listPrice, placeOf } from "../domain/rent";
import { problemTagsOf } from "../domain/conditionFields";
import { showsVerification, withoutVerifiedTags } from "../domain/verification";
import { CardVerifications } from "./Verification";
import { useState } from "react";
import { RentSummary } from "./RentSummary";
import { money } from "../domain/format";
import type { Property } from "../domain/types";
import { AvailabilityBadge, Link, PropertyStats } from "./ui";
import { KindTag } from "./Lease";
import { SpecialNoteBadges } from "./SpecialNoteTags";
import { normalizeSpecialNoteTags } from "../domain/specialNotes";
import { builtAgeLabel } from "../domain/builtAge";
import { isAiSampleImage, srcSetOf, thumbOf } from "../domain/sampleImages";

export function PropertyCard({ property, go, favorite, toggleFavorite }: {
  property: Property; go: (to: string) => void; favorite: boolean; toggleFavorite: (id: string) => void;
}) {
  const [popping, setPopping] = useState(false);
  return <article className="property-card"><div className="cover-button" onClick={() => go("/properties/" + property.id)} role="button" tabIndex={0} aria-label={property.title} onKeyDown={(event) => { if (event.key === "Enter") go("/properties/" + property.id); }}><Cover property={property}/>{(property.status === "expired" || property.status === "sold") && <span className="listing-label">{property.status === "sold" ? "成約済み" : "掲載休止中"}</span>}</div>
    <div className="property-body">
      <div className="card-top"><KindTag property={property}/><AvailabilityBadge availability={property.availability}/><div className="card-top-actions"><button className={"favorite " + (favorite ? "is-favorite" : "") + (popping ? " is-popping" : "")} onClick={() => { if (!favorite) setPopping(true); toggleFavorite(property.id); }} onAnimationEnd={() => setPopping(false)} aria-pressed={favorite} aria-label={favorite ? "「気になる」から外す" : "「気になる」に追加"} title={favorite ? "「気になる」から外す" : "「気になる」に追加"}><LuHeart className="icon" aria-hidden="true" fill={favorite ? "currentColor" : "none"}/></button></div></div>
      <Link go={go} to={"/properties/" + property.id} className="property-title">{property.title}</Link><p className="location">{placeOf(property)}</p><PropertyStats views={property.views} likes={property.likes} sample={property.isSample} className="card-stats"/><p className="price">{listPrice(property)}</p>{property.ownerContribution > 0 && <p className="owner-contribution">所有者負担の目安　{money(property.ownerContribution)}</p>}
      <div className="fact-row"><span>{property.propertyType}</span>{specOf(property).map((item) => <span key={item.label} className={item.key ? "is-key" : ""}>{item.label}</span>)}{property.occupancy && !isRent(property.category) && <span>{property.occupancy}</span>}</div>
      <RentSummary property={property}/>
      {showsVerification(property) && !property.summaryOnly && <CardVerifications property={property}/>}
      {!property.summaryOnly && <UnconfirmedChip property={property}/>}
      <SpecialNoteBadges tags={showsVerification(property) ? withoutVerifiedTags(problemTagsOf(property)) : problemTagsOf(property)} limit={3} compact/>
      <div className="card-footer"><span>{property.isSample ? "掲載例" : property.listingRole === "business" ? "事業者の投稿" : "個人の投稿"}</span><Link go={go} to={"/properties/" + property.id}>詳細を見る</Link></div>
    </div>
  </article>;
}

/** 一覧で大事な広さ・間取り・築年数（間取り・建物面積・築年数を強調）。 */
export function specOf(p: Property): { label: string; key?: boolean }[] {
  return [
    p.floorPlan ? { label: p.floorPlan, key: true } : null,
    p.buildingArea ? { label: `建物${p.buildingArea}㎡`, key: true } : null,
    builtAgeLabel(p.builtYear) ? { label: builtAgeLabel(p.builtYear), key: true } : null,
    p.landArea && !isRent(p.category) ? { label: `土地${p.landArea}㎡` } : null,
  ].filter((x): x is { label: string; key?: boolean } => Boolean(x));
}

/** 掲示板型の1行（写真・金額・場所・要点を詰めて、たくさん見比べられるように）。 */
export function PropertyRow({ property, go, favorite, toggleFavorite }: {
  property: Property; go: (to: string) => void; favorite: boolean; toggleFavorite: (id: string) => void;
}) {
  const image = (property.images || [])[0];
  const posted = property.publishedAt || property.createdAt;
  const date = posted ? new Date(posted) : null;
  const spec = specOf(property);
  const to = "/properties/" + property.id;
  return <li className={"board-row" + (property.summaryOnly || property.status === "sold" || property.status === "expired" ? " is-closed" : "")}>
    <a href={to} className="board-thumb" onClick={(event) => { event.preventDefault(); go(to); }} tabIndex={-1} aria-hidden="true">
      {image ? <img src={thumbOf(image)} alt="" width={480} height={360} loading="lazy" decoding="async" onError={(event) => { event.currentTarget.style.display = "none"; }}/> : <span>写真なし</span>}
      {isAiSampleImage(image) && <span className="image-kind-badge">イメージ画像</span>}
      {(property.images || []).length > 1 && <small>{property.images.length}枚</small>}
      {(property.status === "expired" || property.status === "sold") && <span className="listing-label">{property.status === "sold" ? "成約済み" : "掲載休止中"}</span>}
    </a>
    <div className="board-main">
      <div className="board-tags"><KindTag property={property}/><AvailabilityBadge availability={property.availability}/>{property.listingRole === "business" && <span className="poster-badge">事業者</span>}</div>
      <Link go={go} to={to} className="board-title">{property.title}</Link>
      <p className="board-price"><b>{listPrice(property)}</b>{property.ownerContribution > 0 && <small>＋所有者負担 {money(property.ownerContribution)}</small>}</p>
      {spec.length > 0 && <p className="board-spec">{spec.map((item) => <span key={item.label} className={item.key ? "is-key" : ""}>{item.label}</span>)}</p>}
      <p className="board-meta">{placeOf(property, "")} ・ {property.propertyType}</p>
      <RentSummary property={property} limit={2}/>
      {showsVerification(property) && !property.summaryOnly && property.status !== "sold" && <CardVerifications property={property}/>}
      {!property.summaryOnly && property.status !== "sold" && <UnconfirmedChip property={property}/>}
    </div>
    <div className="board-side">
      <button className={"favorite " + (favorite ? "is-favorite" : "")} onClick={() => toggleFavorite(property.id)} aria-pressed={favorite} aria-label={favorite ? "「気になる」から外す" : "「気になる」に追加"} title={favorite ? "「気になる」から外す" : "「気になる」に追加"}><LuHeart className="icon" aria-hidden="true" fill={favorite ? "currentColor" : "none"}/></button>
      {date && !Number.isNaN(date.getTime()) && <time dateTime={posted}>{date.getMonth() + 1}/{date.getDate()}</time>}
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
    {images.length ? <img key={images[current]} src={images[current]} srcSet={srcSetOf(images[current])} sizes={large ? "(min-width: 900px) 640px, 100vw" : "(min-width: 900px) 520px, 100vw"} width={1200} height={900} alt={(isAiSampleImage(images[current]) ? "イメージ画像（AI生成）：" : "") + property.title + " の画像" + (current + 1)} loading={large ? "eager" : "lazy"} decoding="async" onError={() => setFailed((all) => [...all, images[current]])}/> : <div className="cover-art"><div className="sun"></div><div className="hill hill-one"></div><div className="hill hill-two"></div><div className="house-shape"><span></span></div><div className="cover-caption"><span>{property.prefecture} · {property.municipality}</span><b>{property.propertyType}</b></div></div>}
    {isAiSampleImage(images[current]) ? <span className="cover-sample is-ai" title="AIで作ったイメージ画像です。実在の物件の写真ではありません。">イメージ画像（AI生成）</span>
      : property.isSample && <span className="cover-sample">サンプルイラスト</span>}
    {images.length > 1 && <>
      <button type="button" className="cover-arrow cover-arrow-prev" onClick={move(-1)} onPointerDown={(event) => event.stopPropagation()} aria-label="前の画像"><span>‹</span></button>
      <button type="button" className="cover-arrow cover-arrow-next" onClick={move(1)} onPointerDown={(event) => event.stopPropagation()} aria-label="次の画像"><span>›</span></button>
      <span className="cover-count">{current + 1} / {images.length}</span>
      <span className="cover-dots">{images.map((src, i) => <button type="button" key={src + i} className={"cover-dot" + (i === current ? " is-active" : "")} aria-label={`画像${i + 1}を表示`} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.preventDefault(); event.stopPropagation(); setIndex(i); }}/>)}</span>
    </>}
  </div>;
}


/** 取引の前に確かめたい項目のうち、未確認の数。 */
export function UnconfirmedChip({ property }: { property: Property }) {
  const count = unconfirmedCount(property);
  if (count === null) return null;
  return <span className={"unconfirmed-chip" + (count ? "" : " is-none")} title={(isRent(property.category) ? "契約の種類・修繕の分担・DIY・雨漏り・水回りなどのうち、" : "権利関係・境界・残置物・修繕履歴・雨漏りなどのうち、") + "記載がない・わからない項目の数"}>
    <LuCircleAlert className="icon" aria-hidden="true"/>{count ? `未確認 ${count}項目` : "未確認の項目なし"}
  </span>;
}

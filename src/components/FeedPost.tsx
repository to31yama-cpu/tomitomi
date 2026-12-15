// フィードの1投稿：投稿者・写真（値札つき）・ハート／トーク／共有・本文・ハッシュタグ。
import { useState } from "react";
import { hashtagsOf, posterOf, tagHref, timeAgo } from "../domain/hashtags";
import { initialCost, isRent, shortYen } from "../domain/rent";
import type { Property } from "../domain/types";
import { Link } from "./ui";
import { HeartIcon } from "./PropertyCard";

/** 写真の左下に重ねる値札（墨の地に山吹の数字）。 */
export function PriceTag({ property, large = false }: { property: Pick<Property, "category" | "price" | "rentUnit">; large?: boolean }) {
  const text = shortYen(Math.max(0, Number(property.price) || 0));
  const m = text.match(/^([\d.,]+)(.*)$/);
  const per = isRent(property.category) ? `／${property.rentUnit || "月"}` : "";
  return <span className={"price-tag" + (large ? " is-large" : "")}><b className="num">{m?.[1] ?? text}</b><b>{m?.[2]}</b>{per && <small>{per}</small>}</span>;
}

export function Avatar({ property, size = 34 }: { property: Property; size?: number }) {
  const poster = posterOf(property);
  return <span className={"avatar" + (poster.business ? " is-business" : "")} style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }} aria-hidden="true">{poster.initial}</span>;
}

export function PosterLine({ property, extra }: { property: Property; extra?: React.ReactNode }) {
  const poster = posterOf(property);
  return <div className="poster-line"><Avatar property={property}/><div className="poster-text"><b>{poster.name}</b>{poster.verified && <span className={"poster-verified" + (poster.business ? " is-business" : "")} title={poster.verified}><svg width="10" height="10" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10" fill="none" stroke="currentColor" strokeWidth="3.5"/></svg>{poster.verified}</span>}<small>{property.prefecture}{property.municipality}</small></div>{extra}</div>;
}

const icon = (d: string) => <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d}/></svg>;
export const TalkIcon = () => icon("M4 5h16v11H9l-5 4z");
export const ShareIcon = () => icon("M4 12l16-8-6 16-3-7z");

export async function shareProperty(property: Property, toast?: (m: string) => void) {
  const url = `${location.origin}/properties/${encodeURIComponent(property.id)}`;
  try {
    if (navigator.share) { await navigator.share({ title: property.title, url }); return; }
    await navigator.clipboard.writeText(url); toast?.("リンクをコピーしました。");
  } catch { /* 共有をやめたときは何もしない */ }
}

export function FeedPost({ property, go, favorite, toggleFavorite, toast }: { property: Property; go: (to: string) => void; favorite: boolean; toggleFavorite: (id: string) => void; toast?: (m: string) => void }) {
  const images = (property.images || []).filter(Boolean);
  const [index, setIndex] = useState(0);
  const [touchX, setTouchX] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const to = "/properties/" + property.id;
  const move = (delta: number) => setIndex((i) => (i + delta + images.length) % images.length);
  const rent = isRent(property.category);
  const meta = rent ? `初期費用 ${shortYen(initialCost(property))}` : property.landArea ? `土地 ${property.landArea}㎡` : property.floorPlan || property.propertyType;
  const text = (property.description || property.condition || "").replace(/\s+/g, " ").trim();
  return <article className="feed-post">
    <PosterLine property={property}/>
    <div className="feed-photo" onTouchStart={(e) => setTouchX(e.touches[0]?.clientX ?? null)} onTouchEnd={(e) => { if (touchX === null || images.length < 2) return; const dx = (e.changedTouches[0]?.clientX ?? touchX) - touchX; if (Math.abs(dx) > 40) move(dx < 0 ? 1 : -1); setTouchX(null); }}>
      <a href={to} onClick={(e) => { e.preventDefault(); go(to); }} aria-label={`${property.title}の詳細を見る`}>
        {images.length && !failed ? <img src={images[index]} alt={`${property.title}の写真${index + 1}`} loading="lazy" decoding="async" onError={() => setFailed(true)}/> : <span className="feed-photo-empty">写真はまだありません</span>}
      </a>
      <span className="feed-photo-price"><PriceTag property={property}/>{!rent && Number(property.price) === 0 && <span className="price-tag-note">譲ります</span>}</span>
      {images.length > 1 && <><span className="feed-photo-count">{index + 1}/{images.length}</span>
        <button type="button" className="feed-photo-arrow is-prev" onClick={() => move(-1)} aria-label="前の写真">‹</button>
        <button type="button" className="feed-photo-arrow is-next" onClick={() => move(1)} aria-label="次の写真">›</button></>}
      {(property.status === "sold" || property.status === "expired") && <span className="listing-label">{property.status === "sold" ? "成約済み" : "掲載休止中"}</span>}
    </div>
    {images.length > 1 && <div className="feed-dots" aria-hidden="true">{images.map((_, i) => <span key={i} className={i === index ? "is-on" : ""}/>)}</div>}
    <div className="feed-actions">
      <button type="button" className={"feed-action" + (favorite ? " is-on" : "")} onClick={() => toggleFavorite(property.id)} aria-pressed={favorite} aria-label={favorite ? "お気に入りを解除" : "お気に入りに追加"}><HeartIcon filled={favorite}/></button>
      <button type="button" className="feed-action" onClick={() => go(to + "#inquiry")} aria-label="トークで問い合わせる"><TalkIcon/></button>
      <button type="button" className="feed-action" onClick={() => void shareProperty(property, toast)} aria-label="共有する"><ShareIcon/></button>
      <span className="feed-meta">{meta}</span>
    </div>
    <div className="feed-body">
      <p className="feed-likes">お気に入り {property.likes || 0}人</p>
      <p className="feed-caption"><Link go={go} to={to} className="feed-title">{property.title}</Link>{text && <>　<span className="feed-text">{text}</span></>}</p>
      <p className="feed-tags">{hashtagsOf(property).map((tag) => <Link key={tag.label} go={go} to={tagHref(tag)}>#{tag.label}</Link>)}</p>
      <p className="feed-time">{timeAgo(property.publishedAt || property.createdAt)}</p>
    </div>
  </article>;
}

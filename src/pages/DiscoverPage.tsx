import { useRef, useState, type PointerEvent, type KeyboardEvent } from "react";
import type { Property } from "../types";
import { Breadcrumbs, CategoryTag } from "../ui";
import { Cover } from "./PropertyCard";

export function DiscoverPage({ go, properties, favorites, toggleFavorite, skipped, setSkipped }: {
  go: (to: string) => void;
  properties: Property[];
  favorites: string[];
  toggleFavorite: (id: string) => void;
  skipped: string[];
  setSkipped: (ids: string[]) => void;
}) {
  const [seen, setSeen] = useState<string[]>([]);
  const [feedback, setFeedback] = useState("");
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const pool = properties.filter((property) => !skipped.includes(property.id) && !favorites.includes(property.id) && !seen.includes(property.id));
  const property = pool[0];

  const decide = (direction: "like" | "skip") => {
    if (!property) return;
    if (direction === "like") {
      if (!favorites.includes(property.id)) toggleFavorite(property.id);
      setFeedback("気になるリストに保存しました ♡");
    } else {
      setSkipped([...skipped, property.id]);
      setFeedback("今回はパスしました。あとで戻せます");
    }
    setSeen((ids) => [...ids, property.id]);
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => { dragStart.current = { x: event.clientX, y: event.clientY }; };
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    if (!dragStart.current) return;
    const dx = event.clientX - dragStart.current.x;
    const dy = event.clientY - dragStart.current.y;
    dragStart.current = null;
    if (Math.abs(dx) > 85 && Math.abs(dx) > Math.abs(dy) * 1.15) decide(dx > 0 ? "like" : "skip");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(event.target.tagName)) return;
    if (event.key === "ArrowRight") { event.preventDefault(); decide("like"); }
    if (event.key === "ArrowLeft") { event.preventDefault(); decide("skip"); }
  };

  return <div className="wrap page-wrap discover-page">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "家と出会う" }]} />
    <div className="discover-heading">
      <div><div className="kicker">MEET YOUR NEXT HOME</div><h1>家と出会う</h1><p>写真を見ながら、気になる家を選んでみよう。</p></div>
      <button className="text-link" onClick={() => go("/listings")}>条件でじっくり探す　→</button>
    </div>
    <div className="discover-layout">
      <aside className="discover-side"><span className="discover-spark">♡</span><h2>ピンときたら、<br/>気になる。</h2><p>右へスワイプすると「気になる」に保存。左へスワイプすると今回はパス。保存した家はマイページから見返せます。</p><div className="discover-count"><b>{favorites.length}</b><span>気になる家</span><button onClick={() => go("/favorites")}>リストを見る　→</button></div><small>選択内容はこのブラウザーに保存され、掲載者には通知されません。気持ちを伝えるときは物件詳細から問い合わせフォームをご利用ください。</small></aside>
      <div className="discover-stage" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onKeyDown={onKeyDown} tabIndex={0} aria-label="物件カード。右矢印で気になる、左矢印でパスできます。">
        {property ? <>
          <article className="deck-card" aria-live="polite">
            <button type="button" className="deck-cover" aria-label={`${property.title}の詳細を見る`} onClick={() => go("/properties/" + property.id)}><Cover property={property} large/></button>
            <div className="deck-body">
              <div className="deck-tags"><CategoryTag category={property.category}/>{property.isSample && <span className="tag tag-sample">掲載例</span>}</div>
              <p className="deck-location">{property.prefecture} · {property.municipality}</p>
              <h2>{property.title}</h2>
              <strong className="deck-price">{property.category === "paid-takeover" ? `費用負担 ${new Intl.NumberFormat("ja-JP").format(property.price)}円` : property.price === 0 ? "0円譲渡" : new Intl.NumberFormat("ja-JP").format(property.price) + "円"}</strong>
              <div className="deck-facts">{property.propertyType}{property.floorPlan ? `　·　${property.floorPlan}` : ""}{property.landArea ? `　·　土地 ${property.landArea}㎡` : ""}</div>
              <p className="deck-condition">{property.condition}</p>
              <button className="deck-detail" onClick={() => go("/properties/" + property.id)}>この家をもう少し見る　→</button>
            </div>
          </article>
          <div className="deck-actions" aria-label="物件への反応">
            <button className="deck-pass" onClick={() => decide("skip")} aria-label="今回はパス">×<span>今回はパス</span></button>
            <span className="deck-position">あと {pool.length} 件</span>
            <button className="deck-like" onClick={() => decide("like")} aria-label="気になる">♡<span>気になる</span></button>
          </div>
          <p className="deck-swipe-hint">← パス　·　写真を左右にスワイプ　·　気になる →</p>
          {feedback && <p className="deck-feedback" role="status">{feedback}</p>}
        </> : <div className="deck-empty"><span>✧</span><h2>{properties.length === 0 ? "出会いを準備中です" : "今日はここまで"}</h2><p>{properties.length === 0 ? "公開中の物件が掲載されると、ここにカードが並びます。" : "見ていない家をすべて見ました。条件を変えて探すか、スキップした家を見返せます。"}</p><div className="deck-empty-actions">{skipped.length > 0 && <button className="button button-outline" onClick={() => go("/favorites")}>パスした家を見返す</button>}<button className="button button-dark" onClick={() => { setSeen([]); setFeedback(""); }}>最初から見る</button><button className="button button-outline" onClick={() => go("/listings")}>条件で探す</button></div></div>}
      </div>
    </div>
    <div className="discover-notice">写真・価格・物件状態は掲載者の申告による情報です。掲載例はすべて架空のサンプルです。現地・権利・費用などは当事者間でご確認ください。</div>
  </div>;
}

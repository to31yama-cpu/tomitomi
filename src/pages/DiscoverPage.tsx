import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type KeyboardEvent, type MouseEvent, type AnimationEvent } from "react";
import { CAT } from "../domain/constants";
import { money } from "../domain/format";
import type { Category, Property } from "../domain/types";
import { Breadcrumbs, CategoryTag, PropertyStats } from "../components/ui";
import { Cover } from "../components/PropertyCard";
import { SpecialNoteBadges } from "../components/SpecialNoteTags";
import { normalizeSpecialNoteTags } from "../domain/specialNotes";

export function DiscoverPage({ go, properties, favorites, toggleFavorite, skipped, setSkipped }: {
  go: (to: string) => void;
  properties: Property[];
  favorites: string[];
  toggleFavorite: (id: string) => void;
  skipped: string[];
  setSkipped: (ids: string[]) => void;
}) {
  const [seen, setSeen] = useState<string[]>([]);
  const [replay, setReplay] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [dragX, setDragX] = useState(0);
  const [dragY, setDragY] = useState(0);
  const [leaving, setLeaving] = useState<"like" | "skip" | null>(null);
  const [pressed, setPressed] = useState<"like" | "skip" | null>(null);
  const [celebrating, setCelebrating] = useState<"like" | "skip" | null>(null);
  const [filterCategory, setFilterCategory] = useState<Category | "all">("all");
  const [filterMunicipality, setFilterMunicipality] = useState("all");
  const [filterType, setFilterType] = useState("all");
  const [filterMaxPrice, setFilterMaxPrice] = useState("all");
  const celebrateTimer = useRef<number | null>(null);
  const dragStart = useRef<{ x: number; y: number; pointerId: number; time: number } | null>(null);
  const draggedRef = useRef(false);
  const municipalities = [...new Set(properties.map((property) => property.municipality).filter(Boolean))];
  const propertyTypes = [...new Set(properties.map((property) => property.propertyType).filter(Boolean))];
  const filtered = properties.filter((property) =>
    (filterCategory === "all" || property.category === filterCategory) &&
    (filterMunicipality === "all" || property.municipality === filterMunicipality) &&
    (filterType === "all" || property.propertyType === filterType) &&
    (filterMaxPrice === "all" || property.price <= Number(filterMaxPrice)));
  const filterActive = filterCategory !== "all" || filterMunicipality !== "all" || filterType !== "all" || filterMaxPrice !== "all";
  const changeFilter = (apply: () => void) => { apply(); setSeen([]); setReplay(true); setFeedback(""); };
  const clearFilters = () => changeFilter(() => { setFilterCategory("all"); setFilterMunicipality("all"); setFilterType("all"); setFilterMaxPrice("all"); });
  // 最初から見る（replay）では、保存済み・パス済みも含めて全件をもう一度出す
  const pool = filtered.filter((property) => replay
    ? !seen.includes(property.id)
    : !skipped.includes(property.id) && !favorites.includes(property.id) && !seen.includes(property.id));
  const property = pool[0];
  const nextProperty = pool[1];
  const SWIPE_THRESHOLD = 85;
  const dragProgress = leaving || celebrating ? 1 : Math.min(1, Math.abs(dragX) / SWIPE_THRESHOLD);
  const dragDirection = leaving ?? celebrating ?? (dragX > 0 ? "like" : dragX < 0 ? "skip" : null);
  const isReady = !leaving && Math.abs(dragX) >= SWIPE_THRESHOLD;

  useEffect(() => () => {
    if (celebrateTimer.current) window.clearTimeout(celebrateTimer.current);
  }, []);

  const decide = (direction: "like" | "skip", viaSwipe = false) => {
    if (!property || leaving || celebrating) return;
    draggedRef.current = true;
    setPressed(direction);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(12);
    if (viaSwipe) {
      // スワイプではドラッグ中に画像上の表示を見せているので、そのまま飛ばす
      setLeaving(direction);
    } else {
      // ボタン・キー操作では、まず画像中央に大きく表示してから飛ばす
      setCelebrating(direction);
      celebrateTimer.current = window.setTimeout(() => {
        setCelebrating(null);
        setLeaving(direction);
      }, 420);
    }
  };
  const finishDecision = (event: AnimationEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget || !leaving || !property) return;
    const direction = leaving;
    if (direction === "like") {
      if (!favorites.includes(property.id)) toggleFavorite(property.id);
      setFeedback("気になるリストに保存しました ♡");
    } else {
      if (!skipped.includes(property.id)) setSkipped([...skipped, property.id]);
      setFeedback("今回はパスしました。あとで戻せます");
    }
    setSeen((ids) => [...ids, property.id]);
    setLeaving(null);
    setCelebrating(null);
    setPressed(null);
    setDragX(0);
    setDragY(0);
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (leaving || celebrating) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    // ボタン類の上ではドラッグを始めない（ポインターキャプチャがクリックを奪うため）
    if (event.target instanceof HTMLElement && event.target.closest(".deck-actions, .deck-detail, .deck-empty-actions, .cover-arrow, .cover-dot, .discover-filters")) return;
    dragStart.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId, time: event.timeStamp };
    draggedRef.current = false;
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const start = dragStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      draggedRef.current = true;
      setDragX(dx);
      setDragY(Math.max(-36, Math.min(48, dy * 0.35)));
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      if (event.cancelable) event.preventDefault();
    }
  };
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const start = dragStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const horizontal = Math.abs(dx) > Math.abs(dy) * 1.15;
    const velocity = Math.abs(dx) / Math.max(1, event.timeStamp - start.time);
    dragStart.current = null;
    if (horizontal && Math.abs(dx) > 12) draggedRef.current = true;
    if (horizontal && (Math.abs(dx) > SWIPE_THRESHOLD || (Math.abs(dx) > 42 && velocity > 0.55))) decide(dx > 0 ? "like" : "skip", true);
    else { setDragX(0); setDragY(0); }
  };
  const onPointerCancel = (event: PointerEvent<HTMLElement>) => {
    if (dragStart.current?.pointerId !== event.pointerId) return;
    dragStart.current = null;
    setDragX(0);
    setDragY(0);
  };
  const openCard = (event: MouseEvent<HTMLElement>) => {
    if (draggedRef.current) {
      event.preventDefault();
      event.stopPropagation();
      draggedRef.current = false;
      return;
    }
    if (property) go("/properties/" + property.id);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(event.target.tagName)) return;
    if (event.key === "ArrowRight") { event.preventDefault(); decide("like"); }
    if (event.key === "ArrowLeft") { event.preventDefault(); decide("skip"); }
  };

  const renderCard = (item: Property, isNext: boolean) => (
    <article
      key={item.id}
      className={"deck-card" + (isNext ? " is-next" : "") + (!isNext && dragX !== 0 && !leaving ? " is-dragging" : "") + (!isNext && leaving ? ` is-throwing-${leaving}` : "") + (!isNext && isReady ? ` is-ready-${dragDirection}` : "") + (!isNext && celebrating ? ` is-celebrating-${celebrating}` : "")}
      style={!isNext && dragX !== 0 ? { transform: `translate3d(${dragX}px,${dragY}px,0) rotate(${Math.max(-14, Math.min(14, dragX / 18))}deg)` } : undefined}
      onAnimationEnd={isNext ? undefined : finishDecision}
      aria-hidden={isNext || undefined}
      aria-live={isNext ? undefined : "polite"}
    >
      {!isNext && dragDirection && (leaving || celebrating || Math.abs(dragX) > 12) && (
        <span
          className={`deck-drag-stamp ${dragDirection === "like" ? "is-like" : "is-pass"}${isReady || leaving || celebrating ? " is-ready" : ""}`}
          style={{
            opacity: 0.25 + dragProgress * 0.75,
            transform: `rotate(${dragDirection === "like" ? -12 : 12}deg) scale(${0.78 + dragProgress * 0.42})`,
          }}
          aria-hidden="true"
        >{dragDirection === "like" ? "気になる ♥" : "今回はパス ×"}</span>
      )}
      {!isNext && dragDirection && (leaving || celebrating || Math.abs(dragX) > 12) && <>
        <div className={`deck-image-tint is-${dragDirection}`} style={{ opacity: 0.15 + dragProgress * 0.55 }} aria-hidden="true" />
        <div
          className={`deck-image-icon is-${dragDirection}${celebrating ? " is-celebrating" : ""}`}
          style={celebrating ? undefined : {
            opacity: 0.35 + dragProgress * 0.65,
            transform: `translate(-50%,-50%) scale(${0.55 + dragProgress * 0.65}) rotate(${dragDirection === "like" ? -8 : 8}deg)`,
          }}
          aria-hidden="true"
        >{dragDirection === "like" ? "♥" : "×"}</div>
        {celebrating === "like" && [0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={`deck-image-burst heart-burst-${i}`} aria-hidden="true">♥</i>)}
      </>}
      <div className="deck-cover" aria-label={`${item.title}の詳細を見る`} onClick={isNext ? undefined : openCard}><Cover property={item} large/></div>
      <div className="deck-body">
        <div className="deck-tags"><CategoryTag category={item.category}/>{item.isSample && <span className="tag tag-sample">掲載例</span>}</div>
        <p className="deck-location">{item.prefecture} · {item.municipality}</p>
        <h2>{item.title}</h2>
        <strong className="deck-price">{money(item.price)}</strong><PropertyStats views={item.views} likes={item.likes} className="deck-stats"/>{item.ownerContribution > 0 && <small className="deck-contribution">所有者の費用負担目安 {money(item.ownerContribution)}</small>}
        <div className="feed-post-conditions deck-conditions">
          <div className="feed-condition-row" aria-label="物件の条件">
            {item.propertyType && <span className="feed-condition-chip">{item.propertyType}</span>}
            {item.floorPlan && <span className="feed-condition-chip">間取り {item.floorPlan}</span>}
            {item.landArea && <span className="feed-condition-chip">土地 {item.landArea}㎡</span>}
            {item.buildingArea && <span className="feed-condition-chip">建物 {item.buildingArea}㎡</span>}
            {item.occupancy && <span className="feed-condition-chip">{item.occupancy}</span>}
          </div>
          <div className="feed-condition-row feed-condition-row-notes">
            {normalizeSpecialNoteTags(item.specialNoteTags, item.specialNotes).length
              ? <SpecialNoteBadges tags={normalizeSpecialNoteTags(item.specialNoteTags, item.specialNotes)} limit={4} compact/>
              : <><span className="feed-condition-chip is-soft">引渡し {item.handover || "相談"}</span>{item.parking && <span className="feed-condition-chip is-soft">{item.parking.includes("なし") ? "駐車場なし" : "駐車場あり"}</span>}</>}
          </div>
        </div>
        <p className="deck-condition">{item.condition}</p>
        <button className="deck-detail" tabIndex={isNext ? -1 : undefined} onClick={isNext ? undefined : () => go("/properties/" + item.id)}>この家をもう少し見る　→</button>
      </div>
    </article>
  );

  return <div className="wrap page-wrap discover-page">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "家と出会う" }]} />
    <div className="discover-heading">
      <div><h1>家と出会う</h1><p>気になる家を保存</p></div>
      <button className="text-link" onClick={() => go("/listings")}>条件で探す　→</button>
    </div>
    <div className="discover-filters" aria-label="表示する家の条件">
      <div className="discover-filter-chips">
        <button type="button" className={"discover-chip" + (filterCategory === "all" ? " is-active" : "")} onClick={() => changeFilter(() => setFilterCategory("all"))}>すべて</button>
        {(Object.entries(CAT) as [Category, string][]).map(([value, label]) => <button type="button" key={value} className={"discover-chip" + (filterCategory === value ? " is-active" : "")} onClick={() => changeFilter(() => setFilterCategory(value))}>{label}</button>)}
      </div>
      <select aria-label="市町村" value={filterMunicipality} onChange={(event) => changeFilter(() => setFilterMunicipality(event.target.value))}>
        <option value="all">市町村：すべて</option>
        {municipalities.map((name) => <option key={name} value={name}>{name}</option>)}
      </select>
      <select aria-label="物件種別" value={filterType} onChange={(event) => changeFilter(() => setFilterType(event.target.value))}>
        <option value="all">種別：すべて</option>
        {propertyTypes.map((name) => <option key={name} value={name}>{name}</option>)}
      </select>
      <select aria-label="価格の上限" value={filterMaxPrice} onChange={(event) => changeFilter(() => setFilterMaxPrice(event.target.value))}>
        <option value="all">価格：すべて</option>
        <option value="0">0円のみ</option>
        <option value="1000000">100万円まで</option>
        <option value="3000000">300万円まで</option>
        <option value="5000000">500万円まで</option>
      </select>
      <span className="discover-filter-count">{filtered.length}件</span>
      {filterActive && <button type="button" className="text-link" onClick={clearFilters}>クリア</button>}
    </div>
    <div className="discover-layout">
      <aside className="discover-side"><span className="discover-spark">♡</span><h2>ピンときたら、気になる。</h2><p>右へドラッグで保存、左でパス。</p><div className="discover-count"><b>{favorites.length}</b><span>♡ 保存</span><button onClick={() => go("/favorites")}>見る　→</button></div></aside>
      <div className="discover-stage" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onKeyDown={onKeyDown} tabIndex={0} aria-label="物件カード。カードを左右にドラッグするか、右矢印で気になる、左矢印でパスできます。">
        {property ? <>
          <div className="deck-stack" style={{ "--deck-progress": dragProgress } as CSSProperties}>
            {nextProperty && renderCard(nextProperty, true)}
            {renderCard(property, false)}
          </div>
          <div className="deck-actions" aria-label="物件への反応">
            <button className={"deck-pass" + (pressed === "skip" ? " is-pressed" : "")} onClick={() => decide("skip")} disabled={Boolean(leaving || celebrating)} aria-label="今回はパス">×<span>今回はパス</span></button>
            <span className="deck-position">あと {pool.length} 件</span>
            <button className={"deck-like" + (pressed === "like" ? " is-pressed" : "")} onClick={() => decide("like")} disabled={Boolean(leaving || celebrating)} aria-label="気になる">
              <span className="deck-like-heart">{pressed === "like" ? "♥" : "♡"}</span><span>気になる</span>
              {pressed === "like" && [0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={`heart-burst heart-burst-${i}`} aria-hidden="true">♥</i>)}
            </button>
          </div>
          <p className={"deck-swipe-hint" + (isReady ? ` is-ready-${dragDirection}` : "")}>{isReady ? (dragDirection === "like" ? "離すと「気になる」に保存 ♥" : "離すとパスします ×") : "← パス　·　カードを左右にドラッグ／スワイプ　·　気になる →"}</p>
          {feedback && <p key={feedback + seen.length} className="deck-feedback" role="status">{feedback}</p>}
        </> : <div className="deck-empty"><span>✧</span><h2>{filtered.length === 0 ? "条件に合う家がありません" : "今日はここまで"}</h2><p>{filtered.length === 0 ? "条件をゆるめてみてください。" : "見ていない家をすべて見ました。条件を変えて探すか、スキップした家を見返せます。"}</p><div className="deck-empty-actions">{filterActive && <button className="button button-outline" onClick={clearFilters}>条件をクリア</button>}{skipped.length > 0 && <button className="button button-outline" onClick={() => go("/favorites")}>パスした家を見返す</button>}<button className="button button-dark" onClick={() => { setSeen([]); setReplay(true); setFeedback("最初から見直せます"); }}>最初から見る</button><button className="button button-outline" onClick={() => go("/listings")}>条件で探す</button></div></div>}
      </div>
    </div>
    <div className="discover-notice">掲載例は架空サンプル</div>
  </div>;
}

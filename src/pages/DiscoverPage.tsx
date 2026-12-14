import { useEffect, useRef, useState, type PointerEvent, type KeyboardEvent, type MouseEvent } from "react";
import { CAT } from "../domain/constants";
import { money } from "../domain/format";
import type { Category, Property } from "../domain/types";
import { Breadcrumbs, CategoryTag, PropertyStats } from "../components/ui";
import { Cover } from "../components/PropertyCard";
import { SpecialNoteBadges } from "../components/SpecialNoteTags";
import { normalizeSpecialNoteTags } from "../domain/specialNotes";

/*
 * 「家と出会う」：1件ずつ大きく見ていくカード表示。
 *
 * 法的リスクを下げるための設計（docs/legal-review.md 参照）：
 * - 右へ動かすと「気になる」に保存、左へ動かすと「今回はパス」。同じことはボタンでもできる。
 * - 他社の米国特許（US 9,733,811）の請求項は「お互いが好意を示したときだけ連絡できる（相互マッチ）」ことを
 *   条件にしている。このサイトは掲載者が閲覧者を選び返す仕組みを持たず、保存は自分用のメモにすぎない。
 *   ★「相互マッチ」（双方の いいね で初めてトーク可能になる等）は追加しないこと。
 * - 見た目を寄せない：カードを傾けて投げ飛ばす演出、カードに斜めのスタンプを押す演出、カードの束の重ね表示は使わない。
 */
export function DiscoverPage({ go, properties, favorites, toggleFavorite, skipped, setSkipped }: {
  go: (to: string) => void;
  properties: Property[];
  favorites: string[];
  toggleFavorite: (id: string) => void;
  skipped: string[];
  setSkipped: (ids: string[]) => void;
}) {
  const [index, setIndex] = useState(0);
  const [replay, setReplay] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [dragX, setDragX] = useState(0);
  const [enter, setEnter] = useState<"next" | "prev" | "">("");
  const [pressed, setPressed] = useState<"like" | "skip" | null>(null);
  const [filterCategory, setFilterCategory] = useState<Category | "all">("all");
  const [filterMunicipality, setFilterMunicipality] = useState("all");
  const [filterType, setFilterType] = useState("all");
  const [filterMaxPrice, setFilterMaxPrice] = useState("all");
  // この画面を開いた時点ですでに保存していた家は、最初は出さない（「最初から見る」で全件）
  const savedAtOpen = useRef(favorites);
  const pressTimer = useRef<number | null>(null);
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
  const changeFilter = (apply: () => void) => { apply(); setIndex(0); setReplay(true); setFeedback(""); };
  const clearFilters = () => changeFilter(() => { setFilterCategory("all"); setFilterMunicipality("all"); setFilterType("all"); setFilterMaxPrice("all"); });
  const deck = filtered.filter((property) => replay
    ? true
    : !skipped.includes(property.id) && !savedAtOpen.current.includes(property.id));
  const property = deck[index];
  const isSaved = Boolean(property && favorites.includes(property.id));
  const MOVE_THRESHOLD = 70;

  useEffect(() => () => { if (pressTimer.current) window.clearTimeout(pressTimer.current); }, []);

  const move = (step: 1 | -1) => {
    const target = index + step;
    if (target < 0 || target > deck.length) return;
    setEnter(step === 1 ? "next" : "prev");
    setIndex(target);
    setDragX(0);
  };
  const flash = (kind: "like" | "skip") => {
    setPressed(kind);
    if (pressTimer.current) window.clearTimeout(pressTimer.current);
    pressTimer.current = window.setTimeout(() => setPressed(null), 520);
  };
  const save = () => {
    if (!property) return;
    if (isSaved) { toggleFavorite(property.id); setFeedback("「気になる」から外しました"); return; }
    toggleFavorite(property.id);
    flash("like");
    setFeedback("気になるリストに保存しました ♡");
  };
  const pass = () => {
    if (!property) return;
    flash("skip");
    if (!skipped.includes(property.id)) setSkipped([...skipped, property.id]);
    setFeedback("今回はパスしました。あとで戻せます");
    // 「最初から見る」中はカードが残るので次へ進む。それ以外は一覧から外れるので位置はそのまま
    if (replay) move(1); else setEnter("next");
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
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
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId);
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
    // 右へ動かすと保存して次へ、左へ動かすとパスして次へ
    if (property && horizontal && (Math.abs(dx) > MOVE_THRESHOLD || (Math.abs(dx) > 40 && velocity > 0.55))) {
      setDragX(0);
      if (dx > 0) { if (!isSaved) { toggleFavorite(property.id); flash("like"); } setFeedback("気になるリストに保存しました ♡"); move(1); }
      else pass();
    } else setDragX(0);
  };
  const onPointerCancel = (event: PointerEvent<HTMLElement>) => {
    if (dragStart.current?.pointerId !== event.pointerId) return;
    dragStart.current = null;
    setDragX(0);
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
    if (event.key === "ArrowRight") { event.preventDefault(); move(1); }
    if (event.key === "ArrowLeft") { event.preventDefault(); move(-1); }
  };

  const renderCard = (item: Property) => (
    <article
      key={item.id}
      className={"deck-card" + (dragX !== 0 ? " is-dragging" : "") + (enter ? ` is-enter-${enter}` : "") + (favorites.includes(item.id) ? " is-saved" : "")}
      style={dragX !== 0 ? { transform: `translate3d(${dragX * 0.6}px,0,0)` } : undefined}
      onAnimationEnd={(event) => { if (event.target === event.currentTarget) setEnter(""); }}
      aria-live="polite"
    >
      {favorites.includes(item.id) && <span className="deck-saved-mark">♥ 保存済み</span>}
      <div className="deck-cover" aria-label={`${item.title}の詳細を見る`} onClick={openCard}><Cover property={item} large/></div>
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
        <button className="deck-detail" onClick={() => go("/properties/" + item.id)}>この家をもう少し見る　→</button>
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
      <aside className="discover-side"><span className="discover-spark">♡</span><h2>ピンときたら、気になる。</h2><p>右へ動かすと保存、左へ動かすとパス。ボタンでも選べます。</p><div className="discover-count"><b>{favorites.length}</b><span>♡ 保存</span><button onClick={() => go("/favorites")}>見る　→</button></div></aside>
      <div className="discover-stage" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onKeyDown={onKeyDown} tabIndex={0} aria-label="物件カード。カードを右へ動かすと保存、左へ動かすとパス。左右の矢印キーで前後の家に移ります。">
        {property ? <>
          <div className="deck-stack">{renderCard(property)}</div>
          <div className="deck-actions" aria-label="物件への反応">
            <button type="button" className="deck-nav" onClick={() => move(-1)} disabled={index === 0} aria-label="前の家">‹<span>前へ</span></button>
            <button type="button" className={"deck-pass" + (pressed === "skip" ? " is-pressed" : "")} onClick={pass}>今回はパス</button>
            <button type="button" className={"deck-like" + (isSaved ? " is-saved" : "") + (pressed === "like" ? " is-pressed" : "")} onClick={save} aria-pressed={isSaved}>
              <span className="deck-like-heart" aria-hidden="true">{isSaved ? "♥" : "♡"}</span>{isSaved ? "保存済み" : "気になる"}
              {pressed === "like" && [0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={`heart-burst heart-burst-${i}`} aria-hidden="true">♥</i>)}
            </button>
            <button type="button" className="deck-nav" onClick={() => move(1)} aria-label="次の家">›<span>次へ</span></button>
          </div>
          <p className="deck-position">{index + 1} / {deck.length} 件</p>
          <p className={"deck-swipe-hint" + (Math.abs(dragX) >= MOVE_THRESHOLD ? (dragX > 0 ? " is-ready-like" : " is-ready-skip") : "")}>{Math.abs(dragX) >= MOVE_THRESHOLD ? (dragX > 0 ? "離すと「気になる」に保存 ♡" : "離すとパスします") : "← パス　·　カードを左右に動かす　·　気になる →"}</p>
          {feedback && <p key={feedback + index} className="deck-feedback" role="status">{feedback}</p>}
        </> : <div className="deck-empty"><span>✧</span><h2>{filtered.length === 0 ? "条件に合う家がありません" : "今日はここまで"}</h2><p>{filtered.length === 0 ? "条件をゆるめてみてください。" : "見ていない家をすべて見ました。条件を変えて探すか、パスした家を見返せます。"}</p><div className="deck-empty-actions">{index > 0 && <button className="button button-outline" onClick={() => move(-1)}>‹ ひとつ前の家へ</button>}{filterActive && <button className="button button-outline" onClick={clearFilters}>条件をクリア</button>}{skipped.length > 0 && <button className="button button-outline" onClick={() => go("/favorites")}>パスした家を見返す</button>}<button className="button button-dark" onClick={() => { setIndex(0); setReplay(true); setFeedback("最初から見直せます"); }}>最初から見る</button><button className="button button-outline" onClick={() => go("/listings")}>条件で探す</button></div></div>}
      </div>
    </div>
    <div className="discover-notice">掲載例は架空サンプル</div>
  </div>;
}

import { LuCheck, LuHeart, LuHouse, LuMinus, LuUndo2, LuX } from "react-icons/lu";
import { listPrice, shortYen } from "../domain/rent";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type MouseEvent, type TransitionEvent } from "react";
import { LuArrowLeft, LuArrowRight, LuCornerDownLeft, LuListFilter, LuRotateCcw } from "react-icons/lu";
import { CAT } from "../domain/constants";
import { money } from "../domain/format";
import type { Category, Property } from "../domain/types";
import { Breadcrumbs, PropertyStats } from "../components/ui";
import { Cover, UnconfirmedChip } from "../components/PropertyCard";
import { QuickChecks } from "../components/Verification";
import { showsVerification } from "../domain/verification";
import { initialCost, placeOf } from "../domain/rent";
import { normalizeSpecialNoteTags } from "../domain/specialNotes";
import { builtAgeLabel } from "../domain/builtAge";
import { inScope, RENT_ONLY_MODE } from "../domain/scope";
import { KindTag } from "../components/Lease";
import { LEASE_TYPES } from "../domain/lease";

/*
 * 「家と出会う」：カードを指で動かして、右で「気になる」に保存、左で「今回はパス」。
 *
 * 法的リスクを下げるための線引き（docs/legal-review.md 参照）：
 * - 他社の米国特許（US 9,733,811）の請求項は「お互いが好意を示したときだけ連絡できる（相互マッチ）」ことを
 *   条件にしている。このサイトは掲載者が閲覧者を選び返す仕組みを持たず、保存は自分用のメモにすぎない。
 *   ★「相互マッチ」（双方の いいね で初めてトーク可能になる等）は追加しないこと。
 * - 動き（指に付いて傾き、離すと飛んでいく）は多くのアプリにある一般的な操作。
 *   見た目は寄せない：英語の「LIKE / NOPE」風の枠付き斜めスタンプ、丸い × と ♥ のボタン、上スワイプの特別ないいね、
 *   有料の「巻き戻し」等の名称は使わない。表示は日本語の角丸ラベルと横長ボタン、色はサイトのオレンジ／緑。
 */
type Decision = "like" | "skip";
const DECIDE_DISTANCE = 110;   // これ以上動かして離すと決定
// ボタン・キーで選んだときの動き：ゆっくり横へ動かして印を見せ（MOVE）、少し止めて（HOLD）、ゆっくり出ていく（LEAVE）
const DEMO_MOVE_MS = 520;
const DEMO_HOLD_MS = 760;
const LEAVE_SLOW_MS = 620;
const DECIDE_VELOCITY = 0.6;   // 速く払ったときは短い距離でも決定（px/ms）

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
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false });
  const [leaving, setLeaving] = useState<{ dir: Decision; x: number; y: number; rotate: number; slow?: boolean } | null>(null);
  /** ボタン・キーで選んだとき、指で動かしたように見せる途中（スワイプできることを伝える） */
  const [demo, setDemo] = useState<Decision | null>(null);
  const demoTimer = useRef<number | null>(null);
  const [pressed, setPressed] = useState<Decision | null>(null);
  const [history, setHistory] = useState<{ id: string; dir: Decision; index: number; wasSaved: boolean }[]>([]);
  const [filterCategory, setFilterCategory] = useState<Category | "all">("all");
  const [filterLease, setFilterLease] = useState("all");
  const [filterMunicipality, setFilterMunicipality] = useState("all");
  const [filterType, setFilterType] = useState("all");
  const [filterMaxPrice, setFilterMaxPrice] = useState("all");
  // この画面を開いた時点ですでに保存していた家は、最初は出さない（「最初から見る」で全件）
  const savedAtOpen = useRef(favorites);
  const pressTimer = useRef<number | null>(null);
  const leaveTimer = useRef<number | null>(null);
  const dragStart = useRef<{ x: number; y: number; pointerId: number; time: number; locked: "x" | "y" | null } | null>(null);
  const draggedRef = useRef(false);
  const cardWidth = useRef(360);
  const municipalities = [...new Set(properties.map((property) => property.municipality).filter(Boolean))];
  const propertyTypes = [...new Set(properties.map((property) => property.propertyType).filter(Boolean))];
  const filtered = properties.filter((property) =>
    (filterCategory === "all" || property.category === filterCategory || (filterCategory === "paid-transfer" && property.category === "bargain")) &&
    (filterLease === "all" || property.leaseType === filterLease) &&
    (filterMunicipality === "all" || property.municipality === filterMunicipality) &&
    (filterType === "all" || property.propertyType === filterType) &&
    (filterMaxPrice === "all" || property.price <= Number(filterMaxPrice)));
  const filterActive = filterCategory !== "all" || filterLease !== "all" || filterMunicipality !== "all" || filterType !== "all" || filterMaxPrice !== "all";
  const changeFilter = (apply: () => void) => { apply(); setIndex(0); setReplay(true); setFeedback(""); setHistory([]); };
  const clearFilters = () => changeFilter(() => { setFilterCategory("all"); setFilterLease("all"); setFilterMunicipality("all"); setFilterType("all"); setFilterMaxPrice("all"); });
  const deck = filtered.filter((property) => replay
    ? true
    : !skipped.includes(property.id) && !savedAtOpen.current.includes(property.id));
  const property = deck[index];
  const nextProperty = deck[index + 1];
  const isSaved = Boolean(property && favorites.includes(property.id));

  // PC：カードの高さを画面に合わせ、下の「戻す・パス・気になる」までスクロールせずに見えるようにする
  const pageRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const [deckHeight, setDeckHeight] = useState(0);
  useEffect(() => {
    const fit = () => {
      if (window.innerWidth < 900 || !stackRef.current) { setDeckHeight(0); return; }
      const top = stackRef.current.getBoundingClientRect().top + window.scrollY; // ページの上からの位置
      const actions = 104; // 下の操作ボタンの高さ＋余白
      setDeckHeight(Math.round(Math.max(300, Math.min(960, window.innerHeight - top - actions))));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [Boolean(property)]); // eslint-disable-line react-hooks/exhaustive-deps
  // 件数の表示：パスした家は山から抜けるので、この回に判定した数を足して「最初の件数」をそろえる
  const seen = history.length;
  const total = replay ? deck.length : deck.length + history.filter((item) => item.dir === "skip").length;

  // 動かした量（0〜1）と向き。カードの傾き・ラベル・後ろのカードの大きさに使う
  const offsetX = leaving ? leaving.x : drag.x;
  const progress = leaving ? 1 : Math.min(1, Math.abs(drag.x) / DECIDE_DISTANCE);
  const direction: Decision | null = leaving ? leaving.dir : drag.x > 6 ? "like" : drag.x < -6 ? "skip" : null;
  const ready = !leaving && Math.abs(drag.x) >= DECIDE_DISTANCE;

  useEffect(() => () => {
    if (pressTimer.current) window.clearTimeout(pressTimer.current);
    if (leaveTimer.current) window.clearTimeout(leaveTimer.current);
    if (demoTimer.current) window.clearTimeout(demoTimer.current);
  }, []);

  const flash = (kind: Decision) => {
    setPressed(kind);
    if (pressTimer.current) window.clearTimeout(pressTimer.current);
    pressTimer.current = window.setTimeout(() => setPressed(null), 520);
  };

  /** カードが飛び終わったら、保存／パスを確定して次のカードへ */
  const commit = (dir: Decision) => {
    if (!property) return;
    if (leaveTimer.current) { window.clearTimeout(leaveTimer.current); leaveTimer.current = null; }
    setHistory((items) => [...items.slice(-199), { id: property.id, dir, index, wasSaved: isSaved }]);
    if (dir === "like") {
      if (!isSaved) toggleFavorite(property.id);
      setFeedback("「気になる」に残しました（問い合わせは送られていません）");
      setIndex(index + 1);
    } else {
      if (!skipped.includes(property.id)) setSkipped([...skipped, property.id]);
      setFeedback("今回はパスしました。あとで戻せます");
      // 「最初から見る」中はカードが残るので次へ。それ以外はパスした家が一覧から外れるので位置はそのまま
      if (replay) setIndex(index + 1);
    }
    setLeaving(null);
    setDrag({ x: 0, y: 0, active: false });
  };

  const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  /**
   * ボタン・キーで選んだとき：指で動かしたときと同じように、カードをゆっくり横へ動かして
   * 「気になる」「パス」の印を見せてから飛ばす（カードを左右に動かしても選べることが分かるように）。
   */
  const demoFling = (dir: Decision) => {
    if (!property || leaving || demo) return;
    if (reducedMotion()) { fling(dir, { x: 0, y: 0 }); return; }
    const sign = dir === "like" ? 1 : -1;
    flash(dir);
    setDemo(dir);
    setDrag({ x: sign * (DECIDE_DISTANCE + 24), y: 8, active: false });
    demoTimer.current = window.setTimeout(() => { setDemo(null); fling(dir, { x: sign * (DECIDE_DISTANCE + 24), y: 8 }, 0, true); }, DEMO_HOLD_MS);
  };

  /** カードを画面の外へ飛ばす（指で払ったとき・ボタンを押したとき共通） */
  const fling = (dir: Decision, from = { x: drag.x, y: drag.y }, speed = 0, slow = false) => {
    if (!property || leaving) return;
    if (!slow) flash(dir);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(10);
    const sign = dir === "like" ? 1 : -1;
    const distance = Math.max(window.innerWidth, cardWidth.current * 1.6);
    const lift = from.y + (from.y >= 0 ? 40 : -40) + Math.min(80, speed * 40) * (from.y >= 0 ? 1 : -1);
    setDrag((current) => ({ ...current, active: false }));
    setLeaving({ dir, x: sign * distance, y: lift, rotate: sign * 28, slow });
    // transitionend が来ない環境（動きを減らす設定など）でも確実に進める
    leaveTimer.current = window.setTimeout(() => commit(dir), slow ? LEAVE_SLOW_MS + 80 : 420);
  };
  const onCardTransitionEnd = (event: TransitionEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget || event.propertyName !== "transform" || !leaving) return;
    commit(leaving.dir);
  };

  /** 直前の保存／パスを取り消してカードを戻す */
  const undo = () => {
    const last = history.at(-1);
    if (!last || leaving || demo) return;
    setHistory((items) => items.slice(0, -1));
    if (last.dir === "like" && !last.wasSaved && favorites.includes(last.id)) toggleFavorite(last.id);
    if (last.dir === "skip") setSkipped(skipped.filter((id) => id !== last.id));
    setIndex(last.index);
    setFeedback("ひとつ前のカードに戻しました");
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (leaving || demo) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    // ボタン類の上ではドラッグを始めない（ポインターキャプチャがクリックを奪うため）
    if (event.target instanceof HTMLElement && event.target.closest(".deck-actions, .deck-detail, .deck-empty-actions, .cover-arrow, .cover-dot, .discover-filters")) return;
    const card = event.currentTarget.querySelector(".deck-card:not(.is-behind)");
    if (card) cardWidth.current = card.getBoundingClientRect().width;
    dragStart.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId, time: event.timeStamp, locked: null };
    draggedRef.current = false;
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const start = dragStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    // 最初の動きで「カードを動かす」か「ページを縦にスクロールする」かを決める
    if (!start.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      start.locked = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
    if (start.locked !== "x") return;
    draggedRef.current = true;
    setDrag({ x: dx, y: dy * 0.5, active: true });
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId);
    if (event.cancelable) event.preventDefault();
  };
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const start = dragStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    dragStart.current = null;
    if (start.locked !== "x") return;
    const dx = event.clientX - start.x;
    const dy = (event.clientY - start.y) * 0.5;
    const speed = Math.abs(dx) / Math.max(1, event.timeStamp - start.time);
    if (Math.abs(dx) >= DECIDE_DISTANCE || (Math.abs(dx) > 45 && speed > DECIDE_VELOCITY)) fling(dx > 0 ? "like" : "skip", { x: dx, y: dy }, speed);
    else setDrag({ x: 0, y: 0, active: false }); // 元の位置へ、ばねのように戻る
  };
  const onPointerCancel = (event: PointerEvent<HTMLElement>) => {
    if (dragStart.current?.pointerId !== event.pointerId) return;
    dragStart.current = null;
    setDrag({ x: 0, y: 0, active: false });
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
  /** キーボード：← パス、→ 気になる、Enter 詳細、Backspace 戻す（入力欄・ボタンにフォーカスがあるときは使わない） */
  const handleKey = (event: { key: string; target: EventTarget | null; metaKey: boolean; ctrlKey: boolean; altKey: boolean; preventDefault: () => void }) => {
    if (event.altKey) return;
    if (event.target instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(event.target.tagName) || event.target.isContentEditable)) return;
    if (event.key === "ArrowRight") { event.preventDefault(); demoFling("like"); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); demoFling("skip"); }
    else if (event.key === "Enter" && property) { event.preventDefault(); go("/properties/" + property.id); }
    else if (event.key === "Backspace" || (event.key === "z" && (event.metaKey || event.ctrlKey))) { event.preventDefault(); undo(); }
  };
  const keyRef = useRef(handleKey);
  keyRef.current = handleKey;
  // ステージにフォーカスがなくても、ページを開いたままキーで判定できるようにする
  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent) => keyRef.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const topStyle: CSSProperties | undefined = leaving
    ? { transform: `translate3d(${leaving.x}px,${leaving.y}px,0) rotate(${leaving.rotate}deg)`,
      // ボタンで選んだときは、ゆっくり加速しながら出ていく（指で払ったときは速く）
      transition: leaving.slow ? `transform ${LEAVE_SLOW_MS}ms cubic-bezier(.45,0,.8,.45), opacity ${LEAVE_SLOW_MS}ms ease-in` : "transform .38s cubic-bezier(.3,.6,.4,1), opacity .38s ease", opacity: 0.2 }
    : drag.x !== 0 || drag.y !== 0
      ? { transform: `translate3d(${drag.x}px,${drag.y}px,0) rotate(${Math.max(-18, Math.min(18, drag.x / 14))}deg)`,
        transition: drag.active ? "none" : demo ? `transform ${DEMO_MOVE_MS}ms cubic-bezier(.3,.7,.3,1)` : undefined }
      : undefined;

  const renderCard = (item: Property, behind: boolean) => (
    <article
      key={item.id}
      className={"deck-card" + (behind ? " is-behind" : "") + (!behind && drag.active ? " is-dragging" : "") + (!behind && ready ? ` is-ready-${direction}` : "") + (favorites.includes(item.id) ? " is-saved" : "")}
      style={behind ? { transform: `scale(${0.94 + progress * 0.06}) translateY(${14 - progress * 14}px)`, opacity: 0.6 + progress * 0.4 } : topStyle}
      onTransitionEnd={behind ? undefined : onCardTransitionEnd}
      aria-hidden={behind || undefined}
    >
      {!behind && favorites.includes(item.id) && !direction && <span className="deck-saved-mark"><LuHeart className="icon" aria-hidden="true" fill="currentColor"/>気になるに追加済み</span>}
      {!behind && direction && (Math.abs(offsetX) > 12 || leaving) && <>
        <div className={`deck-swipe-tint is-${direction}`} style={{ opacity: 0.1 + progress * 0.5 }} aria-hidden="true"/>
        <span className={`deck-swipe-label is-${direction}${ready || leaving ? " is-ready" : ""}`} style={{ opacity: 0.3 + progress * 0.7, transform: `scale(${0.85 + progress * 0.2})`, transformOrigin: direction === "like" ? "left center" : "right center" }} aria-hidden="true">
          {direction === "like" ? <><b><LuHeart className="icon" aria-hidden="true"/></b>気になる</> : <><b><LuX className="icon" aria-hidden="true"/></b>今回はパス</>}
        </span>
      </>}
      <div className="deck-cover" aria-label={`${item.title}の詳細を見る`} onClick={behind ? undefined : openCard}><Cover property={item} large/></div>
      <div className="deck-body">
        <div className="deck-tags"><KindTag property={item}/>{item.isSample && <span className="tag tag-sample">掲載例</span>}<UnconfirmedChip property={item}/></div>
        <p className="deck-location">{placeOf(item, " · ")}</p>
        <h2>{item.title}</h2>
        <strong className="deck-price">{listPrice(item)}</strong><PropertyStats views={item.views} likes={item.likes} sample={item.isSample} className="deck-stats"/>{item.ownerContribution > 0 && <small className="deck-contribution">所有者の費用負担目安 {money(item.ownerContribution)}</small>}
        <div className="feed-post-conditions deck-conditions">
          <div className="feed-condition-row" aria-label="物件の条件">
            {item.propertyType && <span className="feed-condition-chip">{item.propertyType}</span>}
            {item.floorPlan && <span className="feed-condition-chip is-key">間取り {item.floorPlan}</span>}
            {item.buildingArea && <span className="feed-condition-chip is-key">建物 {item.buildingArea}㎡</span>}
            {builtAgeLabel(item.builtYear) && <span className="feed-condition-chip is-key" title={item.builtYear}>{builtAgeLabel(item.builtYear)}</span>}
            {item.landArea && <span className="feed-condition-chip">土地 {item.landArea}㎡</span>}
            {item.occupancy && <span className="feed-condition-chip">{item.occupancy}</span>}
          </div>
          {showsVerification(item)
            ? <QuickChecks property={item}/>
            : <RentChecks property={item}/>}
        </div>
        <p className="deck-condition">{item.condition}</p>
        <button className="deck-detail" tabIndex={behind ? -1 : undefined} onClick={behind ? undefined : () => go("/properties/" + item.id)}>詳しく見る</button>
      </div>
    </article>
  );

  return <div className="wrap page-wrap discover-page" ref={pageRef} style={deckHeight ? { ["--deck-h" as string]: `${deckHeight}px` } : undefined}>
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "家と出会う" }]} />
    <div className="discover-layout">
      <aside className="discover-side">
      <div className="discover-heading">
        <div><h1>家と出会う</h1><p>おすすめを1件ずつ見て、気になる家を残す</p></div>
        <button className="text-link" onClick={() => go("/listings")}>条件で絞り込むなら「探す」</button>
      </div>
      <div className="discover-filters" aria-label="表示する家の条件">
        <div className="discover-filter-chips">
          {RENT_ONLY_MODE ? [{ id: "all", label: "すべて" }, ...LEASE_TYPES].map((type) => <button type="button" key={type.id} className={"discover-chip" + (filterLease === type.id ? " is-active" : "")} aria-pressed={filterLease === type.id} onClick={() => changeFilter(() => setFilterLease(type.id))}>{type.label}</button>)
          : <><button type="button" className={"discover-chip" + (filterCategory === "all" ? " is-active" : "")} onClick={() => changeFilter(() => setFilterCategory("all"))}>すべて</button>
          {(Object.entries(CAT) as [Category, string][]).filter(([value]) => value !== "bargain" && inScope({ category: value })).map(([value, label]) => <button type="button" key={value} className={"discover-chip" + (filterCategory === value ? " is-active" : "")} onClick={() => changeFilter(() => setFilterCategory(value))}>{label}</button>)}</>}
        </div>
        <div className="discover-filter-selects">
        <select aria-label="市町村" value={filterMunicipality} onChange={(event) => changeFilter(() => setFilterMunicipality(event.target.value))}>
          <option value="all">市町村：すべて</option>
          {municipalities.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <select aria-label="物件種別" value={filterType} onChange={(event) => changeFilter(() => setFilterType(event.target.value))}>
          <option value="all">種別：すべて</option>
          {propertyTypes.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <select aria-label={RENT_ONLY_MODE ? "家賃の上限" : "価格の上限"} value={filterMaxPrice} onChange={(event) => changeFilter(() => setFilterMaxPrice(event.target.value))}>
          <option value="all">{RENT_ONLY_MODE ? "家賃" : "価格"}：すべて</option>
          {(RENT_ONLY_MODE ? [20000, 30000, 50000, 80000] : [0, 1000000, 3000000, 5000000]).map((yen) => <option key={yen} value={yen}>{yen === 0 ? "0円のみ" : `${shortYen(yen)}まで`}</option>)}
        </select>
        <span className="discover-filter-count">条件に合う家 {filtered.length}件</span>
        {filterActive && <button type="button" className="text-link" onClick={clearFilters}>クリア</button>}
        </div>
      </div>
        <p className="discover-reassure">「気になる」は自分用のメモです。押しても掲載者への問い合わせは送られません。</p>
        <div className="discover-count"><span><LuHeart className="icon" aria-hidden="true"/>気になる</span><b>{favorites.length}件</b><button onClick={() => go("/favorites")}>一覧を見る</button></div>
      </aside>
      <div className="discover-stage" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} tabIndex={0} aria-label="物件カード。カードを右へ動かすか右矢印キーで気になるに保存、左へ動かすか左矢印キーでパス。">
        {property ? <>
          <p className="deck-position" aria-live="polite">おすすめ {total}件中 {Math.min(seen + 1, total)}件目<span>（あと{Math.max(0, total - seen - 1)}件）</span>{total < filtered.length && <small>「気になる」・パス済みの{filtered.length - total}件を除いています</small>}</p>
          <div className="deck-stack" ref={stackRef}>{nextProperty && renderCard(nextProperty, true)}{renderCard(property, false)}</div>
          <div className="deck-actions" aria-label="物件への反応">
            <button type="button" className="deck-undo" onClick={undo} disabled={!history.length || Boolean(leaving)} aria-label="ひとつ戻す"><LuUndo2 className="icon" aria-hidden="true"/><span>戻す</span></button>
            <button type="button" className={"deck-pass" + (pressed === "skip" ? " is-pressed" : "")} onClick={() => demoFling("skip")} disabled={Boolean(leaving || demo)}>今回はパス</button>
            <button type="button" className={"deck-like" + (isSaved ? " is-saved" : "") + (pressed === "like" ? " is-pressed" : "")} onClick={() => demoFling("like")} disabled={Boolean(leaving || demo)}>
              <span className="deck-like-heart" aria-hidden="true"><LuHeart className="icon" aria-hidden="true" fill={isSaved ? "currentColor" : "none"}/></span>気になる
              {pressed === "like" && [0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={`heart-burst heart-burst-${i}`} aria-hidden="true"><LuHeart className="icon" aria-hidden="true" fill="currentColor"/></i>)}
            </button>
          </div>
          <p className={"deck-swipe-hint" + (ready ? ` is-ready-${direction}` : "")}>{demo ? (demo === "like" ? "カードを右へ動かしても「気になる」にできます" : "カードを左へ動かしてもパスできます") : ready ? (direction === "like" ? "離すと「気になる」に残します" : "離すとパスします") : <><span className="deck-keys"><kbd><LuArrowLeft className="icon" aria-label="左矢印"/></kbd>パス <kbd><LuArrowRight className="icon" aria-label="右矢印"/></kbd>気になる <kbd><LuCornerDownLeft className="icon" aria-label="エンター"/></kbd>詳細</span><span className="deck-touch-hint">カードを左右に動かしても選べます</span></>}</p>
          {feedback && <p key={feedback + index} className="deck-feedback" role="status">{feedback}</p>}
        </> : <div className="deck-empty"><span><LuHouse className="icon" aria-hidden="true"/></span><h2>{filtered.length === 0 ? "条件に合う家がありません" : "おすすめの家をすべて見ました"}</h2><p>{filtered.length === 0 ? "条件をゆるめると、ほかの家が出てきます。" : `気になる ${favorites.length}件。次はどうしますか？`}</p><div className="deck-empty-actions">
          {filtered.length > 0 && <button className="button button-dark" onClick={() => go("/favorites")}><LuHeart className="icon" aria-hidden="true"/>気になる一覧へ</button>}
          <button className="button button-outline" onClick={() => { if (filterActive) clearFilters(); else document.querySelector<HTMLElement>(".discover-filters button, .discover-filters select")?.focus(); }}><LuListFilter className="icon" aria-hidden="true"/>{filterActive ? "条件をクリアする" : "条件を変える"}</button>
          {filtered.length > 0 && <button className="button button-outline" onClick={() => { setIndex(0); setReplay(true); setHistory([]); setFeedback("最初から見直せます"); }}><LuRotateCcw className="icon" aria-hidden="true"/>最初から見る</button>}
          {history.length > 0 && <button className="button button-outline" onClick={undo}><LuUndo2 className="icon" aria-hidden="true"/>ひとつ戻す</button>}
        </div></div>}
      </div>
    </div>
    <div className="discover-notice">掲載例は架空サンプル</div>
  </div>;
}

/** 賃貸の「出会う」カード：うれしい条件を緑、当てはまらない大事な条件を赤で短く見せる。 */
function RentChecks({ property }: { property: Property }) {
  const features = property.features || [];
  const checks: { label: string; tone: "ok" | "ng" | "plain" }[] = [];
  if (property.category !== "space") {
    const paid = Number(property.deposit) > 0 || Number(property.keyMoney) > 0;
    checks.push({ label: paid ? "敷金・礼金あり" : "敷金・礼金なし", tone: paid ? "plain" : "ok" });
    checks.push({ label: initialCost(property) === 0 ? "初期費用0円" : `初期費用 ${Math.round(initialCost(property) / 1000) / 10}万円`, tone: initialCost(property) === 0 ? "ok" : "plain" });
  }
  if (features.includes("diy-ok")) checks.push({ label: "DIY可", tone: "ok" });
  if (features.includes("pet-ok")) checks.push({ label: "ペット相談可", tone: "ok" });
  if (features.includes("no-guarantor")) checks.push({ label: "保証人不要", tone: "ok" });
  if (property.parking) checks.push({ label: hasParkingText(property.parking) ? "駐車場あり" : "駐車場なし", tone: hasParkingText(property.parking) ? "ok" : "ng" });
  if (!checks.length) return null;
  return <ul className="quick-checks is-rent" aria-label="条件">{checks.slice(0, 4).map((check) => <li key={check.label} className={"is-" + check.tone}>
    <span className="quick-dot" aria-hidden="true">{check.tone === "ok" ? <LuCheck className="icon" aria-hidden="true"/> : check.tone === "ng" ? <LuX className="icon" aria-hidden="true"/> : <LuMinus className="icon" aria-hidden="true"/>}</span><b>{check.label}</b>
  </li>)}</ul>;
}
const hasParkingText = (text: string) => Boolean(text.trim()) && !/^(なし|無し|無|不可|ありません)/.test(text.trim()) && !text.includes("なし");

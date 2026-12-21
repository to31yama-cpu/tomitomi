// マイページ「掲載した物件」：たくさん掲載している人（不動産会社・大家さん）向けの管理画面。
// 状況ごとの件数・要対応の洗い出し・検索と並び替え・まとめて操作・複製して新規掲載・CSVの書き出し。
import { completenessOf } from "../../domain/completeness";
import { useEffect, useMemo, useState } from "react";
import { PropertyStats, StatusBadge } from "../../components/ui";
import { CAT, STATUS_LABELS } from "../../domain/constants";
import { draftFromProperty, type PosterType } from "../../domain/listingDraft";
import { GROUP_TABS, isRent, listPrice } from "../../domain/rent";
import { SCOPE_TABS } from "../../domain/scope";
import type { Property, Status } from "../../domain/types";
import { bulkMyProperties, claimProperty, listMyProperties, renewMyProperty, setMyPropertyStatus, type BulkAction } from "../../lib/api";
import { saveDraft } from "../../lib/storage";
import { thumbOf } from "../../domain/sampleImages";

const errorText = (reason: unknown, fallback: string) => reason instanceof Error ? reason.message : fallback;
const dateText = (iso?: string) => iso ? new Date(iso).toLocaleDateString("ja-JP") : "";
const daysLeft = (iso?: string) => iso ? Math.ceil((Date.parse(iso) - Date.now()) / 86400000) : null;
const PAGE = 30;
const DONE: Status[] = ["sold", "closed", "rejected", "withdrawn"];

/** 期限切れの「掲載中」は休止中として扱う（サーバーの effectiveStatus と同じ考え方）。 */
const statusOf = (p: Property): Status => p.status === "public" && p.expiresAt && Date.parse(p.expiresAt) <= Date.now() ? "expired" : p.status;
/** 対応が必要な理由（なければ空）。 */
function todo(p: Property): string[] {
  const status = statusOf(p); const left = daysLeft(p.expiresAt);
  return [
    status === "revision" ? "修正依頼" : "",
    status === "expired" ? "期限切れ" : "",
    status === "public" && left !== null && left <= 7 ? `期限まで${left}日` : "",
    (p.talkUnread || 0) > 0 ? `未読${p.talkUnread}件` : "",
  ].filter(Boolean);
}

type View = "all" | "action" | "public" | "pending" | "paused" | "expired" | "done";
const VIEWS: [View, string][] = [["all", "すべて"], ["action", "要対応"], ["public", "掲載中"], ["pending", "審査中"], ["paused", "受付停止中"], ["expired", "休止中"], ["done", "成約・終了"]];
const inView = (p: Property, view: View) => {
  const status = statusOf(p);
  if (view === "all") return true;
  if (view === "action") return todo(p).length > 0;
  if (view === "public") return status === "public" && p.availability !== "paused";
  if (view === "pending") return status === "pending";
  if (view === "paused") return status === "public" && p.availability === "paused";
  if (view === "expired") return status === "expired" || status === "hidden";
  return DONE.includes(status);
};
const SORTS: [string, string, (a: Property, b: Property) => number][] = [
  ["new", "掲載が新しい順", (a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")],
  ["talk", "トークが新しい順", (a, b) => (b.lastTalkAt || "").localeCompare(a.lastTalkAt || "")],
  ["expires", "期限が近い順", (a, b) => (a.expiresAt || "9").localeCompare(b.expiresAt || "9")],
  ["views", "閲覧が多い順", (a, b) => (b.views || 0) - (a.views || 0)],
  ["likes", "「気になる」が多い順", (a, b) => (b.likes || 0) - (a.likes || 0)],
  ["price", "金額が安い順", (a, b) => (a.price || 0) - (b.price || 0)],
];
const BULK: [BulkAction, string, string?][] = [
  ["renew", "掲載を更新（90日）"], ["pause", "受付を一時停止"], ["resume", "受付を再開"], ["negotiating", "交渉中にする"], ["not-negotiating", "交渉中を解除"],
  ["sold", "成約済みにする", "選んだ物件を成約済みにしますか？ 詳細ページとトークは閉じます。元に戻せません。"],
  ["closed", "掲載を終了する", "選んだ物件の掲載を終了しますか？ 元に戻せません。"],
];

export function MyListings({ go, toast, posterType }: { go: (to: string) => void; toast: (message: string) => void; posterType: PosterType }) {
  const [items, setItems] = useState<Property[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ title?: string; reason: string }[]>([]);
  const [claim, setClaim] = useState({ id: "", code: "" });
  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [sort, setSort] = useState("new");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [bulkChoice, setBulkChoice] = useState<BulkAction | "">("");
  const load = () => listMyProperties().then(setItems).catch((reason) => { setItems([]); setError(errorText(reason, "読み込めませんでした。")); });
  useEffect(() => { void load(); }, []);
  useEffect(() => { setPage(1); setSelected([]); }, [view, query, group, sort]);

  const all = items || [];
  const counts = useMemo(() => Object.fromEntries(VIEWS.map(([value]) => [value, all.filter((p) => inView(p, value)).length])) as Record<View, number>, [all]);
  const totals = useMemo(() => ({ views: all.reduce((s, p) => s + (p.views || 0), 0), likes: all.reduce((s, p) => s + (p.likes || 0), 0), talks: all.reduce((s, p) => s + (p.talkCount || 0), 0), unread: all.reduce((s, p) => s + (p.talkUnread || 0), 0) }), [all]);
  const rows = useMemo(() => {
    const words = query.normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean);
    const groupCats = GROUP_TABS.find((tab) => tab.id === group)?.categories;
    const compare = SORTS.find(([value]) => value === sort)?.[2] ?? SORTS[0][2];
    return all.filter((p) => inView(p, view) && (!group || groupCats?.includes(p.category)) && words.every((w) => [p.title, p.municipality, p.prefecture, p.id, p.realEstateId, p.propertyType, p.floorPlan].join(" ").normalize("NFKC").toLowerCase().includes(w))).sort(compare);
  }, [all, view, query, group, sort]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const shown = rows.slice((Math.min(page, pages) - 1) * PAGE, Math.min(page, pages) * PAGE);
  const selectable = shown.filter((p) => !DONE.includes(statusOf(p)));
  const allShownSelected = selectable.length > 0 && selectable.every((p) => selected.includes(p.id));
  const toggle = (id: string) => setSelected((list) => list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const toggleAll = () => setSelected((list) => allShownSelected ? list.filter((id) => !selectable.some((p) => p.id === id)) : [...new Set([...list, ...selectable.map((p) => p.id)])]);
  const merge = (updated: Property[]) => setItems((list) => (list || []).map((item) => { const next = updated.find((u) => u.id === item.id); return next ? { ...item, ...next, talkCount: item.talkCount, talkUnread: item.talkUnread, lastTalkAt: item.lastTalkAt } : item; }));

  const act = async (task: () => Promise<Property>, message: string) => {
    setError(""); setNotice([]);
    try { merge([await task()]); toast(message); } catch (reason) { setError(errorText(reason, "操作できませんでした。")); }
  };
  const bulk = async (action: BulkAction, label: string, confirmText?: string) => {
    if (!selected.length || busy) return;
    if (confirmText && !window.confirm(`${selected.length}件：${confirmText}`)) return;
    setBusy(true); setError(""); setNotice([]);
    try {
      const result = await bulkMyProperties(selected, action);
      merge(result.properties); setSelected([]); setNotice(result.skipped);
      toast(`${result.properties.length}件を「${label}」しました${result.skipped.length ? `（${result.skipped.length}件はできませんでした）` : ""}。`);
    } catch (reason) { setError(errorText(reason, "まとめて操作できませんでした。")); }
    finally { setBusy(false); }
  };
  const copy = (p: Property) => {
    saveDraft(draftFromProperty(p, posterType));
    toast("内容をコピーしました。部屋番号などを書き換えて掲載してください（写真はコピーしません）。");
    go("/submit?step=input");
  };
  const exportCsv = () => {
    const head = ["物件ID", "不動産ID", "タイトル", "状態", "受付", "種類", "金額", "都道府県", "市区町村", "閲覧数", "気になる数", "トーク数", "未読", "掲載期限", "登録日"];
    const cell = (v: unknown) => { const t = String(v ?? ""); return /[",\n\r]/.test(t) || /^[=+\-@]/.test(t) ? `"${(/^[=+\-@]/.test(t) ? "'" : "") + t.replace(/"/g, '""')}"` : t; };
    const lines = rows.map((p) => [p.id, p.realEstateId, p.title, STATUS_LABELS[statusOf(p)], p.availability === "paused" ? "一時停止" : "受付中", CAT[p.category], listPrice(p), p.prefecture, p.municipality, p.views || 0, p.likes || 0, p.talkCount || 0, p.talkUnread || 0, dateText(p.expiresAt), dateText(p.createdAt)].map(cell).join(","));
    const url = URL.createObjectURL(new Blob(["﻿" + [head.join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `ouchi-keijiban_my_listings_${new Date().toISOString().slice(0, 10)}.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const submitClaim = async (event: React.FormEvent) => {
    event.preventDefault();
    try { const claimed = await claimProperty(claim.id.trim(), claim.code.trim()); setItems((list) => [claimed, ...(list || [])]); setClaim({ id: "", code: "" }); toast("物件をアカウントに引き継ぎました。"); }
    catch (reason) { setError(errorText(reason, "引き継げませんでした。")); }
  };

  return <section className="my-listings">
    <div className="mypage-head"><h2>掲載した物件{items ? `（${all.length}件）` : ""}</h2><div className="button-row">
      <button className="button button-outline button-small" onClick={() => go("/submit")}>＋ 1件ずつ掲載</button>
      {posterType === "company" && <button className="button button-outline button-small" onClick={() => { saveDraft({ posterType: "company", entryMethod: "csv", listingRole: "business" }); go("/submit?step=input"); }}>CSVでまとめて掲載</button>}
    </div></div>
    {error && <div className="error-box" role="alert">{error}</div>}
    {notice.length > 0 && <div className="demo-warning" role="status"><b>操作できなかった物件（{notice.length}件）</b><ul className="tiny">{notice.slice(0, 10).map((n, i) => <li key={i}>{n.title || "（不明な物件）"}：{n.reason}</li>)}</ul>{notice.length > 10 && <span className="tiny">ほか{notice.length - 10}件</span>}</div>}
    {items === null ? <p className="muted">読み込んでいます…</p> : all.length === 0 ? <div className="empty-state compact-empty"><p>まだ掲載した物件はありません。掲載は無料です。</p></div> : <>
      <div className="my-summary">
        {VIEWS.filter(([value]) => value !== "all").map(([value, label]) => <button key={value} type="button" className={"my-summary-item" + (view === value ? " is-active" : "") + (value === "action" && counts.action > 0 ? " is-alert" : "")} onClick={() => setView(view === value ? "all" : value)} aria-pressed={view === value}><b>{counts[value]}</b><small>{label}</small></button>)}
      </div>
      <p className="my-totals tiny muted">合計　閲覧 {totals.views.toLocaleString()}回・気になる {totals.likes.toLocaleString()}・トーク {totals.talks}件{totals.unread > 0 && <>（<button className="text-link" onClick={() => go("/mypage?tab=talks")}>未読 {totals.unread}件</button>）</>}</p>
      <div className="my-toolbar">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="タイトル・市区町村・部屋番号・物件IDで検索" aria-label="自分の物件を検索"/>
        <select value={view} onChange={(e) => setView(e.target.value as View)} aria-label="状態">{VIEWS.map(([value, label]) => <option key={value} value={value}>{label}（{counts[value]}）</option>)}</select>
        {/* 今の範囲（src/domain/scope.ts）の種類だけ。売買だけのときは選ぶものがないので出さない */}
        {SCOPE_TABS.length > 2 && <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="種類">{SCOPE_TABS.map((tab) => <option key={tab.id} value={tab.id}>{tab.id ? tab.label : "種類（すべて）"}</option>)}</select>}
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="並び順">{SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <button type="button" className="text-link" onClick={exportCsv}>CSVで書き出す（{rows.length}件）</button>
      </div>
      <div className={"my-bulk" + (selected.length ? " is-active" : "")} role="toolbar" aria-label="まとめて操作">
        <label className="filter-check"><input type="checkbox" checked={allShownSelected} onChange={toggleAll} disabled={!selectable.length}/>このページをすべて選ぶ</label>
        {selected.length > 0 ? <>
          <b>{selected.length}件を選択中</b>
          <span className="my-bulk-buttons">{BULK.map(([action, label, confirmText]) => <button key={action} type="button" className={"button button-small " + (confirmText ? "button-outline is-danger" : "button-outline")} disabled={busy} onClick={() => void bulk(action, label, confirmText)}>{label}</button>)}</span>
          <span className="my-bulk-select"><select value={bulkChoice} onChange={(e) => setBulkChoice(e.target.value as BulkAction | "")} aria-label="まとめて行う操作"><option value="">操作を選ぶ</option>{BULK.map(([action, label]) => <option key={action} value={action}>{label}</option>)}</select>
            <button type="button" className="button button-dark button-small" disabled={busy || !bulkChoice} onClick={() => { const found = BULK.find(([action]) => action === bulkChoice); if (found) void bulk(found[0], found[1], found[2]).then(() => setBulkChoice("")); }}>実行</button></span>
          <button type="button" className="text-link" onClick={() => setSelected([])}>選択を解除</button>
        </> : <span className="tiny muted">チェックした物件を、まとめて更新・受付停止・成約済みにできます。</span>}
      </div>
      {rows.length === 0 ? <div className="empty-state compact-empty"><p>条件に合う物件はありません。</p></div>
        : <ul className="my-rows">{shown.map((item) => {
          const status = statusOf(item); const left = daysLeft(item.expiresAt); const flags = todo(item);
          const done = DONE.includes(status); const listed = status === "public" || status === "expired";
          return <li key={item.id} className={"my-row" + (selected.includes(item.id) ? " is-selected" : "") + (done ? " is-done" : "")}>
            <input type="checkbox" checked={selected.includes(item.id)} disabled={done} onChange={() => toggle(item.id)} aria-label={`${item.title}を選ぶ`}/>
            <div className="my-thumb">{item.images?.[0] ? <img src={thumbOf(item.images[0])} alt="" loading="lazy" decoding="async"/> : <span>写真なし</span>}</div>
            <div className="my-main">
              <div className="my-badges"><StatusBadge status={status}/>{status === "public" && item.availability === "paused" && <span className="status status-expired">受付停止中</span>}{item.negotiating && status === "public" && <span className="status status-pending">交渉中</span>}{item.liveEdit && <span className="tiny muted">変更は運営者の確認待ち</span>}{flags.map((f) => <span key={f} className="my-flag">{f}</span>)}</div>
              <button type="button" className="my-title" onClick={() => go(done ? `/properties/${encodeURIComponent(item.id)}` : `/mypage/properties/${encodeURIComponent(item.id)}`)}>{item.title}</button>
              <p className="my-meta">{CAT[item.category]}・<b>{listPrice(item)}</b>・{item.prefecture}{item.municipality}{item.realEstateId ? `・ID ${item.realEstateId}` : ""}</p>
              <p className="my-meta"><span className={"cmp-chip" + (completenessOf(item as unknown as Record<string, unknown>).percent < 50 ? " is-low" : "")} title="物件情報の充実度（掲載者だけに表示）">充実度 {completenessOf(item as unknown as Record<string, unknown>).percent}%</span> <PropertyStats views={item.views} likes={item.likes}/>　トーク {item.talkCount || 0}件{(item.talkUnread || 0) > 0 && <button className="text-link my-unread" onClick={() => go("/mypage?tab=talks")}>未読 {item.talkUnread}</button>}
                {status === "public" && left !== null && <span className={left <= 7 ? "expiry is-soon" : "expiry"}>　期限 {dateText(item.expiresAt)}（あと{left}日）</span>}</p>
              {item.reviewNote && ["revision", "rejected", "hidden"].includes(status) && <div className="review-note"><b>運営者からのメモ</b><p>{item.reviewNote}</p></div>}
              <div className="talk-actions">
                {!done && <button className="button button-outline button-small" onClick={() => go(`/mypage/properties/${encodeURIComponent(item.id)}`)}>{status === "revision" ? "修正する" : "編集"}</button>}
                <button className="button button-outline button-small" onClick={() => copy(item)} title="同じ建物の別の部屋などを続けて載せるときに">複製して新規</button>
                {listed && <button className="button button-outline button-small" onClick={() => void act(() => renewMyProperty(item.id), "掲載を更新しました（90日間）。")}>更新（90日）</button>}
                {!done && <details className="my-more"><summary>その他</summary><div>
                  {status === "public" && <button className="text-link" onClick={() => void act(() => setMyPropertyStatus(item.id, item.negotiating ? "not-negotiating" : "negotiating"), item.negotiating ? "交渉中を解除しました。" : "交渉中にしました。")}>{item.negotiating ? "交渉中を解除" : "交渉中にする"}</button>}
                  {status === "public" && <button className="text-link" onClick={() => void bulk1(item.id, item.availability === "paused" ? "resume" : "pause")}>{item.availability === "paused" ? "受付を再開" : (isRent(item.category) ? "募集を一時停止（満室など）" : "受付を一時停止")}</button>}
                  {listed && <button className="text-link" onClick={() => { if (window.confirm("成約済みにしますか？ 詳細ページとトークは閉じます。")) void act(() => setMyPropertyStatus(item.id, "sold"), "成約済みにしました。"); }}>成約済みにする</button>}
                  <button className="text-link chat-close" onClick={() => { if (window.confirm("掲載を終了しますか？ 元に戻せません。")) void act(() => setMyPropertyStatus(item.id, "closed"), "掲載を終了しました。"); }}>掲載を終了</button>
                  {status === "public" && <button className="text-link" onClick={() => go(`/properties/${encodeURIComponent(item.id)}`)}>公開ページを見る</button>}
                </div></details>}
              </div>
            </div>
          </li>;
        })}</ul>}
      {pages > 1 && <nav className="pagination" aria-label="自分の物件のページ"><span>{Math.min(page, pages)} / {pages}ページ</span><button className="button button-outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>前へ</button><button className="button button-outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>次へ</button></nav>}
    </>}
    <form className="form-card" onSubmit={submitClaim}>
      <div className="form-section-head"><h2>以前の方式で掲載した物件を引き継ぐ</h2><p>会員登録の前に掲載した物件は、物件IDと編集コードでこのアカウントに引き継げます。</p></div>
      <div className="form-grid">
        <label className="field"><span className="field-label">物件ID</span><input value={claim.id} onChange={(e) => setClaim({ ...claim, id: e.target.value })} autoComplete="off"/></label>
        <label className="field"><span className="field-label">編集コード</span><input value={claim.code} onChange={(e) => setClaim({ ...claim, code: e.target.value })} autoComplete="off"/></label>
      </div>
      <div className="wizard-nav"><button className="button button-outline">引き継ぐ</button></div>
    </form>
  </section>;

  /** 1件だけ受付の停止・再開（まとめて操作のAPIを使う）。 */
  async function bulk1(id: string, action: "pause" | "resume") {
    setError(""); setNotice([]);
    try { const result = await bulkMyProperties([id], action); merge(result.properties); if (result.skipped.length) setError(result.skipped[0].reason); else toast(action === "pause" ? "受付を一時停止しました。" : "受付を再開しました。"); }
    catch (reason) { setError(errorText(reason, "操作できませんでした。")); }
  }
}

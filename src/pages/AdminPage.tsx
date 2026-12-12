import { useState } from "react";
import { CAT, money, type Inquiry, type Property, type Report, type Wish, type Status } from "../types";
import { Cover } from "./PropertyCard";
import { AvailabilityBadge, Field, PageIntro, StatusBadge } from "../ui";
import { loadProperties, storageKeys } from "../storage";

export function AdminPage({ properties, setProperties, inquiries, setInquiries, wishes, setWishes, reports, setReports, setFavorites, setSearches, setRecent, setCompare, toast }: {
  properties: Property[]; setProperties: (fn: (items: Property[]) => Property[]) => void;
  inquiries: Inquiry[]; setInquiries: (fn: (items: Inquiry[]) => Inquiry[]) => void;
  wishes: Wish[]; setWishes: (fn: (items: Wish[]) => Wish[]) => void;
  reports: Report[]; setReports: (fn: (items: Report[]) => Report[]) => void;
  setFavorites: (fn: (items: string[]) => string[]) => void; setSearches: (fn: (items: string[]) => string[]) => void;
  setRecent: (fn: (items: string[]) => string[]) => void; setCompare: (fn: (items: string[]) => string[]) => void;
  toast: (value: string) => void;
}) {
  const [code, setCode] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [tab, setTab] = useState("properties");
  const [filter, setFilter] = useState("all");
  if (!authenticated) return <div className="wrap page-wrap narrow">
    <div className="breadcrumb">ホーム　/　運営者エリア</div>
    <PageIntro kicker="DEMO ADMIN" title="運営者エリア" text="掲載申請と問い合わせを確認するためのローカル試作画面です。認証機能はありません。"/>
    <div className="form-card admin-login">
      <div className="demo-warning"><b>試作専用の管理コード</b><span>DEMO-ADMIN</span><small>画面上に表示されるため、本番用の認証として使えません。</small></div>
      <Field label="管理コード" required><input type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off"/></Field>
      <button className="button button-dark" onClick={() => code === "DEMO-ADMIN" ? setAuthenticated(true) : toast("管理コードが違います。")}>ログイン　→</button>
    </div>
  </div>;
  const rows = filter === "all" ? properties : properties.filter((p) => p.status === filter);
  const exportData = () => {
    if (!window.confirm("この書き出しには入力された連絡先やメッセージが含まれる場合があります。安全な場所に保存できる場合だけ続けてください。")) return;
    const payload = { exportedAt: new Date().toISOString(), properties, inquiries, wishes, reports, note: "試作デモデータの書き出しです。ブラウザー内保存のみで、外部送信は行われません。" };
    try { const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "ibaraki-akiya-demo-data.json"; a.click(); a.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); toast("デモデータを書き出しました。"); } catch { toast("書き出しに失敗しました。"); }
  };
  const resetData = () => {
    if (!window.confirm("初期化します：このブラウザー内に保存した掲載・問い合わせ・希望・報告データをすべて消去し、初期サンプルに戻します。よろしいですか？")) return;
    Object.values(storageKeys).forEach((k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } });
    setProperties(() => loadProperties()); setInquiries(() => []); setWishes(() => []); setReports(() => []);
    setFavorites(() => []); setSearches(() => []); setRecent(() => []); setCompare(() => []);
    toast("試作データを初期化しました。");
  };
  return <div className="wrap page-wrap">
    <div className="breadcrumb">ホーム　/　運営者エリア</div>
    <div className="page-heading"><div><div className="kicker">LOCAL DEMO ADMIN</div><h1>運営管理</h1><p>この画面の操作は現在のブラウザーにだけ保存されます。本番用の認証ではありません。</p></div><span className="status status-pending">デモモード</span></div>
    <div className="admin-metrics"><div><small>掲載申請</small><b>{properties.filter((p) => p.status === "pending").length}</b></div><div><small>公開中</small><b>{properties.filter((p) => p.status === "public").length}</b></div><div><small>問い合わせ</small><b>{inquiries.length}</b></div><div><small>掲載報告</small><b>{reports.filter((r) => !r.handled).length}</b></div><div><small>希望条件</small><b>{wishes.length}</b></div></div>
    <div className="admin-tabs"><button className={tab === "properties" ? "active" : ""} onClick={() => setTab("properties")}>物件</button><button className={tab === "inquiries" ? "active" : ""} onClick={() => setTab("inquiries")}>問い合わせ</button><button className={tab === "reports" ? "active" : ""} onClick={() => setTab("reports")}>掲載報告</button><button className={tab === "wishes" ? "active" : ""} onClick={() => setTab("wishes")}>希望条件</button><button className={tab === "data" ? "active" : ""} onClick={() => setTab("data")}>データ管理</button></div>
    {tab === "properties" && <section className="admin-panel">
      <div className="admin-panel-head"><h2>掲載物件の審査・管理</h2><select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">すべて</option><option value="pending">確認待ち</option><option value="public">公開中</option><option value="hidden">非公開</option><option value="withdrawn">取下げ</option></select></div>
      <div className="admin-list">{rows.map((p) => <article key={p.id} className="admin-row"><Cover property={p}/><div className="admin-row-main">
        <div className="admin-row-title"><b>{p.title}</b><StatusBadge status={p.status}/><AvailabilityBadge availability={p.availability}/></div>
        <span>{p.prefecture} {p.municipality} · {CAT[p.category]} · {money(p.price)}</span>
        <small>{p.isSample ? "架空サンプル" : "掲載者 " + p.contactName} · {new Date(p.createdAt).toLocaleDateString("ja-JP")} · 閲覧 {p.views}</small>
        <div className="admin-actions">
          <button disabled={p.isSample} onClick={() => { setProperties((all) => all.map((x) => x.id === p.id ? { ...x, status: "public" as Status } : x)); toast("掲載を承認しました。"); }}>承認して公開</button>
          <button disabled={p.isSample} onClick={() => { setProperties((all) => all.map((x) => x.id === p.id ? { ...x, status: "hidden" as Status } : x)); toast("物件を非公開にしました。"); }}>非公開</button>
          <button disabled={p.isSample} onClick={() => { if (!window.confirm("この物件を削除します。よろしいですか？")) return; setProperties((all) => all.filter((x) => x.id !== p.id)); toast("物件を削除しました。"); }}>削除</button>
        </div>
      </div></article>)}</div>
    </section>}
    {tab === "inquiries" && <section className="admin-panel"><h2>問い合わせ</h2>{inquiries.length ? <div className="table-wrap"><table><thead><tr><th>受信日</th><th>種別</th><th>物件・件名</th><th>お名前</th><th>連絡先</th><th>内容</th><th>対応状況</th></tr></thead><tbody>{inquiries.map((i) => <tr key={i.id}><td>{new Date(i.createdAt).toLocaleDateString("ja-JP")}</td><td>{i.kind === "property" ? "物件" : i.kind === "wish-application" ? "希望申込" : "一般"}</td><td>{i.propertyTitle}</td><td>{i.name}</td><td>{i.email}<br/>{i.phone}</td><td>{i.message}</td><td><select value={i.status} onChange={(e) => setInquiries((all) => all.map((x) => x.id === i.id ? { ...x, status: e.target.value as Inquiry["status"] } : x))}><option value="new">未対応</option><option value="in-progress">対応中</option><option value="closed">対応済み</option></select></td></tr>)}</tbody></table></div> : <div className="empty-state compact-empty">問い合わせはありません。</div>}</section>}
    {tab === "reports" && <section className="admin-panel"><h2>掲載報告</h2>{reports.length ? <div className="admin-list">{reports.map((r) => <article className="admin-row report-row-admin" key={r.id}><div><b>{properties.find((p) => p.id === r.propertyId)?.title || "削除済み物件"}</b><p>{r.reason} · {r.message || "補足なし"}</p><small>{new Date(r.createdAt).toLocaleString("ja-JP")}</small></div><button onClick={() => { setReports((all) => all.map((x) => x.id === r.id ? { ...x, handled: true } : x)); toast("確認済みにしました。"); }}>{r.handled ? "確認済み" : "確認済みにする"}</button></article>)}</div> : <div className="empty-state compact-empty">掲載報告はありません。</div>}</section>}
    {tab === "wishes" && <section className="admin-panel"><h2>希望条件の登録・申込</h2>{wishes.length ? <div className="table-wrap"><table><thead><tr><th>登録日</th><th>名前</th><th>連絡先</th><th>エリア</th><th>掲載区分</th><th>予算</th><th>条件</th><th>対応状況</th></tr></thead><tbody>{wishes.map((w) => <tr key={w.id}><td>{new Date(w.createdAt).toLocaleDateString("ja-JP")}</td><td>{w.name}</td><td>{w.email || "—"}<br/>{w.phone || "—"}</td><td>{w.prefecture} {w.municipality}</td><td>{w.category}</td><td>{w.budget}</td><td>{w.message}</td><td><select value={w.status} onChange={(e) => setWishes((all) => all.map((x) => x.id === w.id ? { ...x, status: e.target.value as Wish["status"] } : x))}><option value="new">未対応</option><option value="in-progress">対応中</option><option value="closed">対応済み</option></select></td></tr>)}</tbody></table></div> : <div className="empty-state compact-empty">希望条件はありません。</div>}</section>}
    {tab === "data" && <section className="admin-panel">
      <h2>データ管理（試作）</h2>
      <p className="muted">この画面のデータはブラウザー内に保存されています。外部送信は行われません。</p>
      <div className="admin-actions">
        <button onClick={exportData}>デモデータを書き出す（JSON）</button>
        <button onClick={resetData}>データを初期化する</button>
      </div>
      <small className="muted">初期化すると、掲載・問い合わせ・希望・報告・お気に入り・保存検索・閲覧履歴・比較・下書きが消え、初期サンプルに戻ります。</small>
    </section>}
  </div>;
}

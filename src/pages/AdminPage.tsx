import { useEffect, useState } from "react";
import { ApiRequestError, deleteAdminProperty, getAdminData, loginAdmin, logoutAdmin, resetAdminData, updateAdminProperty, updateAdminRecord, type AdminData } from "../lib/api";
import { CAT, SELECTION_PRIORITY_LABELS } from "../domain/constants";
import { money } from "../domain/format";
import type { Inquiry, Property, Report, Wish, Status } from "../domain/types";
import { Cover } from "../components/PropertyCard";
import { AvailabilityBadge, Breadcrumbs, Field, PageIntro, StatusBadge } from "../components/ui";
import { loadProperties, storageKeys } from "../lib/storage";

function mergeById<T extends { id: string }>(remote: T[], local: T[]): T[] {
  const remoteIds = new Set(remote.map((item) => item.id));
  return [...remote, ...local.filter((item) => !remoteIds.has(item.id))];
}

export function AdminPage({ properties, setProperties, inquiries, setInquiries, wishes, setWishes, reports, setReports, setFavorites, setSearches, setRecent, setCompare, toast }: {
  properties: Property[]; setProperties: (fn: (items: Property[]) => Property[]) => void;
  inquiries: Inquiry[]; setInquiries: (fn: (items: Inquiry[]) => Inquiry[]) => void;
  wishes: Wish[]; setWishes: (fn: (items: Wish[]) => Wish[]) => void;
  reports: Report[]; setReports: (fn: (items: Report[]) => Report[]) => void;
  setFavorites: (fn: (items: string[]) => string[]) => void; setSearches: (fn: (items: string[]) => string[]) => void;
  setRecent: (fn: (items: string[]) => string[]) => void; setCompare: (fn: (items: string[]) => string[]) => void;
  toast: (value: string) => void;
}) {
  const [token, setToken] = useState(() => { try { return sessionStorage.getItem("ib-admin-session-v1") || ""; } catch { return ""; } });
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState("properties");
  const [filter, setFilter] = useState("all");
  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [apiReady, setApiReady] = useState(false);
  const [adminConfigured, setAdminConfigured] = useState(false);
  const [demoAdminEnabled, setDemoAdminEnabled] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  const applyData = (data: AdminData) => {
    setProperties((local) => {
      const samples = local.filter((item) => item.isSample);
      const remoteIds = new Set(data.properties.map((item) => item.id));
      const localOnly = local.filter((item) => !item.isSample && !remoteIds.has(item.id));
      return [...data.properties, ...samples, ...localOnly];
    });
    setInquiries((local) => mergeById(data.inquiries, local));
    setWishes((local) => mergeById(data.wishes, local));
    setReports((local) => mergeById(data.reports, local));
  };

  useEffect(() => {
    let active = true;
    const savedToken = token;
    fetch("/api/health", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("API unavailable");
      const health = await response.json() as { adminLoginConfigured?: boolean; demoAdminEnabled?: boolean };
      if (!active) return;
      setApiReady(true);
      setAdminConfigured(Boolean(health.adminLoginConfigured));
      setDemoAdminEnabled(Boolean(health.demoAdminEnabled));
      if (!savedToken) { setChecking(false); return; }
      try {
        const data = await getAdminData(savedToken);
        if (!active) return;
        applyData(data);
        setAuthenticated(true);
      } catch {
        try { sessionStorage.removeItem("ib-admin-session-v1"); } catch { /* private mode */ }
        if (active) setToken("");
      } finally { if (active) setChecking(false); }
    }).catch(() => {
      if (active) { setApiReady(false); setChecking(false); }
    });
    return () => { active = false; };
  }, []);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password.trim()) { setLoginError("パスワードを入力してください。"); return; }
    setLoading(true); setLoginError("");
    try {
      const session = await loginAdmin(password);
      const data = await getAdminData(session.token);
      try { sessionStorage.setItem("ib-admin-session-v1", session.token); } catch { /* keep the active tab usable */ }
      setToken(session.token); applyData(data); setAuthenticated(true); setPassword("");
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "ログインに失敗しました。");
    } finally { setLoading(false); }
  };

  const logout = async () => {
    await logoutAdmin(token);
    try { sessionStorage.removeItem("ib-admin-session-v1"); } catch { /* private mode */ }
    setAuthenticated(false); setToken(""); toast("管理画面からログアウトしました。");
  };

  const updatePropertyStatus = async (property: Property, updates: { status?: Status; availability?: Property["availability"] }) => {
    if (property.isSample) return;
    try { await updateAdminProperty(token, property.id, updates); }
    catch (error) {
      if (!(error instanceof ApiRequestError && error.status === 404)) { toast(error instanceof Error ? error.message : "物件を更新できませんでした。"); return; }
    }
    setProperties((all) => all.map((item) => item.id === property.id ? { ...item, ...updates } : item));
    toast("物件情報を更新しました。");
  };

  const updateRecord = async (collection: "inquiries" | "wishes" | "reports", id: string, update: { status?: Inquiry["status"]; handled?: boolean }) => {
    try { await updateAdminRecord(token, collection, id, update); }
    catch (error) {
      if (!(error instanceof ApiRequestError && error.status === 404)) { toast(error instanceof Error ? error.message : "対応状況を更新できませんでした。"); return; }
    }
    if (collection === "inquiries") setInquiries((all) => all.map((item) => item.id === id ? { ...item, status: update.status ?? item.status } : item));
    if (collection === "wishes") setWishes((all) => all.map((item) => item.id === id ? { ...item, status: update.status ?? item.status } : item));
    if (collection === "reports") setReports((all) => all.map((item) => item.id === id ? { ...item, handled: update.handled ?? item.handled } : item));
  };

  if (checking) return <div className="wrap page-wrap narrow"><Breadcrumbs items={[{ label: "ホーム", to: "/" }, { label: "運営者エリア" }]} /><PageIntro kicker="ADMIN" title="運営者エリア" text="管理者セッションを確認しています。"/></div>;
  if (!apiReady) return <div className="wrap page-wrap narrow">
    <Breadcrumbs items={[{ label: "ホーム", to: "/" }, { label: "運営者エリア" }]} />
    <PageIntro kicker="ADMIN" title="運営者エリア" text="管理サーバーへ接続できません。アプリをサーバーモードで起動してください。"/>
    <div className="error-box">管理用APIが停止しています。開発環境では `pnpm dev`、公開環境では `pnpm build` の後に `pnpm start` で起動します。</div>
  </div>;
  if (!authenticated) return <div className="wrap page-wrap narrow">
    <Breadcrumbs items={[{ label: "ホーム", to: "/" }, { label: "運営者エリア" }]} />
    <PageIntro kicker="ADMIN LOGIN" title="運営者エリア" text="掲載申請、問い合わせ、希望申込を確認するには、管理者パスワードでログインしてください。"/>
    <form className="form-card admin-login" onSubmit={handleLogin}>
      {!adminConfigured && <div className="error-box">管理者パスワードが未設定です。環境変数 `ADMIN_PASSWORD` を設定してください。</div>}
      {demoAdminEnabled && <div className="demo-warning"><b>ローカル開発用パスワード</b><span>demo-admin</span><small>開発環境だけで有効です。実在の個人情報は入力しないでください。</small></div>}
      {loginError && <div className="error-box" role="alert">{loginError}</div>}
      <Field label="管理者パスワード" required><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password"/></Field>
      <button className="button button-dark" disabled={loading || !adminConfigured}>{loading ? "確認しています…" : "ログイン　→"}</button>
      <p className="tiny muted">管理者セッションはこのタブに保存され、サーバー再起動または8時間後に無効になります。</p>
    </form>
  </div>;

  const rows = filter === "all" ? properties : properties.filter((property) => property.status === filter);
  const downloadFile = (filename: string, contents: string, type: string) => {
    try {
      const blob = new Blob([contents], { type });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch { return false; }
  };
  const confirmExport = () => window.confirm("書き出しには連絡先やメッセージが含まれます。安全な場所に保存できる場合だけ続けてください。");
  const exportData = () => {
    if (!confirmExport()) return;
    const safeProperties = properties.map(({ editCode: _editCode, ...property }) => property);
    const payload = { exportedAt: new Date().toISOString(), properties: safeProperties, inquiries, wishes, reports, note: "試作サーバーとこのブラウザーに保存されたデータです。連絡先などの個人情報を安全に管理してください。掲載者用編集コードは含めていません。" };
    toast(downloadFile("ibaraki-akiya-demo-data.json", JSON.stringify(payload, null, 2), "application/json") ? "JSONを書き出しました。" : "書き出しに失敗しました。");
  };
  const exportCsv = (collection: "properties" | "inquiries" | "wishes" | "reports") => {
    if (!confirmExport()) return;
    const cell = (value: unknown) => {
      let text = Array.isArray(value) ? value.join(" | ") : value == null ? "" : String(value);
      if (/^[\u0000-\u0020\u00a0\ufeff]*[=+\-@]/.test(text)) text = "'" + text;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const table = (headers: unknown[], data: unknown[][]) => "\uFEFF" + [headers, ...data].map((row) => row.map(cell).join(",")).join("\r\n");
    const statuses: Record<Status, string> = { pending: "確認待ち", public: "公開中", hidden: "非公開", withdrawn: "取下げ" };
    const availability: Record<Property["availability"], string> = { open: "受付中", paused: "受付一時停止", closed: "受付終了" };
    let filename = "";
    let contents = "";
    if (collection === "properties") {
      filename = "ibaraki-akiya-properties.csv";
      contents = table(["掲載状態", "サンプル", "タイトル", "都道府県", "市町村", "掲載区分", "希望価格", "所有者の費用負担目安", "物件種別", "間取り", "構造", "築年", "建物面積㎡", "土地面積㎡", "現況", "問い合わせ受付", "建物・土地の状態", "引渡し", "条件で重視すること", "希望する活用方法", "権利", "用途地域", "税額目安", "駐車場", "設備", "交通・アクセス", "修繕", "その他条件", "告知事項", "写真URL", "掲載者名", "メール", "電話", "登録日時", "閲覧数"], properties.map((property) => [statuses[property.status], property.isSample ? "はい" : "いいえ", property.title, property.prefecture, property.municipality, CAT[property.category], property.price, property.ownerContribution || 0, property.propertyType, property.floorPlan, property.structure, property.builtYear, property.buildingArea, property.landArea, property.occupancy, availability[property.availability || "open"], property.condition, property.handover, SELECTION_PRIORITY_LABELS[property.selectionPriority] ?? "特に指定なし", property.preferredUse, property.rights, property.zoning, property.taxAmount, property.parking, property.utilities, property.access, property.repairs, property.notes, property.disclosure, property.images, property.contactName, property.contactEmail, property.contactPhone, property.createdAt, property.views]));
    } else if (collection === "inquiries") {
      filename = "ibaraki-akiya-inquiries.csv";
      contents = table(["受信日時", "種別", "物件・件名", "お名前", "メール", "電話", "内容", "対応状況"], inquiries.map((item) => [item.createdAt, item.kind, item.propertyTitle, item.name, item.email, item.phone, item.message, item.status]));
    } else if (collection === "wishes") {
      filename = "ibaraki-akiya-wishes.csv";
      contents = table(["登録日時", "お名前", "メール", "電話", "都道府県", "市町村", "掲載区分", "予算", "希望条件", "対応状況"], wishes.map((item) => [item.createdAt, item.name, item.email, item.phone, item.prefecture, item.municipality, item.category, item.budget, item.message, item.status]));
    } else {
      filename = "ibaraki-akiya-reports.csv";
      contents = table(["報告日時", "物件ID", "物件タイトル", "理由", "補足", "確認済み"], reports.map((item) => [item.createdAt, item.propertyId, properties.find((property) => property.id === item.propertyId)?.title || "削除済み物件", item.reason, item.message, item.handled ? "はい" : "いいえ"]));
    }
    toast(downloadFile(filename, contents, "text/csv;charset=utf-8") ? "CSVを書き出しました。" : "CSVの書き出しに失敗しました。");
  };
  const resetData = async () => {
    if (!window.confirm("サーバー上の掲載・問い合わせ・希望・報告データと、このブラウザーの保存データをすべて消去します。初期サンプルは残ります。よろしいですか？")) return;
    try { await resetAdminData(token); }
    catch (error) { toast(error instanceof Error ? error.message : "サーバーデータを初期化できませんでした。"); return; }
    Object.values(storageKeys).forEach((key) => { try { localStorage.removeItem(key); } catch { /* ignore */ } });
    setProperties(() => loadProperties()); setInquiries(() => []); setWishes(() => []); setReports(() => []);
    setFavorites(() => []); setSearches(() => []); setRecent(() => []); setCompare(() => []);
    toast("試作データを初期化しました。");
  };

  return <div className="wrap page-wrap">
    <Breadcrumbs items={[{ label: "ホーム", to: "/" }, { label: "運営者エリア" }]} />
    <div className="page-heading"><div><div className="kicker">SERVER ADMIN</div><h1>運営管理</h1><p>この試作サーバーに保存された申請と問い合わせを確認できます。メール通知はありません。</p></div><div className="admin-heading-actions"><span className="status status-public">管理者ログイン中</span><button className="button button-outline button-small" onClick={logout}>ログアウト</button></div></div>
    <div className="admin-metrics"><div><small>掲載申請</small><b>{properties.filter((property) => property.status === "pending").length}</b></div><div><small>公開中</small><b>{properties.filter((property) => property.status === "public").length}</b></div><div><small>問い合わせ</small><b>{inquiries.length}</b></div><div><small>掲載報告</small><b>{reports.filter((report) => !report.handled).length}</b></div><div><small>希望条件</small><b>{wishes.length}</b></div></div>
    <div className="admin-tabs"><button className={tab === "properties" ? "active" : ""} onClick={() => setTab("properties")}>物件</button><button className={tab === "inquiries" ? "active" : ""} onClick={() => setTab("inquiries")}>問い合わせ</button><button className={tab === "reports" ? "active" : ""} onClick={() => setTab("reports")}>掲載報告</button><button className={tab === "wishes" ? "active" : ""} onClick={() => setTab("wishes")}>希望条件</button><button className={tab === "data" ? "active" : ""} onClick={() => setTab("data")}>データ管理</button></div>
    {tab === "properties" && <section className="admin-panel">
      <div className="admin-panel-head"><h2>掲載物件の審査・管理</h2><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">すべて</option><option value="pending">確認待ち</option><option value="public">公開中</option><option value="hidden">非公開</option><option value="withdrawn">取下げ</option></select></div>
      <div className="admin-list">{rows.map((property) => <article key={property.id} className="admin-row"><Cover property={property}/><div className="admin-row-main">
        <div className="admin-row-title"><b>{property.title}</b><StatusBadge status={property.status}/>{property.listingStage === "provisional" && <span className="status status-provisional" title="本公開に必要な項目（建物・土地の状態、面積など）が不足しています">仮掲載・情報不足</span>}<AvailabilityBadge availability={property.availability}/></div>
        <span>{property.prefecture} {property.municipality} · {CAT[property.category]} · {money(property.price)}{property.ownerContribution > 0 ? ` · 所有者負担 ${money(property.ownerContribution)}` : ""}</span>
        <small>{property.isSample ? "架空サンプル" : "掲載者 " + property.contactName} · {new Date(property.createdAt).toLocaleDateString("ja-JP")} · 閲覧 {property.views}</small>
        <div className="admin-actions">
          <button disabled={property.isSample} onClick={() => void updatePropertyStatus(property, { status: "public" })}>承認して公開</button>
          <button disabled={property.isSample} onClick={() => void updatePropertyStatus(property, { status: "hidden" })}>非公開</button>
          <button disabled={property.isSample} onClick={async () => { if (!window.confirm("この物件を削除します。よろしいですか？")) return; try { await deleteAdminProperty(token, property.id); } catch (error) { if (!(error instanceof ApiRequestError && error.status === 404)) { toast(error instanceof Error ? error.message : "削除できませんでした。"); return; } } setProperties((all) => all.filter((item) => item.id !== property.id)); toast("物件を削除しました。"); }}>削除</button>
        </div>
      </div></article>)}</div>
    </section>}
    {tab === "inquiries" && <section className="admin-panel"><h2>問い合わせ</h2>{inquiries.length ? <div className="table-wrap"><table><thead><tr><th>受信日</th><th>種別</th><th>物件・件名</th><th>お名前</th><th>連絡先</th><th>内容</th><th>対応状況</th></tr></thead><tbody>{inquiries.map((item) => <tr key={item.id}><td>{new Date(item.createdAt).toLocaleDateString("ja-JP")}</td><td>{item.kind === "property" ? "物件" : item.kind === "wish-application" ? "希望申込" : "一般"}</td><td>{item.propertyTitle}</td><td>{item.name}</td><td>{item.email}<br/>{item.phone}</td><td>{item.message}</td><td><select value={item.status} onChange={(event) => void updateRecord("inquiries", item.id, { status: event.target.value as Inquiry["status"] })}><option value="new">未対応</option><option value="in-progress">対応中</option><option value="closed">対応済み</option></select></td></tr>)}</tbody></table></div> : <div className="empty-state compact-empty">問い合わせはありません。</div>}</section>}
    {tab === "reports" && <section className="admin-panel"><h2>掲載報告</h2>{reports.length ? <div className="admin-list">{reports.map((report) => <article className="admin-row report-row-admin" key={report.id}><div><b>{properties.find((property) => property.id === report.propertyId)?.title || "削除済み物件"}</b><p>{report.reason} · {report.message || "補足なし"}</p><small>{new Date(report.createdAt).toLocaleString("ja-JP")}</small></div><button onClick={() => void updateRecord("reports", report.id, { handled: true })}>{report.handled ? "確認済み" : "確認済みにする"}</button></article>)}</div> : <div className="empty-state compact-empty">掲載報告はありません。</div>}</section>}
    {tab === "wishes" && <section className="admin-panel"><h2>希望条件の登録・申込</h2>{wishes.length ? <div className="table-wrap"><table><thead><tr><th>登録日</th><th>名前</th><th>連絡先</th><th>エリア</th><th>掲載区分</th><th>予算</th><th>条件</th><th>対応状況</th></tr></thead><tbody>{wishes.map((wish) => <tr key={wish.id}><td>{new Date(wish.createdAt).toLocaleDateString("ja-JP")}</td><td>{wish.name}</td><td>{wish.email || "—"}<br/>{wish.phone || "—"}</td><td>{wish.prefecture} {wish.municipality}</td><td>{wish.category}</td><td>{wish.budget}</td><td>{wish.message}</td><td><select value={wish.status} onChange={(event) => void updateRecord("wishes", wish.id, { status: event.target.value as Wish["status"] })}><option value="new">未対応</option><option value="in-progress">対応中</option><option value="closed">対応済み</option></select></td></tr>)}</tbody></table></div> : <div className="empty-state compact-empty">希望条件はありません。</div>}</section>}
    {tab === "data" && <section className="admin-panel">
      <h2>データ管理</h2>
      <p className="muted">申請、問い合わせ、希望条件、報告はサーバーのJSONデータファイルにも保存されています。消去後の復元はできません。</p>
      <div className="admin-actions"><button onClick={exportData}>すべてのデータをJSONで出力</button><button onClick={() => exportCsv("properties")}>物件をCSVで出力</button><button onClick={() => exportCsv("inquiries")}>問い合わせをCSVで出力</button><button onClick={() => exportCsv("wishes")}>希望条件をCSVで出力</button><button onClick={() => exportCsv("reports")}>掲載報告をCSVで出力</button><button onClick={() => void resetData()}>サーバーとブラウザーのデータを初期化</button></div>
      <small className="muted">初期化するとサーバー上の利用者データと、このブラウザーのお気に入り・検索・履歴・比較・下書きが消えます。架空の初期サンプルは残ります。</small>
    </section>}
  </div>;
}


import { LuBadgeCheck, LuExternalLink } from "react-icons/lu";
import { listPrice } from "../../domain/rent";
// 運営画面の各パネル（仕様書 v0.2 の 6-3・15 章）：審査・会員・通報・送信メール・操作履歴。
import { useState } from "react";
import { Badges } from "../../components/LoginRequired";
import { Cover } from "../../components/PropertyCard";
import { AvailabilityBadge, StatusBadge } from "../../components/ui";
import { CAT, STATUS_LABELS } from "../../domain/constants";
import { money } from "../../domain/format";
import type { Property, Status } from "../../domain/types";
import { SHOWN_VERIFY_ITEMS, statusesFor, statusText, type VerifyKey } from "../../domain/verification";
import { completenessOf } from "../../domain/completeness";
import { placeOf } from "../../domain/rent";
import { adminDeleteLink, adminLinkVisibility, adminVerify, decideUser, reviewProperty, viewReportedMessage, type AdminData, type AdminProperty, type AdminReport, type AdminUser } from "../../lib/api";

const dateText = (iso?: string) => iso ? new Date(iso).toLocaleString("ja-JP", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
const errorText = (reason: unknown, fallback: string) => reason instanceof Error ? reason.message : fallback;
const ACTION_LABELS: Record<string, string> = { submitted: "申請", edited: "掲載者が編集", "edited-live": "掲載中に編集（事後確認）", acknowledged: "変更を確認済み", "expert-verified": "専門家の確認を登録", "ownership-verified": "所有権・貸す（売る）権限を確認", "ownership-cleared": "所有権確認を取り消し", approved: "公開承認", revision: "修正依頼", rejected: "却下", hidden: "掲載停止", sold: "成約済み", restore: "掲載再開", renewed: "掲載更新", closed: "掲載終了", negotiating: "交渉中", "not-negotiating": "交渉中を解除", claimed: "アカウントに引き継ぎ" };

/** 審査：自動チェックの結果を見て、公開承認・修正依頼・却下・掲載停止などを行う。 */
export function ReviewPanel({ token, properties, onUpdated, onDelete, toast }: { token: string; properties: AdminProperty[]; onUpdated: (property: Property) => void; onDelete: (property: Property) => void; toast: (message: string) => void }) {
  const [filter, setFilter] = useState<"all" | "liveEdit" | Status>("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [openHistory, setOpenHistory] = useState("");
  const rows = (filter === "all" ? properties : filter === "liveEdit" ? properties.filter((property) => property.liveEdit) : properties.filter((property) => property.status === filter))
    .sort((a, b) => (a.status === "pending" ? -1 : 0) - (b.status === "pending" ? -1 : 0) || b.createdAt.localeCompare(a.createdAt));
  const act = async (property: AdminProperty, action: Parameters<typeof reviewProperty>[2]) => {
    const note = (notes[property.id] || "").trim();
    if ((action === "revision" || action === "reject") && !note) { toast("修正依頼・却下の理由をメモ欄に入力してください。"); return; }
    try { const updated = await reviewProperty(token, property.id, action, note); onUpdated(updated); setNotes((all) => ({ ...all, [property.id]: "" })); toast(action === "ownership" ? `「${property.title}」を所有権確認済みにしました。` : action === "ownership-clear" ? `「${property.title}」の所有権確認を取り消しました。` : `「${property.title}」を${STATUS_LABELS[updated.status]}にしました。`); }
    catch (reason) { toast(errorText(reason, "操作できませんでした。")); }
  };
  const counts = (status: Status) => properties.filter((property) => property.status === status).length;
  return <section className="admin-panel">
    <div className="admin-panel-head"><h2>掲載審査・物件管理</h2>
      <select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
        <option value="pending">審査待ち（{counts("pending")}）</option><option value="liveEdit">公開中の変更・事後確認（{properties.filter((property) => property.liveEdit).length}）</option><option value="revision">修正依頼中（{counts("revision")}）</option><option value="public">掲載中（{counts("public")}）</option>
        <option value="expired">掲載休止中（{counts("expired")}）</option><option value="sold">成約済み（{counts("sold")}）</option><option value="hidden">掲載停止（{counts("hidden")}）</option>
        <option value="rejected">掲載見送り（{counts("rejected")}）</option><option value="closed">掲載終了（{counts("closed")}）</option><option value="all">すべて（{properties.length}）</option>
      </select></div>
    <p className="tiny muted">自動チェックは審査の補助です。所有権や貸す（売る）権限を証明するものではありません。相続・代理・共有名義などは、必要に応じて追加資料（登記事項証明書・委任状・相続関係資料・共有者の同意資料）の提出を掲載者に依頼してください。</p>
    {rows.length === 0 ? <div className="empty-state compact-empty">該当する物件はありません。</div> : <div className="admin-list">{rows.map((property) => <article key={property.id} className="admin-row review-row"><Cover property={property}/><div className="admin-row-main"><span className="cmp-chip">充実度 {completenessOf(property as unknown as Record<string, unknown>).percent}%</span>
      <div className="admin-row-title"><b>{property.title}</b><StatusBadge status={property.status}/>{property.listingStage === "provisional" && <span className="status status-provisional">仮掲載・情報不足</span>}{property.liveEdit && <span className="status status-provisional">公開中に変更あり（事後確認）</span>}{property.importSource && <span className="status status-provisional" title={property.importSource}>取り込み：{/^https?:/.test(property.importSource) ? new URL(property.importSource).hostname : property.importSource}</span>}<AvailabilityBadge availability={property.availability}/>{property.negotiating && <span className="status">交渉中</span>}</div>
      <span>{placeOf(property)}{[property.detailTown, property.detailChome, property.detailBanchi, property.detailBuilding].some(Boolean) || property.detailAddress ? `（詳しい住所：${[property.detailTown, property.detailChome, property.detailBanchi, property.detailBuilding].filter(Boolean).join(" ") || property.detailAddress}）` : ""} · {CAT[property.category]} · {listPrice(property)}{property.ownerContribution > 0 ? ` · 引取り費用 ${money(property.ownerContribution)}` : ""}</span>
      <small>{property.isSample ? "架空サンプル" : property.owner ? <>掲載者 {property.owner.name || "（表示名なし）"}（{property.owner.email}） <Badges badges={property.owner.badges}/></> : `以前の方式の掲載 · ${property.contactName}`} · 申請 {dateText(property.createdAt)}{property.expiresAt ? ` · 期限 ${dateText(property.expiresAt)}` : ""} · 閲覧 {property.views}</small>
      {property.checks && property.checks.length > 0 && <ul className="review-checks">{property.checks.map((check, i) => <li key={i} className={"is-" + check.level}>{check.level === "error" ? "要対応" : check.level === "warn" ? "要確認" : "参考"}：{check.message}</li>)}</ul>}
      {!property.isSample && <>
        <textarea className="review-note-input" rows={2} placeholder="掲載者へのメモ（修正依頼・却下では必須。掲載者のマイページとメールに表示されます）" value={notes[property.id] || ""} onChange={(e) => setNotes((all) => ({ ...all, [property.id]: e.target.value }))}/>
        <div className="admin-actions">
          {["pending", "revision", "rejected", "hidden"].includes(property.status) && <button onClick={() => void act(property, "approve")}>公開承認</button>}
          {property.liveEdit && <button onClick={() => void act(property, "ack")}>変更を確認済みにする（{property.liveEdit.fields.join("・")}）</button>}
          {["pending", "public"].includes(property.status) && <button onClick={() => void act(property, "revision")}>修正依頼</button>}
          {["pending", "revision"].includes(property.status) && <button onClick={() => void act(property, "reject")}>却下</button>}
          {["public", "expired"].includes(property.status) && <button onClick={() => void act(property, "stop")}>掲載停止</button>}
          {["public", "expired"].includes(property.status) && <button onClick={() => void act(property, "sold")}>成約済みにする</button>}
          {["hidden", "expired", "sold"].includes(property.status) && <button onClick={() => void act(property, "restore")}>掲載再開</button>}
          {property.ownershipVerified
            ? <button onClick={() => void act(property, "ownership-clear")}>所有権確認を取り消す</button>
            : <button title="登記事項証明書・委任状・相続関係資料・共有者の同意などを確認したとき" onClick={() => void act(property, "ownership")}>所有権・貸す（売る）権限を確認済みにする</button>}
          <button onClick={() => setOpenHistory((current) => current === property.id ? "" : property.id)}>審査履歴</button>
          <button onClick={() => onDelete(property)}>削除</button>
        </div>
        <ExpertVerifyForm token={token} property={property} onUpdated={onUpdated} toast={toast}/>
        {openHistory === property.id && <ol className="review-history">{(property.reviewHistory || []).map((entry, i) => <li key={i}>{dateText(entry.at)} · {ACTION_LABELS[entry.action] || entry.action}（{entry.by === "admin" ? "運営者" : "掲載者"}）{entry.note ? ` · ${entry.note}` : ""}</li>)}</ol>}
      </>}
    </div></article>)}</div>}
  </section>;
}

/** 会員：本人確認・宅建業者確認・利用停止。 */
export function UsersPanel({ token, users, onChanged, toast }: { token: string; users: AdminUser[]; onChanged: () => void; toast: (message: string) => void }) {
  const [filter, setFilter] = useState<"all" | "identity" | "company">("identity");
  const rows = users.filter((user) => filter === "all" || (filter === "identity" ? user.identity.status === "pending" : user.company?.status === "pending"));
  const decide = async (user: AdminUser, kind: "identity" | "company" | "suspend", body: { decision?: "verified" | "rejected"; suspended?: boolean }) => {
    try { await decideUser(token, user.id, kind, body); toast("更新しました。"); onChanged(); }
    catch (reason) { toast(errorText(reason, "更新できませんでした。")); }
  };
  const docLabel = (type?: string) => ({ "driver-license": "運転免許証", "my-number-card": "マイナンバーカード", other: "その他の公的書類" } as Record<string, string>)[type || ""] || "";
  return <section className="admin-panel">
    <div className="admin-panel-head"><h2>会員管理</h2><select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
      <option value="identity">本人確認の申請（{users.filter((u) => u.identity.status === "pending").length}）</option>
      <option value="company">宅建業者の確認申請（{users.filter((u) => u.company?.status === "pending").length}）</option>
      <option value="all">すべての会員（{users.length}）</option></select></div>
    <p className="tiny muted">本人確認は、外部の本人確認サービス（eKYC）を導入するまで、申請内容をもとに運営者が確認します。宅建業者は、免許番号を国土交通省・都道府県の業者検索で確認してください。</p>
    {rows.length === 0 ? <div className="empty-state compact-empty">該当する会員はいません。</div> : <div className="table-wrap"><table><thead><tr><th>会員</th><th>区分</th><th>本人確認</th><th>宅建業者</th><th>物件</th><th>操作</th></tr></thead><tbody>{rows.map((user) => <tr key={user.id}>
      <td>{user.name || "（表示名なし）"}<br/><small>{user.email}{user.emailVerified ? <LuBadgeCheck className="icon" aria-hidden="true"/> : "（メール未確認）"}</small><br/><small>登録 {dateText(user.createdAt)}</small></td>
      <td>{user.accountType === "company" ? "不動産会社" : "一般"}{user.suspended && <><br/><b className="chat-close">利用停止中</b></>}</td>
      <td>{{ none: "未申請", pending: "確認待ち", verified: "確認済み", rejected: "確認できず" }[user.identity.status] || user.identity.status}{user.identity.legalName && <><br/><small>{user.identity.legalName} · {docLabel(user.identity.documentType)}</small></>}
        {user.identity.status === "pending" && <div className="admin-actions"><button onClick={() => void decide(user, "identity", { decision: "verified" })}>確認済みにする</button><button onClick={() => void decide(user, "identity", { decision: "rejected" })}>確認できず</button></div>}</td>
      <td>{user.company ? <>{user.company.name}<br/><small>{user.company.licenseNumber} · {user.company.representative}<br/>{user.company.address}</small><br/><a className="text-link" href="https://etsuran2.mlit.go.jp/TAKKEN/takkenKensaku.do" target="_blank" rel="noreferrer">国土交通省の宅建業者検索で免許を照合<LuExternalLink className="icon" aria-hidden="true"/></a><small className="muted">（免許の有効期間は5年。更新時に再確認）</small><br/>{{ pending: "確認待ち", verified: "確認済み", rejected: "確認できず" }[user.company.status]}
        {user.company.status === "pending" && <div className="admin-actions"><button onClick={() => void decide(user, "company", { decision: "verified" })}>確認済みにする</button><button onClick={() => void decide(user, "company", { decision: "rejected" })}>確認できず</button></div>}</> : "—"}</td>
      <td>{user.propertyCount}</td>
      <td><button onClick={() => { if (window.confirm(user.suspended ? "利用停止を解除しますか？" : "この会員を利用停止にしますか？（ログアウトされ、ログインできなくなります）")) void decide(user, "suspend", { suspended: !user.suspended }); }}>{user.suspended ? "停止を解除" : "利用停止"}</button></td>
    </tr>)}</tbody></table></div>}
  </section>;
}

/** 通報されたメッセージの確認（開いた記録が操作履歴に残る）。 */
export function MessageReport({ token, report }: { token: string; report: AdminReport }) {
  const [message, setMessage] = useState<{ sender: string; text: string; createdAt: string } | null>(null);
  const [error, setError] = useState("");
  if (report.kind !== "message") return null;
  return <div className="reported-message">
    {message ? <blockquote><small>{message.sender === "owner" ? "掲載者" : "検討者"}・{dateText(message.createdAt)}</small><p>{message.text || "（ファイルのみ）"}</p></blockquote>
      : <button className="text-link" onClick={() => viewReportedMessage(token, report.id).then(setMessage).catch((reason) => setError(errorText(reason, "表示できませんでした。")))}>通報されたメッセージを表示（記録が残ります）</button>}
    {error && <div className="error-box">{error}</div>}
  </div>;
}

export function OutboxPanel({ outbox }: { outbox: NonNullable<AdminData["outbox"]> }) {
  return <section className="admin-panel"><h2>送信メール</h2>
    <p className="tiny muted">メール送信サービス（RESEND_API_KEY と MAIL_FROM）が未設定の間は、メールは送られずにここに保存されます。本番では必ず設定してください。</p>
    {outbox.length === 0 ? <div className="empty-state compact-empty">送信メールはありません。</div> : <div className="admin-list">{outbox.map((mail) => <article key={mail.id} className="admin-row"><div className="admin-row-main">
      <div className="admin-row-title"><b>{mail.subject}</b><span className={"status " + (mail.delivered ? "status-public" : "status-pending")}>{mail.delivered ? "送信済み" : "未送信（保存のみ）"}</span></div>
      <small>宛先 {mail.to} · {dateText(mail.createdAt)}</small>
      {mail.text && <details><summary>本文</summary><pre className="mail-body">{mail.text}</pre></details>}
    </div></article>)}</div>}
  </section>;
}

export function AuditPanel({ auditLog }: { auditLog: NonNullable<AdminData["auditLog"]> }) {
  return <section className="admin-panel"><h2>操作履歴</h2>
    {auditLog.length === 0 ? <div className="empty-state compact-empty">記録はありません。</div> : <div className="table-wrap"><table><thead><tr><th>日時</th><th>操作</th><th>対象</th><th>内容</th></tr></thead><tbody>{auditLog.map((entry) => <tr key={entry.id}><td>{dateText(entry.at)}</td><td>{entry.action}</td><td><small>{entry.target}</small></td><td>{entry.detail}</td></tr>)}</tbody></table></div>}
  </section>;
}

/** 専門家（宅建士・役所・測量など）の確認を、資料を見たうえで運営者が登録する。 */
function ExpertVerifyForm({ token, property, onUpdated, toast }: { token: string; property: Property; onUpdated: (property: Property) => void; toast: (message: string) => void }) {
  const [form, setForm] = useState({ key: "water", status: "ok", basis: "", date: "", by: "", note: "" });
  const save = async () => {
    try { const updated = await adminVerify(token, property.id, form); onUpdated(updated); toast("確認済みを登録しました。"); setForm({ ...form, basis: "", date: "", by: "", note: "" }); }
    catch (reason) { toast(reason instanceof Error ? reason.message : "登録できませんでした。"); }
  };
  return <details className="expert-verify"><summary>確認済みを登録（運営者が根拠を確認したとき）</summary>
    <div className="expert-verify-grid">
      <label>項目<select value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value, status: form.status === "conditional" && !["rebuild", "roadAccess"].includes(e.target.value) ? "ok" : form.status })}>{SHOWN_VERIFY_ITEMS.filter((item) => item.key !== "rebuild").map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}<option value="termite">シロアリ被害（回答を確認）</option><option value="buildingState">建物の状態（回答を確認）</option></select></label>
      {["termite", "buildingState"].includes(form.key)
        ? <label>状態<span className="muted small">掲載者の回答「{String((property as unknown as Record<string, unknown>)[form.key] || "未回答")}」を確認済みにします</span></label>
        : <label>状態<select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{statusesFor(form.key as VerifyKey).map((status) => <option key={status} value={status}>{statusText(form.key, status).label}</option>)}</select></label>}
      <label>確認根拠<input value={form.basis} onChange={(e) => setForm({ ...form, basis: e.target.value })} placeholder="例：建築計画概要書・役所での聞き取り"/></label>
      <label>確認日<input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })}/></label>
      <label>確認者<input value={form.by} onChange={(e) => setForm({ ...form, by: e.target.value })} placeholder="例：宅建士 山田"/></label>
      <label>備考<input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })}/></label>
    </div>
    <button type="button" onClick={() => void save()}>登録する</button>
  </details>;
}

/** 事業者の外部リンク：登録URL・登録者・通報の数。非表示・削除ができる。 */
export function LinksPanel({ token, links, toast, onChanged }: { token: string; links: NonNullable<AdminData["profileLinks"]>; toast: (message: string) => void; onChanged: () => void }) {
  const [onlyReported, setOnlyReported] = useState(false);
  const rows = links.filter((link) => !onlyReported || link.reported > 0).sort((a, b) => b.reported - a.reported || String(b.createdAt).localeCompare(String(a.createdAt)));
  const act = async (run: () => Promise<unknown>, message: string) => { try { await run(); toast(message); onChanged(); } catch (reason) { toast(reason instanceof Error ? reason.message : "操作できませんでした。"); } };
  return <section className="admin-panel">
    <h2>外部リンク（事業者の公式サイト・SNS）</h2>
    <label className="filter-check"><input type="checkbox" checked={onlyReported} onChange={(e) => setOnlyReported(e.target.checked)}/>通報があるものだけ</label>
    {rows.length === 0 ? <div className="empty-state compact-empty">該当する外部リンクはありません。</div> : <div className="admin-list">{rows.map((link) => <article key={link.id} className="admin-row">
      <div className="admin-row-main">
        <b>{link.platform} ・ <a href={link.url} target="_blank" rel="noopener noreferrer nofollow">{link.url}</a></b>
        <small>{link.ownerName}（{link.ownerEmail}）・{link.isPublic ? "公開" : "非公開"}{link.hiddenByAdmin ? "・運営が非表示中" : ""}{link.reported ? `・未対応の通報 ${link.reported}件` : ""}</small>
      </div>
      <div className="admin-actions">
        <button onClick={() => void act(() => adminLinkVisibility(token, link.id, !link.hiddenByAdmin), link.hiddenByAdmin ? "表示に戻しました。" : "非表示にしました。")}>{link.hiddenByAdmin ? "表示に戻す" : "非表示にする"}</button>
        <button onClick={() => void act(() => adminDeleteLink(token, link.id), "削除しました。")}>削除</button>
      </div>
    </article>)}</div>}
  </section>;
}

/** 物件情報の充実度：分布と、充実度の低い物件（足りない項目つき）。 */
export function CompletenessPanel({ properties }: { properties: AdminProperty[] }) {
  const rows = properties.filter((p) => ["public", "pending", "revision"].includes(p.status)).map((p) => ({ p, c: completenessOf(p as unknown as Record<string, unknown>) })).sort((a, b) => a.c.percent - b.c.percent);
  const buckets = [[0, 39], [40, 59], [60, 79], [80, 100]].map(([lo, hi]) => ({ label: `${lo}〜${hi}%`, count: rows.filter((r) => r.c.percent >= lo && r.c.percent <= hi).length }));
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const average = rows.length ? Math.round(rows.reduce((sum, r) => sum + r.c.percent, 0) / rows.length) : 0;
  return <section className="admin-panel">
    <h2>物件情報の充実度</h2>
    <p className="muted small">掲載中・審査中・修正依頼中の{rows.length}件。平均 {average}%。充実度は入力の量の目安で、情報の正確さを示すものではありません。</p>
    <ul className="cmp-dist">{buckets.map((b) => <li key={b.label}><span>{b.label}</span><i style={{ width: `${(b.count / max) * 100}%` }}/><b>{b.count}件</b></li>)}</ul>
    <h3>充実度の低い物件</h3>
    {rows.length === 0 ? <div className="empty-state compact-empty">対象の物件はありません。</div> : <div className="admin-list">{rows.slice(0, 50).map(({ p, c }) => <article key={p.id} className="admin-row"><div className="admin-row-main">
      <b>{c.percent}%　{p.title}</b>
      <small>{p.prefecture}{p.municipality}・{p.owner?.email || "以前の方式の掲載"}</small>
      <small>未入力：{c.missing.slice(0, 8).map((i) => i.label).join("・")}{c.missing.length > 8 ? ` ほか${c.missing.length - 8}件` : ""}</small>
    </div></article>)}</div>}
  </section>;
}

import { LuBell, LuBellOff, LuMessagesSquare } from "react-icons/lu";
import { useEffect, useState } from "react";
import type { Auth } from "../app/useAuth";
import { ChatPanel, ChatView } from "../components/ChatPanel";
import { LoginRequired } from "../components/LoginRequired";
import { Breadcrumbs, Field } from "../components/ui";
import type { MemberTalk, Property } from "../domain/types";
import { listMyTalks, openTalkSession } from "../lib/api";
import type { SavedTalk } from "../lib/storage";
import { SafetyButton, SafetyDialog } from "../components/SafetyNotice";
import { thumbOf } from "../domain/sampleImages";

const listTime = (iso: string) => {
  const date = new Date(iso);
  if (date.toDateString() === new Date().toDateString()) return date.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === new Date(Date.now() - 86400000).toDateString()) return "昨日";
  return date.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" });
};
type ListFilter = "all" | "unread" | "requester" | "owner";
const FILTERS: [ListFilter, string][] = [["all", "すべて"], ["unread", "未読"], ["requester", "問い合わせた物件"], ["owner", "自分の物件"]];

/**
 * 会員のトーク画面（メッセンジャー型）。左に一覧、右に会話。スマホでは一覧→会話の順に切り替わる。
 * まだ読んでいないトークは太字と件数で目立たせる。開いているトークは URL（/talks?t=…）で持つので「戻る」で一覧に戻れる。
 */
export function Messenger({ go, auth, search, basePath = "/talks" }: { go: (to: string) => void; auth: Auth; search: string; basePath?: string }) {
  const [talks, setTalks] = useState<MemberTalk[] | null>(null);
  const [filter, setFilter] = useState<ListFilter>("all");
  const params = new URLSearchParams(search);
  const selectedId = params.get("t") || "";
  const load = () => listMyTalks().then((result) => setTalks(result.talks)).catch(() => setTalks((current) => current ?? []));
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 15000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.user?.id]);
  const open = (id: string) => {
    const next = new URLSearchParams(search); next.set("t", id);
    setTalks((all) => (all || []).map((item) => item.id === id ? { ...item, unread: 0 } : item));
    go(`${basePath}?${next.toString()}`);
  };
  const back = () => { const next = new URLSearchParams(search); next.delete("t"); const query = next.toString(); go(query ? `${basePath}?${query}` : basePath); };

  if (talks === null) return <p className="muted">読み込んでいます…</p>;
  const unreadTotal = talks.reduce((sum, talk) => sum + talk.unread, 0);
  const rows = talks.filter((talk) => filter === "all" || (filter === "unread" ? talk.unread > 0 : talk.role === filter));
  const selected = talks.find((talk) => talk.id === selectedId);

  return <div className={"messenger" + (selected ? " has-selection" : "")}>
    <aside className="messenger-list" aria-label="トーク一覧">
      <div className="messenger-list-head">
        <b>トーク{unreadTotal > 0 && <span className="unread-count">未読 {unreadTotal}</span>}</b>
        <div className="messenger-filters" role="tablist">{FILTERS.map(([value, label]) => <button key={value} role="tab" aria-selected={filter === value} className={filter === value ? "is-current" : ""} onClick={() => setFilter(value)}>{label}</button>)}</div>
      </div>
      {talks.length === 0 ? <div className="messenger-empty"><LuMessagesSquare className="messenger-empty-icon" aria-hidden="true"/><b>まだトークはありません</b><p>物件ページの「問い合わせる」から、掲載者にメッセージを送れます。</p><div className="button-row"><button className="button button-dark button-small" onClick={() => go("/listings")}>物件を探す</button><button className="button button-outline button-small" onClick={() => go("/favorites")}>「気になる」を見る</button></div></div>
        : rows.length === 0 ? <div className="messenger-empty"><p>{filter === "unread" ? "未読のトークはありません。" : "該当するトークはありません。"}</p></div>
        : <ul className="talk-rows">{rows.map((talk) => <li key={talk.id}>
          <button type="button" className={"talk-row" + (talk.unread > 0 ? " is-unread" : "") + (talk.id === selectedId ? " is-active" : "") + (talk.status === "closed" ? " is-closed" : "")} onClick={() => open(talk.id)} aria-current={talk.id === selectedId ? "true" : undefined}>
            <span className="talk-thumb">{talk.propertyImage ? <img src={thumbOf(talk.propertyImage)} alt="" loading="lazy" decoding="async"/> : <span aria-hidden="true">家</span>}</span>
            <span className="talk-row-body">
              <span className="talk-row-top"><span className="talk-row-name">{talk.counterpartName}{talk.counterpartName === "掲載者" ? "" : "さん"}</span><time>{listTime(talk.lastMessageAt)}</time></span>
              <span className="talk-row-property">{talk.role === "owner" ? "自分の物件" : "問い合わせ"}・{talk.propertyTitle || "物件"}{talk.status === "closed" ? "（終了）" : ""}</span>
              <span className="talk-row-preview"><span>{talk.lastSender && talk.lastSender === talk.role ? "あなた：" : ""}{talk.lastMessagePreview || "メッセージはまだありません"}</span>{talk.unread > 0 && <b className="talk-row-badge" aria-label={`未読${talk.unread}件`}>{talk.unread}</b>}</span>
            </span>
          </button>
        </li>)}</ul>}
    </aside>
    <section className="messenger-pane">
      {selected
        ? <ChatPanel key={selected.id} talkId={selected.id} variant="full" onBack={back} onOpenProperty={() => go("/properties/" + encodeURIComponent(selected.propertyId))}
            onIdentityRequired={() => go("/mypage?tab=account#identity")}
            onRead={() => { setTalks((all) => (all || []).map((item) => item.id === selected.id ? { ...item, unread: 0 } : item)); void auth.refreshUnread(); void load(); }}/>
        : <div className="messenger-placeholder"><span><LuMessagesSquare className="icon" aria-hidden="true"/></span><p>{talks.length ? "左の一覧からトークを選んでください。" : "トークが始まると、ここに表示されます。"}</p></div>}
    </section>
  </div>;
}

/** ブラウザーの通知（サイトを開いているあいだ、ほかのタブを見ていても新着を知らせる）。 */
function BrowserNotificationToggle() {
  const supported = typeof window !== "undefined" && "Notification" in window;
  const [permission, setPermission] = useState(supported ? Notification.permission : "denied");
  if (!supported || permission === "granted") return supported && permission === "granted" ? <small className="muted"><LuBell className="icon" aria-hidden="true"/>ブラウザー通知：オン</small> : null;
  if (permission === "denied") return <small className="muted"><LuBellOff className="icon" aria-hidden="true"/>ブラウザー通知はブラウザーの設定でオフになっています</small>;
  return <button type="button" className="button button-outline button-small" onClick={() => void Notification.requestPermission().then(setPermission)}><LuBell className="icon" aria-hidden="true"/>新着をブラウザーでも通知する</button>;
}

/** トーク（/talks）。会員のトークと、以前の方式（トークコード）で始めたトーク。 */
export function TalksPage({ go, auth, search, properties, savedTalks, setSavedTalks }: { go: (to: string) => void; auth: Auth; search: string; properties: Property[]; savedTalks: SavedTalk[]; setSavedTalks: (update: (all: SavedTalk[]) => SavedTalk[]) => void }) {
  const [openId, setOpenId] = useState("");
  const [form, setForm] = useState({ talkId: "", code: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const titleOf = (talk: SavedTalk) => properties.find((p) => p.id === talk.propertyId)?.title || talk.propertyTitle || "物件";

  const addExisting = async (event: React.FormEvent) => {
    event.preventDefault();
    const talkId = form.talkId.trim(); const code = form.code.trim();
    if (!talkId || !code) { setError("トークIDとトークコードを入力してください。"); return; }
    setBusy(true); setError("");
    try {
      const session = await openTalkSession(talkId, "requester", code);
      setSavedTalks((all) => [{ talkId, talkCode: code, propertyId: "", propertyTitle: session.propertyTitle, startedAt: new Date().toISOString() }, ...all.filter((t) => t.talkId !== talkId)]);
      setOpenId(talkId); setForm({ talkId: "", code: "" });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "トークを開けませんでした。"); }
    finally { setBusy(false); }
  };

  const chatOpen = new URLSearchParams(search).has("t");
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [safetySeen, setSafetySeen] = useState(() => { try { return localStorage.getItem("ib-safety-seen") === "1"; } catch { return true; } });
  return <div className={"wrap page-wrap talks-page" + (chatOpen ? " has-chat" : "")}>
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "トーク" }]} />
    <div className="talks-page-head"><div><h1>トーク</h1><p>問い合わせから交渉まで、ここでやり取りできます。連絡先はお互いに表示されません。新着はマイページの「通知」でお知らせします。</p></div><div className="talks-page-tools">{auth.user && <BrowserNotificationToggle/>}<SafetyButton onOpen={() => setSafetyOpen(true)} dot={!safetySeen}/></div></div>
    <SafetyDialog open={safetyOpen} onClose={() => { setSafetyOpen(false); setSafetySeen(true); try { localStorage.setItem("ib-safety-seen", "1"); } catch { /* 保存できなくても困らない */ } }} go={go}/>
    {!auth.ready ? <p className="muted">読み込んでいます…</p> : auth.user ? <Messenger go={go} auth={auth} search={search}/> : <LoginRequired auth={auth} go={go} next="/talks" purpose="トーク"/>}
    {savedTalks.length > 0 && <section className="legacy-talks">
      <h2>このブラウザーで始めたトーク（以前の方式・デモ）</h2>
      <ul className="talk-list">{savedTalks.map((talk) => <li key={talk.talkId} className="contact-request-item">
        <div className="contact-request-head"><b>{titleOf(talk)}</b>{talk.sample && <span className="tag tag-sample">デモ</span>}</div>
        <div className="talk-actions">
          <button className="button button-outline" onClick={() => setOpenId((current) => current === talk.talkId ? "" : talk.talkId)} aria-expanded={openId === talk.talkId}>{openId === talk.talkId ? "トークを閉じる" : "トークを開く"}</button>
          {talk.propertyId && <button className="text-link" onClick={() => go("/properties/" + encodeURIComponent(talk.propertyId))}>物件を見る</button>}
        </div>
        {openId === talk.talkId && (talk.sample
          ? <ChatView role="requester" counterpart="掲載者" propertyTitle={titleOf(talk)} messages={talk.demoMessages || []} status="open" sending={false} error="" onSend={async () => false} note="架空サンプル物件のデモです。続きは物件ページから送れます。"/>
          : <ChatPanel talkId={talk.talkId} role="requester" code={talk.talkCode}/>)}
      </li>)}</ul>
    </section>}
    <details className="form-card legacy-open">
      <summary>以前の方式（トークID・トークコード）で始めたトークを開く</summary>
      <form onSubmit={addExisting}>
        {error && <div className="error-box" role="alert">{error}</div>}
        <div className="form-grid">
          <Field label="トークID"><input value={form.talkId} onChange={(e) => setForm({ ...form, talkId: e.target.value })} autoComplete="off"/></Field>
          <Field label="トークコード"><input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} autoComplete="off" placeholder="例：ABCD-EFGH-JKLM-NPQR"/></Field>
        </div>
        <div className="wizard-nav"><button className="button button-outline" disabled={busy}>{busy ? "確認しています…" : "トークを開く"}</button></div>
      </form>
    </details>
  </div>;
}

import { useEffect, useState } from "react";
import type { Auth } from "../app/useAuth";
import { ChatPanel, ChatView } from "../components/ChatPanel";
import { Badges, LoginRequired } from "../components/LoginRequired";
import { Breadcrumbs, Field, PageIntro } from "../components/ui";
import type { MemberTalk, Property } from "../domain/types";
import { listMyTalks, openTalkSession } from "../lib/api";
import type { SavedTalk } from "../lib/storage";

const timeText = (iso: string) => new Date(iso).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** 会員のトーク一覧（購入希望者として・掲載者として）。未読数を表示し、開くとその場でやり取りできる。 */
export function MemberTalkList({ go, auth }: { go: (to: string) => void; auth: Auth }) {
  const [talks, setTalks] = useState<MemberTalk[] | null>(null);
  const [openId, setOpenId] = useState("");
  const load = () => listMyTalks().then((result) => setTalks(result.talks)).catch(() => setTalks([]));
  useEffect(() => { void load(); }, [auth.user?.id]);
  if (talks === null) return <p className="muted">読み込んでいます…</p>;
  if (talks.length === 0) return <div className="empty-state compact-empty"><p>まだトークはありません。気になる物件のページから、掲載者にメッセージを送ってみましょう。</p><button className="button button-dark" onClick={() => go("/discover")}>家と出会う　→</button></div>;
  return <ul className="talk-list">{talks.map((talk) => <li key={talk.id} className={"contact-request-item" + (talk.unread ? " has-unread" : "")}>
    <div className="contact-request-head">
      <b>{talk.propertyTitle || "物件"}</b>
      <span className={`contact-status is-${talk.status === "open" ? "approved" : "declined"}`}>{talk.role === "owner" ? "掲載者として" : "問い合わせ"}・{talk.status === "open" ? "やり取り中" : "終了"}</span>
    </div>
    <p>相手：{talk.counterpartName}{talk.counterpartName === "掲載者" ? "" : "さん"} <Badges badges={talk.counterpartBadges}/>　·　最終 {timeText(talk.lastMessageAt)}{talk.unread > 0 && <b className="unread-count">未読 {talk.unread}</b>}</p>
    <div className="talk-actions">
      <button className="button button-outline" onClick={() => setOpenId((current) => current === talk.id ? "" : talk.id)} aria-expanded={openId === talk.id}>{openId === talk.id ? "トークを閉じる" : "💬 トークを開く"}</button>
      <button className="text-link" onClick={() => go("/properties/" + encodeURIComponent(talk.propertyId))}>物件を見る</button>
    </div>
    {openId === talk.id && <ChatPanel talkId={talk.id} onIdentityRequired={() => go("/mypage?tab=account#identity")} onRead={() => { setTalks((all) => (all || []).map((item) => item.id === talk.id ? { ...item, unread: 0 } : item)); void auth.refreshUnread(); }}/>}
  </li>)}</ul>;
}

/** トーク（/talks）。会員のトークと、以前の方式（トークコード）で始めたトーク。 */
export function TalksPage({ go, auth, properties, savedTalks, setSavedTalks }: { go: (to: string) => void; auth: Auth; properties: Property[]; savedTalks: SavedTalk[]; setSavedTalks: (update: (all: SavedTalk[]) => SavedTalk[]) => void }) {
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

  return <div className="wrap page-wrap narrow">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "トーク" }]} />
    <PageIntro kicker="TALK" title="トーク" text="問い合わせから交渉まで、サイト内のトークでやり取りできます。連絡先はお互いに表示されません。"/>
    {!auth.ready ? <p className="muted">読み込んでいます…</p> : auth.user ? <MemberTalkList go={go} auth={auth}/> : <LoginRequired auth={auth} go={go} next="/talks" purpose="トーク"/>}
    {savedTalks.length > 0 && <section className="legacy-talks">
      <h2>このブラウザーで始めたトーク（以前の方式・デモ）</h2>
      <ul className="talk-list">{savedTalks.map((talk) => <li key={talk.talkId} className="contact-request-item">
        <div className="contact-request-head"><b>{titleOf(talk)}</b>{talk.sample && <span className="tag tag-sample">デモ</span>}</div>
        <div className="talk-actions">
          <button className="button button-outline" onClick={() => setOpenId((current) => current === talk.talkId ? "" : talk.talkId)} aria-expanded={openId === talk.talkId}>{openId === talk.talkId ? "トークを閉じる" : "💬 トークを開く"}</button>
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

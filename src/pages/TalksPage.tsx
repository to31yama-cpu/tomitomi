import { useState } from "react";
import { ChatPanel, ChatView } from "../components/ChatPanel";
import { Breadcrumbs, Field, PageIntro } from "../components/ui";
import type { Property } from "../domain/types";
import { openTalkSession } from "../lib/api";
import type { SavedTalk } from "../lib/storage";

/** トーク一覧（検討者向け）。このブラウザーで始めたトークと、別の端末で始めたトークを開く。 */
export function TalksPage({ go, properties, savedTalks, setSavedTalks }: { go: (to: string) => void; properties: Property[]; savedTalks: SavedTalk[]; setSavedTalks: (update: (all: SavedTalk[]) => SavedTalk[]) => void }) {
  const [openId, setOpenId] = useState(savedTalks.length === 1 ? savedTalks[0].talkId : "");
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
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "トークを開けませんでした。");
    } finally { setBusy(false); }
  };

  return <div className="wrap page-wrap narrow">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "トーク" }]} />
    <PageIntro kicker="TALK" title="トーク" text="物件ページから始めた掲載者とのトークです。連絡先はお互いに表示されません。掲載者の方は「掲載内容の管理」からトークを確認できます。"/>
    {savedTalks.length === 0
      ? <div className="empty-state compact-empty"><p>まだトークはありません。気になる物件のページから、掲載者にメッセージを送ってみましょう。</p><button className="button button-dark" onClick={() => go("/discover")}>家と出会う　→</button></div>
      : <ul className="talk-list">{savedTalks.map((talk) => <li key={talk.talkId} className="contact-request-item">
          <div className="contact-request-head"><b>{titleOf(talk)}</b>{talk.sample && <span className="tag tag-sample">デモ</span>}</div>
          <div className="talk-actions">
            <button className="button button-outline" onClick={() => setOpenId((current) => current === talk.talkId ? "" : talk.talkId)} aria-expanded={openId === talk.talkId}>{openId === talk.talkId ? "トークを閉じる" : "💬 トークを開く"}</button>
            {talk.propertyId && <button className="text-link" onClick={() => go("/properties/" + encodeURIComponent(talk.propertyId))}>物件を見る</button>}
          </div>
          {openId === talk.talkId && (talk.sample
            ? <ChatView role="requester" counterpart="掲載者" propertyTitle={titleOf(talk)} messages={talk.demoMessages || []} status="open" sending={false} error="" onSend={async () => false} note="架空サンプル物件のデモです。続きは物件ページから送れます。"/>
            : <ChatPanel talkId={talk.talkId} role="requester" code={talk.talkCode}/>)}
        </li>)}</ul>}
    <form className="form-card" onSubmit={addExisting}>
      <div className="form-section-head"><h2>別の端末で始めたトークを開く</h2><p>物件ページに表示されたトークIDとトークコードを入力してください。</p></div>
      {error && <div className="error-box" role="alert">{error}</div>}
      <div className="form-grid">
        <Field label="トークID"><input value={form.talkId} onChange={(e) => setForm({ ...form, talkId: e.target.value })} autoComplete="off"/></Field>
        <Field label="トークコード"><input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} autoComplete="off" placeholder="例：ABCD-EFGH-JKLM-NPQR"/></Field>
      </div>
      <div className="wizard-nav"><button className="button button-dark" disabled={busy}>{busy ? "確認しています…" : "トークを開く"}</button></div>
    </form>
  </div>;
}

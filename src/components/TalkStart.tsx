import { useState } from "react";
import { TALK_STARTERS } from "../domain/constants";
import { makeId, now } from "../domain/format";
import type { ChatMessage, ChatSession, Property } from "../domain/types";
import { startTalk } from "../lib/api";
import type { SavedTalk } from "../lib/storage";
import { ChatPanel, ChatView, mergeMessages } from "./ChatPanel";
import { Field } from "./ui";

const DEMO_REPLY = "（デモ）メッセージありがとうございます。これは架空のサンプル物件のため、実際の掲載者はいません。実際の物件では、ここで掲載者とやり取りできます。";

/**
 * 物件詳細の「掲載者とトークする」欄。最初のメッセージを送るとトークが始まり、そのままやり取りできる。
 * 連絡先はお互いに表示しない。架空サンプル物件では、サーバーに送らないデモのトークになる。
 */
export function TalkStart({ property, accepting, savedTalks, setSavedTalks, go, toast }: {
  property: Property; accepting: boolean; savedTalks: SavedTalk[]; setSavedTalks: (update: (all: SavedTalk[]) => SavedTalk[]) => void;
  go: (to: string) => void; toast: (value: string) => void;
}) {
  const saved = savedTalks.find((talk) => talk.propertyId === property.id);
  const [initialSession, setInitialSession] = useState<ChatSession | undefined>();
  const [form, setForm] = useState({ name: "", message: "", consent: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const remember = (talk: SavedTalk) => setSavedTalks((all) => [talk, ...all.filter((entry) => entry.talkId !== talk.talkId)]);
  const forget = () => {
    if (!saved || !window.confirm("このブラウザーからトークの記録を消しますか？ トークIDとコードを控えていない場合、再び開けなくなります。")) return;
    setSavedTalks((all) => all.filter((entry) => entry.talkId !== saved.talkId));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = form.name.trim(); const message = form.message.trim();
    if (!name || !message || !form.consent) { setError("表示名・メッセージを入力し、確認事項にチェックしてください。"); return; }
    setBusy(true); setError("");
    try {
      if (property.isSample) {
        const mine: ChatMessage = { id: makeId(), sender: "requester", text: message, createdAt: now() };
        const reply: ChatMessage = { id: makeId(), sender: "owner", text: DEMO_REPLY, createdAt: new Date(Date.now() + 1000).toISOString() };
        remember({ talkId: "demo-" + property.id, talkCode: "DEMO", propertyId: property.id, propertyTitle: property.title, startedAt: now(), sample: true, demoMessages: [mine, reply] });
      } else {
        const started = await startTalk(property.id, name, message);
        setInitialSession(started);
        remember({ talkId: started.talkId, talkCode: started.talkCode, propertyId: property.id, propertyTitle: property.title, startedAt: now() });
      }
      toast("トークを始めました。");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "送信できませんでした。時間をおいて再度お試しください。");
    } finally { setBusy(false); }
  };

  const demoSend = async (text: string) => {
    if (!saved) return false;
    const mine: ChatMessage = { id: makeId(), sender: "requester", text, createdAt: now() };
    setSavedTalks((all) => all.map((entry) => entry.talkId === saved.talkId ? { ...entry, demoMessages: mergeMessages(entry.demoMessages || [], [mine]) } : entry));
    return true;
  };

  return <>
    <span className="kicker">TALK</span><h2>掲載者とトークする</h2>
    <p className="contact-flow-note">最初のメッセージを送ると、掲載者とのトークが始まります。連絡先はお互いに表示されず、やり取りはすべてこのサイトのトークで行います。</p>
    {saved ? <>
      {saved.sample
        ? <ChatView role="requester" counterpart="掲載者" propertyTitle={property.title} messages={saved.demoMessages || []} status="open" sending={false} error="" onSend={demoSend}
          note="架空サンプル物件のデモです。メッセージはこのブラウザーの中だけに保存され、だれにも送られません。"/>
        : <ChatPanel talkId={saved.talkId} role="requester" code={saved.talkCode} initialSession={initialSession}/>}
      {!saved.sample && <div className="talk-code">
        <span>トークID <code>{saved.talkId}</code><br/>トークコード <code>{saved.talkCode}</code></span>
        <small>トークの記録はこのブラウザーに保存されています。別の端末で開くときは「トーク一覧」からIDとコードを入力してください。</small>
      </div>}
      <div className="talk-actions"><button type="button" className="text-link" onClick={() => go("/talks")}>トーク一覧へ</button><button type="button" className="text-link" onClick={forget}>この記録を消す</button></div>
    </> : !accepting ? <div className="closed-inquiry"><b>現在、この物件はトークを受け付けていません。</b><p>受付状況は掲載者の申告によるものです。</p></div>
      : <form onSubmit={submit}>
        {error && <div className="error-box" role="alert">{error}</div>}
        <Field label="表示名" required hint="ニックネームで構いません。掲載者に表示されます。"><input maxLength={40} value={form.name} autoComplete="nickname" onChange={(e) => setForm({ ...form, name: e.target.value })}/></Field>
        <Field label="最初のメッセージ" required>
          <textarea rows={3} maxLength={1000} value={form.message} placeholder="例：見学できますか？" onChange={(e) => setForm({ ...form, message: e.target.value })}/>
          <div className="price-chips">{TALK_STARTERS.map((starter) => <button type="button" key={starter} onClick={() => setForm({ ...form, message: form.message ? form.message + "\n" + starter : starter })}>{starter}</button>)}</div>
        </Field>
        <label className="consent"><input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })}/><span>18歳以上です。トークの内容は当事者間のやり取りで、運営者は仲介・確認しません。お金の振込や契約は、権利関係と相手を確認してから慎重に進めます。</span></label>
        <button className="button button-dark button-full" disabled={busy}>{busy ? "送信しています…" : "トークを始める　→"}</button>
      </form>}
  </>;
}

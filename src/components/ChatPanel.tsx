import { useEffect, useRef, useState } from "react";
import type { ChatMessage, ChatRole, ChatSession, TalkStatus } from "../domain/types";
import { ApiRequestError, closeTalk, listTalkMessages, openTalkSession, sendTalkMessage } from "../lib/api";

const POLL_INTERVAL_MS = 5000;
const MAX_LENGTH = 1000;

const timeLabel = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
};

/** 届いたメッセージを id で重複なく、時刻順に並べる。 */
export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  if (!incoming.length) return current;
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

type ViewProps = {
  role: ChatRole; counterpart: string; propertyTitle?: string; messages: ChatMessage[]; status: TalkStatus;
  sending: boolean; error: string; onSend: (text: string) => Promise<boolean>; onClose?: () => void; note?: string; children?: React.ReactNode;
};

/** トークの見た目（メッセージ一覧と入力欄）。サーバーのトークとデモのトークで共通。 */
export function ChatView({ role, counterpart, propertyTitle, messages, status, sending, error, onSend, onClose, note, children }: ViewProps) {
  const [text, setText] = useState("");
  const listRef = useRef<HTMLOListElement | null>(null);
  useEffect(() => { const list = listRef.current; if (list) list.scrollTop = list.scrollHeight; }, [messages.length]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    if (await onSend(body)) setText("");
  };
  return <section className="chat-panel" aria-label="トーク">
    <header className="chat-head">
      <b>💬 {counterpart}{counterpart === "掲載者" ? "" : "さん"}とのトーク</b>
      {propertyTitle && <small>{propertyTitle}</small>}
    </header>
    <p className="chat-note">{note ?? "連絡先はお互いに表示されません。運営者は内容を確認・仲介しません。お金の振込や契約は、権利関係と相手の身元を確認してから進めてください。"}</p>
    {error && <div className="error-box" role="alert">{error}</div>}
    {children}
    <ol className="chat-messages" ref={listRef} aria-live="polite">
      {messages.length === 0 && <li className="chat-empty">まだメッセージはありません。</li>}
      {messages.map((message) => <li key={message.id} className={"chat-message " + (message.sender === role ? "is-mine" : "is-theirs")}>
        <p>{message.text}</p>
        <time dateTime={message.createdAt}>{message.sender === role ? "あなた" : counterpart}・{timeLabel(message.createdAt)}</time>
      </li>)}
    </ol>
    {status === "closed"
      ? <p className="chat-closed">このトークは終了しました。これまでのやり取りは読むことができます。</p>
      : <>
        <form className="chat-form" onSubmit={submit}>
          <textarea rows={2} maxLength={MAX_LENGTH} value={text} placeholder="メッセージを入力" aria-label="メッセージ" onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); (e.currentTarget.form as HTMLFormElement | null)?.requestSubmit(); } }}/>
          <button className="button button-dark" disabled={sending || !text.trim()}>{sending ? "送信中…" : "送信"}</button>
        </form>
        <div className="chat-foot">
          <small className="chat-count">{text.length}/{MAX_LENGTH}文字・Ctrl（⌘）+Enterでも送信</small>
          {onClose && <button type="button" className="text-link chat-close" onClick={onClose}>トークを終了する</button>}
        </div>
      </>}
  </section>;
}

/**
 * サーバーのトーク。掲載者は編集コード、検討者はトークコードで入室し、5秒ごとに新着を確認する。
 * 画面が裏に回っている間は確認を止める。initialSession があれば入室を省略する（トークを始めた直後）。
 */
export function ChatPanel({ talkId, role, code, initialSession }: { talkId: string; role: ChatRole; code: string; initialSession?: ChatSession }) {
  const [session, setSession] = useState<ChatSession | null>(initialSession ?? null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<TalkStatus>(initialSession?.status ?? "open");
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(true);
  const [sending, setSending] = useState(false);
  const latest = useRef("");

  const load = async (current: ChatSession) => {
    const first = await listTalkMessages(talkId, current.token);
    latest.current = first.messages.at(-1)?.createdAt ?? "";
    setMessages(first.messages); setStatus(first.status);
  };
  const open = async () => {
    setOpening(true); setError("");
    try {
      const next = initialSession && !session ? initialSession : await openTalkSession(talkId, role, code);
      await load(next);
      setSession(next);
    } catch (reason) {
      setSession(null);
      setError(reason instanceof Error ? reason.message : "トークを開けませんでした。");
    } finally { setOpening(false); }
  };

  useEffect(() => { void open(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [talkId, role, code]);

  useEffect(() => {
    if (!session) return;
    let stopped = false;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const result = await listTalkMessages(talkId, session.token, latest.current);
        if (stopped) return;
        setStatus(result.status);
        if (!result.messages.length) return;
        latest.current = result.messages.at(-1)!.createdAt;
        setMessages((current) => mergeMessages(current, result.messages));
      } catch (reason) {
        if (stopped) return;
        if (reason instanceof ApiRequestError && reason.status === 401) { setSession(null); setError("トークの有効期限が切れました。「再接続」を押してください。"); }
      }
    };
    const timer = window.setInterval(() => void poll(), POLL_INTERVAL_MS);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [session, talkId]);

  const send = async (text: string) => {
    if (!session) return false;
    setSending(true); setError("");
    try {
      const message = await sendTalkMessage(talkId, session.token, text);
      setMessages((current) => mergeMessages(current, [message]));
      if (message.createdAt > latest.current) latest.current = message.createdAt;
      return true;
    } catch (reason) {
      if (reason instanceof ApiRequestError && reason.status === 401) setSession(null);
      if (reason instanceof ApiRequestError && reason.status === 409) setStatus("closed");
      setError(reason instanceof Error ? reason.message : "送信できませんでした。");
      return false;
    } finally { setSending(false); }
  };
  const close = async () => {
    if (!session || !window.confirm("このトークを終了しますか？ 終了すると、どちらからもメッセージを送れなくなります。")) return;
    try { setStatus(await closeTalk(talkId, session.token)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "トークを終了できませんでした。"); }
  };

  if (opening) return <section className="chat-panel"><p className="chat-empty">トークを開いています…</p></section>;
  if (!session) return <section className="chat-panel">{error && <div className="error-box" role="alert">{error}</div>}<button className="button button-outline" onClick={() => void open()}>再接続</button></section>;
  return <ChatView role={role} counterpart={session.counterpartName || (role === "owner" ? "検討者" : "掲載者")} propertyTitle={session.propertyTitle}
    messages={messages} status={status} sending={sending} error={error} onSend={send} onClose={() => void close()}/>;
}

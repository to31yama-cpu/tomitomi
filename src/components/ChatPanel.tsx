import { useEffect, useRef, useState } from "react";
import type { ChatMessage, ChatRole, ChatSession } from "../domain/types";
import { ApiRequestError, listChatMessages, openChatSession, sendChatMessage } from "../lib/api";

const POLL_INTERVAL_MS = 5000;
const MAX_LENGTH = 1000;

const timeLabel = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
};

/** 届いたメッセージを id で重複なく、時刻順に並べる。 */
function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  if (!incoming.length) return current;
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * マッチした相手とのトーク。掲載者は編集コード、申請者は申請コードで入室し、5秒ごとに新着を確認する。
 * 画面が裏に回っている間は確認を止める。
 */
export function ChatPanel({ requestId, role, code }: { requestId: string; role: ChatRole; code: string }) {
  const [session, setSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(true);
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLOListElement | null>(null);
  const latest = useRef("");

  const open = async () => {
    setOpening(true); setError("");
    try {
      const next = await openChatSession(requestId, role, code);
      const first = await listChatMessages(requestId, next.token);
      latest.current = first.at(-1)?.createdAt ?? "";
      setMessages(first); setSession(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "トークを開けませんでした。");
    } finally { setOpening(false); }
  };

  useEffect(() => { void open(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [requestId, role, code]);

  useEffect(() => {
    if (!session) return;
    let stopped = false;
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const incoming = await listChatMessages(requestId, session.token, latest.current);
        if (stopped || !incoming.length) return;
        latest.current = incoming.at(-1)!.createdAt;
        setMessages((current) => mergeMessages(current, incoming));
      } catch (reason) {
        if (stopped) return;
        if (reason instanceof ApiRequestError && reason.status === 401) { setSession(null); setError("トークの有効期限が切れました。「再接続」を押してください。"); }
      }
    };
    const timer = window.setInterval(() => void poll(), POLL_INTERVAL_MS);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [session, requestId]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = text.trim();
    if (!session || !body || sending) return;
    setSending(true); setError("");
    try {
      const message = await sendChatMessage(requestId, session.token, body);
      setMessages((current) => mergeMessages(current, [message]));
      if (message.createdAt > latest.current) latest.current = message.createdAt;
      setText("");
    } catch (reason) {
      if (reason instanceof ApiRequestError && reason.status === 401) setSession(null);
      setError(reason instanceof Error ? reason.message : "送信できませんでした。");
    } finally { setSending(false); }
  };

  const counterpart = session?.counterpartName || (role === "owner" ? "申請者" : "掲載者");
  return <section className="chat-panel" aria-label="トーク">
    <header className="chat-head">
      <b>💬 {counterpart}さんとのトーク</b>
      {session?.propertyTitle && <small>{session.propertyTitle}</small>}
    </header>
    <p className="chat-note">やり取りは当事者どうしで行います。運営者は内容を確認・仲介しません。お金の振込や契約は、権利関係と相手の身元を確認してから進めてください。</p>
    {error && <div className="error-box" role="alert">{error}</div>}
    {opening ? <p className="chat-empty">トークを開いています…</p>
      : !session ? <button className="button button-outline" onClick={() => void open()}>再接続</button>
      : <>
        <ol className="chat-messages" ref={listRef} aria-live="polite">
          {messages.length === 0 && <li className="chat-empty">まだメッセージはありません。あいさつから始めてみましょう。</li>}
          {messages.map((message) => <li key={message.id} className={"chat-message " + (message.sender === role ? "is-mine" : "is-theirs")}>
            <p>{message.text}</p>
            <time dateTime={message.createdAt}>{message.sender === role ? "あなた" : counterpart}・{timeLabel(message.createdAt)}</time>
          </li>)}
        </ol>
        <form className="chat-form" onSubmit={send}>
          <label className="sr-only" htmlFor={`chat-input-${requestId}`}>メッセージ</label>
          <textarea id={`chat-input-${requestId}`} rows={2} maxLength={MAX_LENGTH} value={text} placeholder="メッセージを入力" onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); (e.currentTarget.form as HTMLFormElement | null)?.requestSubmit(); } }}/>
          <button className="button button-dark" disabled={sending || !text.trim()}>{sending ? "送信中…" : "送信"}</button>
        </form>
        <small className="chat-count">{text.length}/{MAX_LENGTH}文字・Ctrl（⌘）+Enterでも送信できます</small>
      </>}
  </section>;
}

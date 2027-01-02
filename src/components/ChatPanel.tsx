import { LuHouse, LuInfo, LuPaperclip, LuTriangleAlert } from "react-icons/lu";
import { Fragment, useEffect, useRef, useState } from "react";
import type { Attachment, ChatMessage, ChatRole, ChatSession, TalkStatus } from "../domain/types";
import { ApiRequestError, attachmentUrl, closeTalk, listTalkMessages, openTalkSession, reportTalkMessage, sendTalkMessage, uploadTalkAttachment } from "../lib/api";
import { Badges } from "./LoginRequired";

const POLL_INTERVAL_MS = 5000;
const MAX_LENGTH = 1000;
const MAX_FILES = 5;
const ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf,.xls,.xlsx,.doc,.docx";

const timeLabel = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
};
const dayLabel = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date(); const yesterday = new Date(Date.now() - 86400000);
  if (date.toDateString() === today.toDateString()) return "今日";
  if (date.toDateString() === yesterday.toDateString()) return "昨日";
  return date.toLocaleDateString("ja-JP", { month: "long", day: "numeric", weekday: "short" });
};
const clockLabel = (iso: string) => { const date = new Date(iso); return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }); };
const sizeLabel = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)}MB` : `${Math.ceil(bytes / 1024)}KB`;

/** 届いたメッセージを id で重複なく、時刻順に並べる。 */
/** 外部の連絡先らしい文字（電話番号・メール・URL・LINE ID）。送信は止めず、注意だけ出す。 */
const OUTSIDE_CONTACT = /0\d{1,4}-?\d{1,4}-?\d{3,4}|[\w.+-]+@[\w-]+\.[\w.]+|https?:\/\/|www\.|(LINE|ライン)\s*(ID|ＩＤ|アイディー)/i;

export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  if (!incoming.length) return current;
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

type ViewProps = {
  role: ChatRole; counterpart: string; counterpartBadges?: string[]; propertyTitle?: string; messages: ChatMessage[]; status: TalkStatus;
  sending: boolean; error: string; onSend: (text: string, files: Attachment[]) => Promise<boolean>; onClose?: () => void; note?: string;
  /** 相手が最後に読んだ時刻（自分のメッセージに「既読」を出す） */
  counterpartReadAt?: string;
  /** 返信できないとき（本人確認前など）の案内 */
  blocked?: React.ReactNode;
  talkId?: string; onUpload?: (file: File) => Promise<Attachment>; onReport?: (message: ChatMessage) => void;
  /** full：トーク画面の右側いっぱいに表示（入力欄を下に固定） */
  variant?: "inline" | "full";
  /** スマホのトーク画面で一覧に戻るボタン */
  onBack?: () => void;
  /** ヘッダーに「物件を見る」を出す */
  onOpenProperty?: () => void;
};

/** トークの見た目（メッセージ一覧と入力欄）。会員のトーク・以前の方式・デモで共通。 */
export function ChatView({ role, counterpart, counterpartBadges, propertyTitle, messages, status, sending, error, onSend, onClose, note, counterpartReadAt, blocked, talkId, onUpload, onReport, variant = "inline", onBack, onOpenProperty }: ViewProps) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const listRef = useRef<HTMLOListElement | null>(null);
  useEffect(() => { const list = listRef.current; if (list) list.scrollTop = list.scrollHeight; }, [messages.length]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = text.trim();
    if ((!body && !files.length) || sending) return;
    if (await onSend(body, files)) { setText(""); setFiles([]); }
  };
  const pick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = (Array.from(event.target.files || []) as File[]).slice(0, MAX_FILES - files.length);
    event.target.value = "";
    if (!onUpload || !chosen.length) return;
    setUploading(true); setUploadError("");
    try { for (const file of chosen) { const uploaded = await onUpload(file); setFiles((all) => [...all, uploaded]); } }
    catch (reason) { setUploadError(reason instanceof Error ? reason.message : "添付できませんでした。"); }
    finally { setUploading(false); }
  };

  const counterpartLabel = counterpart + (counterpart === "掲載者" ? "" : "さん");
  return <section className={"chat-panel" + (variant === "full" ? " chat-panel--full" : "")} aria-label="トーク">
    <header className="chat-head">
      {onBack && <button type="button" className="chat-back" onClick={onBack} aria-label="トーク一覧に戻る">‹</button>}
      <div className="chat-head-main">
        <b>{counterpartLabel}<Badges badges={counterpartBadges}/></b>
        {propertyTitle && <small>{onOpenProperty ? <button type="button" className="text-link" onClick={onOpenProperty}><LuHouse className="icon" aria-hidden="true"/>{propertyTitle}</button> : <><LuHouse className="icon" aria-hidden="true"/>{propertyTitle}</>}</small>}
      </div>
      {status === "closed" && <span className="chat-state">終了</span>}
    </header>
    <details className="chat-note"><summary><LuInfo className="icon" aria-hidden="true"/>トークでの注意</summary><p>{note ?? "連絡先はお互いに表示されません。運営者は内容を確認・仲介しません（通報があった場合を除く）。お金の振込や契約は、権利関係と相手を確認してから慎重に進めてください。"}</p></details>
    {error && <div className="error-box" role="alert">{error}</div>}
    <ol className="chat-messages" ref={listRef} aria-live="polite">
      {messages.length === 0 && <li className="chat-empty">まだメッセージはありません。最初のメッセージを送ってみましょう。</li>}
      {messages.map((message, index) => <Fragment key={message.id}>
        {(index === 0 || dayLabel(messages[index - 1].createdAt) !== dayLabel(message.createdAt)) && <li className="chat-day" aria-hidden="true"><span>{dayLabel(message.createdAt)}</span></li>}
        <li className={"chat-message " + (message.sender === role ? "is-mine" : "is-theirs")}>
        {message.text && <p>{message.text}</p>}
        {message.attachments?.length ? <div className="chat-files">{message.attachments.map((file) => talkId && file.type.startsWith("image/")
          ? <a key={file.id} href={attachmentUrl(talkId, file.id)} className="chat-file-image"><img src={attachmentUrl(talkId, file.id, true)} alt={file.name}/></a>
          : <a key={file.id} href={talkId ? attachmentUrl(talkId, file.id) : undefined} className="chat-file"><LuPaperclip className="icon" aria-hidden="true"/>{file.name}<small>{sizeLabel(file.size)}</small></a>)}</div> : null}
        {message.attachmentsRemoved ? <p className="chat-files-removed"><LuPaperclip className="icon" aria-hidden="true"/>添付ファイル{message.attachmentsRemoved}件は保存期間（トーク終了から1年）を過ぎたため削除されました</p> : null}
        <time dateTime={message.createdAt} title={timeLabel(message.createdAt)}>{message.sender === role && counterpartReadAt && counterpartReadAt >= message.createdAt && <b className="chat-read">既読</b>}{clockLabel(message.createdAt)}
          {message.sender !== role && onReport && <button type="button" className="chat-report" onClick={() => onReport(message)} aria-label="このメッセージを通報">通報</button>}</time>
      </li></Fragment>)}
    </ol>
    {status === "closed"
      ? <p className="chat-closed">このトークは終了しました。これまでのやり取りは読むことができます。</p>
      : blocked ? <div className="chat-closed">{blocked}</div>
      : <>
        {files.length > 0 && <div className="chat-pending-files">{files.map((file) => <span key={file.id}><LuPaperclip className="icon" aria-hidden="true"/>{file.name}<button type="button" aria-label={`${file.name} を外す`} onClick={() => setFiles((all) => all.filter((item) => item.id !== file.id))}>×</button></span>)}</div>}
        {uploadError && <div className="error-box" role="alert">{uploadError}</div>}
        {OUTSIDE_CONTACT.test(text) && <p className="chat-contact-warning" role="note"><LuTriangleAlert className="icon" aria-hidden="true"/> 電話番号・メールアドレス・URL・LINE ID のような文字が入っています。サイトの外でのやり取りは運営者が確認できず、トラブルや詐欺の原因になりやすいため、相手を十分確かめてからにしてください。前払いや「先に手付金を」という求めには応じないでください。</p>}
        <form className="chat-form" onSubmit={submit}>
          {onUpload && <label className="chat-attach" title="ファイルを添付（写真・PDF・Excel・Word、1件10MBまで）"><input type="file" multiple accept={ACCEPT} onChange={pick} disabled={uploading || files.length >= MAX_FILES}/>{uploading ? "…" : <LuPaperclip className="icon" aria-hidden="true"/>}</label>}
          <textarea rows={2} maxLength={MAX_LENGTH} value={text} placeholder="メッセージを入力" aria-label="メッセージ" onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); (e.currentTarget.form as HTMLFormElement | null)?.requestSubmit(); } }}/>
          <button className="button button-dark" disabled={sending || uploading || (!text.trim() && !files.length)}>{sending ? "送信中…" : "送信"}</button>
        </form>
        <div className="chat-foot">
          <small className="chat-count">{text.length}/{MAX_LENGTH}文字・Ctrl（⌘）+Enterでも送信</small>
          {onClose && <button type="button" className="text-link chat-close" onClick={onClose}>トークを終了する</button>}
        </div>
      </>}
  </section>;
}

/**
 * サーバーのトーク。code がなければログイン中の会員として、code があれば以前の方式（トークコード・編集コード）で開く。
 * 5秒ごとに新着を確認し、画面が裏に回っている間は止める。
 */
export function ChatPanel({ talkId, role: legacyRole, code, initialSession, onIdentityRequired, onRead, variant, onBack, onOpenProperty }: {
  talkId: string; role?: ChatRole; code?: string; initialSession?: ChatSession; onIdentityRequired?: () => void; onRead?: () => void;
  variant?: "inline" | "full"; onBack?: () => void; onOpenProperty?: () => void;
}) {
  const legacy = Boolean(code);
  const [token, setToken] = useState<string | undefined>(initialSession?.token);
  const [ready, setReady] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [meta, setMeta] = useState({ role: (legacyRole || "requester") as ChatRole, status: "open" as TalkStatus, counterpartReadAt: "", propertyTitle: "", counterpartName: "", counterpartBadges: [] as string[], canSend: true });
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const latest = useRef("");

  const apply = (result: Awaited<ReturnType<typeof listTalkMessages>>, replace: boolean) => {
    setMeta({ role: result.role, status: result.status, counterpartReadAt: result.counterpartReadAt, propertyTitle: result.propertyTitle, counterpartName: result.counterpartName, counterpartBadges: result.counterpartBadges || [], canSend: result.canSend });
    if (result.messages.length) latest.current = result.messages.at(-1)!.createdAt;
    setMessages((current) => replace ? result.messages : mergeMessages(current, result.messages));
  };
  const open = async () => {
    setError(""); setReady(false);
    try {
      let nextToken = token;
      if (legacy && !nextToken) nextToken = (await openTalkSession(talkId, legacyRole || "requester", code!)).token;
      setToken(nextToken);
      apply(await listTalkMessages(talkId, nextToken), true);
      setReady(true); onRead?.();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "トークを開けませんでした。"); }
  };
  useEffect(() => { void open(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [talkId, code]);

  useEffect(() => {
    if (!ready) return;
    let stopped = false;
    const timer = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try { const result = await listTalkMessages(talkId, token, latest.current); if (!stopped) { apply(result, false); if (result.messages.length) onRead?.(); } }
      catch (reason) { if (!stopped && reason instanceof ApiRequestError && reason.status === 401) { setReady(false); setError("トークを開けなくなりました。ログインし直すか「再接続」を押してください。"); } }
    }, POLL_INTERVAL_MS);
    return () => { stopped = true; window.clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, token, talkId]);

  const send = async (text: string, files: Attachment[]) => {
    setSending(true); setError("");
    try {
      const message = await sendTalkMessage(talkId, token, text, files.map((file) => file.id));
      setMessages((current) => mergeMessages(current, [message]));
      if (message.createdAt > latest.current) latest.current = message.createdAt;
      return true;
    } catch (reason) {
      if (reason instanceof ApiRequestError && reason.code === "identity_required") onIdentityRequired?.();
      if (reason instanceof ApiRequestError && reason.status === 409) setMeta((current) => ({ ...current, status: "closed" }));
      setError(reason instanceof Error ? reason.message : "送信できませんでした。");
      return false;
    } finally { setSending(false); }
  };
  const close = async () => {
    if (!window.confirm("このトークを終了しますか？ 終了すると、どちらからもメッセージを送れなくなります。")) return;
    try { const status = await closeTalk(talkId, token); setMeta((current) => ({ ...current, status })); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "トークを終了できませんでした。"); }
  };
  const report = async (message: ChatMessage) => {
    const reason = window.prompt("通報の理由を入力してください（例：不適切な表現、詐欺の疑い）", "不適切な内容");
    if (reason === null) return;
    try { await reportTalkMessage(talkId, message.id, reason); window.alert("通報しました。運営者が確認します。"); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "通報できませんでした。"); }
  };

  if (!ready) return <section className={"chat-panel" + (variant === "full" ? " chat-panel--full" : "")}>{error ? <><div className="error-box" role="alert">{error}</div><button className="button button-outline" onClick={() => void open()}>再接続</button></> : <p className="chat-empty">トークを開いています…</p>}</section>;
  return <ChatView role={meta.role} counterpart={meta.counterpartName || (meta.role === "owner" ? "購入希望者" : "掲載者")} counterpartBadges={meta.counterpartBadges} propertyTitle={meta.propertyTitle}
    messages={messages} status={meta.status} sending={sending} error={error} onSend={send} onClose={() => void close()} counterpartReadAt={meta.counterpartReadAt}
    talkId={talkId} onUpload={legacy ? undefined : (file) => uploadTalkAttachment(talkId, file)} onReport={(message) => void report(message)}
    variant={variant} onBack={onBack} onOpenProperty={onOpenProperty}
    blocked={meta.canSend ? undefined : <>返信するには本人確認が必要です。<button type="button" className="text-link" onClick={onIdentityRequired}>本人確認へ進む</button></>}/>;
}

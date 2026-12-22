import { useEffect, useState } from "react";
import { isRent } from "../domain/rent";
import { needsLease } from "../domain/lease";
import type { Auth } from "../app/useAuth";
import { TALK_STARTERS } from "../domain/constants";
import { makeId, now } from "../domain/format";
import type { ChatMessage, MemberTalk, Property } from "../domain/types";
import { ApiRequestError, listMyTalks, startMemberTalk } from "../lib/api";
import { persist, read, type SavedTalk } from "../lib/storage";
import { ChatPanel, ChatView, mergeMessages } from "./ChatPanel";
import { LoginRequired } from "./LoginRequired";
import { Field } from "./ui";

const DEMO_REPLY = "（デモ）メッセージありがとうございます。これは架空のサンプル物件のため、実際の掲載者はいません。実際の物件では、ここで掲載者とやり取りできます。";
const draftKey = (propertyId: string) => `ib-talk-draft-${propertyId}`;

/**
 * 物件詳細の「掲載者に問い合わせる（トーク）」欄（仕様書 v0.2 の 12-2）。
 *   ログイン → 最初のメッセージを作成 → 本人確認が未完了なら本人確認へ（メッセージは下書きとして残る）→ 送信
 * 連絡先はお互いに表示しない。架空サンプル物件では、ログイン不要のデモになる。
 */
export function TalkStart({ property, accepting, auth, savedTalks, setSavedTalks, go, toast }: {
  property: Property; accepting: boolean; auth: Auth; savedTalks: SavedTalk[]; setSavedTalks: (update: (all: SavedTalk[]) => SavedTalk[]) => void;
  go: (to: string) => void; toast: (value: string) => void;
}) {
  const legacy = savedTalks.find((talk) => talk.propertyId === property.id);
  const [talk, setTalk] = useState<MemberTalk | null | undefined>(undefined);
  const [message, setMessage] = useState(() => read<string>(draftKey(property.id), ""));
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needIdentity, setNeedIdentity] = useState(false);
  const userId = auth.user?.id || "";

  useEffect(() => persist(draftKey(property.id), message), [message, property.id]);
  useEffect(() => {
    if (!userId || property.isSample) { setTalk(null); return; }
    listMyTalks().then((result) => setTalk(result.talks.find((entry) => entry.propertyId === property.id && entry.role === "requester") ?? null)).catch(() => setTalk(null));
  }, [userId, property.id]);

  const header = <>
    <h2>掲載者に問い合わせる</h2>
    <p className="contact-flow-note">メッセージを送ると、掲載者とのトークが始まります。連絡先はお互いに表示されず、問い合わせから交渉までこのサイトのトークで行えます。詳細な住所などは、必要に応じて掲載者がトークでお知らせします。</p>
  </>;

  // ---- 架空サンプル物件：デモ ----
  if (property.isSample) {
    const demo = legacy?.sample ? legacy : undefined;
    const startDemo = (event: React.FormEvent) => {
      event.preventDefault();
      if (!message.trim()) return;
      const mine: ChatMessage = { id: makeId(), sender: "requester", text: message.trim(), createdAt: now() };
      const reply: ChatMessage = { id: makeId(), sender: "owner", text: DEMO_REPLY, createdAt: new Date(Date.now() + 1000).toISOString() };
      setSavedTalks((all) => [{ talkId: "demo-" + property.id, talkCode: "DEMO", propertyId: property.id, propertyTitle: property.title, startedAt: now(), sample: true, demoMessages: [mine, reply] }, ...all]);
      setMessage("");
    };
    const demoSend = async (text: string) => {
      if (!demo) return false;
      setSavedTalks((all) => all.map((entry) => entry.talkId === demo.talkId ? { ...entry, demoMessages: mergeMessages(entry.demoMessages || [], [{ id: makeId(), sender: "requester", text, createdAt: now() }]) } : entry));
      return true;
    };
    return <>{header}
      {demo ? <ChatView role="requester" counterpart="掲載者" propertyTitle={property.title} messages={demo.demoMessages || []} status="open" sending={false} error="" onSend={demoSend} note="架空サンプル物件のデモです（ログイン不要）。メッセージはこのブラウザーの中だけに保存され、だれにも送られません。"/>
        : <form onSubmit={startDemo}><p className="tiny muted">架空サンプル物件のため、ログインなしでトークの流れを試せます（実際の物件では会員登録と本人確認が必要です）。</p>
          <InquiryTemplates rent={isRent(property.category)} lease={needsLease(property.category)} onPick={(text) => setMessage((current) => current.trim() ? current.trimEnd() + "\n" + text : text)}/>
          <Field label="最初のメッセージ"><textarea rows={3} maxLength={1000} value={message} placeholder="例：見学できますか？" onChange={(e) => setMessage(e.target.value)}/></Field>
          <button className="button button-dark button-full" disabled={!message.trim()}>デモのトークを始める</button></form>}
    </>;
  }

  // ---- 以前の方式で始めたトーク（トークコード） ----
  if (legacy && !legacy.sample) return <>{header}<ChatPanel talkId={legacy.talkId} role="requester" code={legacy.talkCode}/><div className="talk-actions"><button type="button" className="text-link" onClick={() => go("/talks")}>トーク一覧へ</button></div></>;

  if (!auth.ready) return <>{header}<p className="muted">読み込んでいます…</p></>;
  if (!auth.user) return <>{header}<LoginRequired auth={auth} go={go} next={`/properties/${encodeURIComponent(property.id)}`} purpose="掲載者への問い合わせ（トーク）"/></>;
  if (talk === undefined) return <>{header}<p className="muted">読み込んでいます…</p></>;
  if (talk) return <>{header}<ChatPanel talkId={talk.id} onIdentityRequired={() => go("/mypage?tab=account#identity")} onRead={() => void auth.refreshUnread()}/><div className="talk-actions"><button type="button" className="text-link" onClick={() => go("/talks")}>トーク一覧へ</button></div></>;
  if (!accepting) return <>{header}<div className="closed-inquiry"><b>現在、この物件はトークを受け付けていません。</b><p>受付状況は掲載者の申告によるものです。</p></div></>;
  if (!auth.user.emailVerified) return <>{header}<LoginRequired auth={auth} go={go} next={`/properties/${encodeURIComponent(property.id)}`} need="email" purpose="問い合わせ"/></>;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!message.trim() || !consent) { setError("メッセージを入力し、確認事項にチェックしてください。"); return; }
    if (auth.user?.identityStatus !== "verified") { setNeedIdentity(true); return; }
    setBusy(true); setError("");
    try {
      const started = await startMemberTalk(property.id, message.trim());
      setMessage(""); setTalk(started); toast("メッセージを送りました。");
    } catch (reason) {
      if (reason instanceof ApiRequestError && reason.code === "identity_required") setNeedIdentity(true);
      setError(reason instanceof Error ? reason.message : "送信できませんでした。時間をおいて再度お試しください。");
    } finally { setBusy(false); }
  };

  return <>{header}
    <form onSubmit={submit}>
      {error && <div className="error-box" role="alert">{error}</div>}
      <InquiryTemplates rent={isRent(property.category)} lease={needsLease(property.category)} onPick={(text) => setMessage((current) => current.trim() ? current.trimEnd() + "\n" + text : text)}/>
      <Field label="最初のメッセージ" required hint="表示名で送信されます。連絡先は相手に表示されません。">
        <textarea rows={3} maxLength={1000} value={message} placeholder="例：見学できますか？" onChange={(e) => setMessage(e.target.value)}/>
        <div className="price-chips">{TALK_STARTERS.map((starter) => <button type="button" key={starter} onClick={() => setMessage((current) => current ? current + "\n" + starter : starter)}>{starter}</button>)}</div>
      </Field>
      <label className="consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)}/><span>18歳以上です。トークの内容は当事者間のやり取りで、運営者は仲介しません。お金の振込や契約は、権利関係と相手を確認してから慎重に進めます。</span></label>
      {needIdentity && <LoginRequired auth={auth} go={go} next={`/properties/${encodeURIComponent(property.id)}`} need="identity" purpose="最初のメッセージの送信"/>}
      {needIdentity && <p className="tiny muted">書いたメッセージは下書きとしてこのブラウザーに残ります。本人確認が終わったら、このページから送信できます。</p>}
      <button className="button button-dark button-full" disabled={busy}>{busy ? "送信しています…" : "メッセージを送る"}</button>
    </form>
  </>;
}

/** 仕様書 v0.4「問い合わせテンプレート」：押すと本文に文章が入る（自由に書き直せる）。 */
const TEMPLATES: { label: string; text: string; sale?: boolean; lease?: boolean }[] = [
  { label: "内見を希望する", text: "内見を希望します。ご都合のよい日時をいくつか教えていただけますか。" },
  { label: "価格について相談したい", text: "価格について相談させていただくことはできますか。", sale: true },
  { label: "追加の写真を見たい", text: "ほかの部屋や外まわりの写真があれば、追加で見せていただけますか。" },
  { label: "建物状態を確認したい", text: "建物の状態（雨漏り・床の傾き・水回りなど）について、分かる範囲で教えてください。" },
  { label: "再建築可否を確認したい", text: "再建築ができる土地かどうか（接道の状況など）、分かる範囲で教えてください。", sale: true },
  { label: "残置物の処分条件を確認したい", text: "残っている家具などの処分は、どなたがどのように行う予定でしょうか。", sale: true },
  { label: "引き渡し時期を確認したい", text: "引き渡し（入居）できる時期の目安を教えてください。", sale: true },
  { label: "入居時期を確認したい", text: "入居できる時期の目安を教えてください。", lease: true },
  { label: "契約期間・再契約を確認したい", text: "契約の種類（定期借家・普通借家）と期間、期間が終わったあとの再契約の相談ができるかを教えてください。", lease: true },
  { label: "DIYの範囲を確認したい", text: "自分で直したり変えたりしてもよい範囲と、退去するときに元に戻す必要があるかを教えてください。", lease: true },
  { label: "修繕の分担を確認したい", text: "入居後に屋根や水回りがこわれたとき、修繕の手配と費用はどちらの負担になりますか。", lease: true },
];
function InquiryTemplates({ rent, lease, onPick }: { rent: boolean; lease: boolean; onPick: (text: string) => void }) {
  return <div className="inquiry-templates" role="group" aria-label="問い合わせテンプレート">
    <small>聞きたいことを選ぶと文章が入ります（書き直せます）</small>
    <div className="choice-chips">{TEMPLATES.filter((t) => (!rent || !t.sale) && (lease || !t.lease)).map((t) => <button type="button" key={t.label} className="choice-chip" onClick={() => onPick(t.text)}>{t.label}</button>)}</div>
  </div>;
}

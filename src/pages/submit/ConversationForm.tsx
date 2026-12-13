import { useEffect, useRef, useState } from "react";
import { ImageUploadField } from "../../components/ImageUploadField";
import { PREFECTURES } from "../../domain/constants";
import { EMPTY_DRAFT, isEmail, type ListingDraft } from "../../domain/listingDraft";
import { municipalitiesFor } from "../../domain/municipalities";
import { formatYen, parsePriceText } from "../../domain/price";
import { ErrorBox, PRICE_EXAMPLES, PROPERTY_TYPES, type DraftProps } from "./shared";

type Question = {
  key: keyof ListingDraft;
  ask: (draft: ListingDraft) => string;
  kind: "choice" | "text" | "textarea" | "photos";
  choices?: (draft: ListingDraft) => string[];
  optional?: boolean;
  placeholder?: string;
  /** 入力を確認し、問題があればメッセージを返す。 */
  check?: (value: string, draft: ListingDraft) => string;
  /** 回答として吹き出しに表示する文字。 */
  show?: (draft: ListingDraft) => string;
  /** この質問をする条件（省略時は常に聞く）。 */
  when?: (draft: ListingDraft) => boolean;
};

const QUESTIONS: Question[] = [
  { key: "propertyType", kind: "choice", ask: () => "こんにちは！掲載したいのは、どんな物件ですか？", choices: () => PROPERTY_TYPES },
  { key: "prefecture", kind: "choice", ask: () => "物件がある都道府県を教えてください。", choices: (d) => [d.prefecture, ...PREFECTURES.filter((p) => p !== d.prefecture)].slice(0, 8), placeholder: "その他の都道府県を入力（例：栃木県）", check: (v) => PREFECTURES.includes(v.trim()) ? "" : "都道府県名を「栃木県」のように入力してください。" },
  { key: "municipality", kind: "text", ask: (d) => `${d.prefecture}のどの市区町村ですか？`, placeholder: "例：笠間市", check: (v) => v.trim() ? "" : "市区町村を入力してください。" },
  { key: "priceText", kind: "text", ask: () => "いくらで売りたいですか？ 0円で譲りたい場合は「0円」と答えてください。", choices: () => PRICE_EXAMPLES, placeholder: "例：100万円", check: (v) => parsePriceText(v) === null ? "「100万円」「0円」のように金額で教えてください。" : "", show: (d) => { const p = parsePriceText(d.priceText); return p === null ? d.priceText : formatYen(p); } },
  { key: "ownerContributionText", kind: "text", optional: true, when: (d) => parsePriceText(d.priceText) === 0, ask: () => "0円で譲る代わりに、引取り費用や撤去費用など所有者側が負担する予定の費用はありますか？（なければ「スキップ」）", placeholder: "例：50万円", check: (v) => v.trim() && parsePriceText(v) === null ? "「50万円」のように金額で教えてください。" : "" },
  { key: "images", kind: "photos", optional: true, ask: () => "写真はありますか？ 外観や室内の写真があると見つけてもらいやすくなります。なくても大丈夫です。", show: (d) => d.images.length ? `写真${d.images.length}枚` : "" },
  { key: "landArea", kind: "text", optional: true, ask: () => "土地の広さ（㎡）は分かりますか？", placeholder: "例：320", check: (v) => v.trim() && !/^\d+(\.\d+)?$/.test(v.normalize("NFKC").trim()) ? "数字で入力してください（例：320）。" : "" },
  { key: "buildingArea", kind: "text", optional: true, ask: () => "建物の広さ（㎡）は分かりますか？", placeholder: "例：86", check: (v) => v.trim() && !/^\d+(\.\d+)?$/.test(v.normalize("NFKC").trim()) ? "数字で入力してください（例：86）。" : "" },
  { key: "builtYear", kind: "text", optional: true, ask: () => "建てられたのはいつ頃ですか？", placeholder: "例：1980年頃、昭和55年" },
  { key: "floorPlan", kind: "text", optional: true, ask: () => "間取りを教えてください。", choices: () => ["3DK", "4DK", "4LDK", "5DK"], placeholder: "例：4DK" },
  { key: "condition", kind: "textarea", optional: true, ask: () => "建物の状態で、気になるところはありますか？（雨漏り、残置物など）", placeholder: "例：水回りは要修理。家具が少し残っています。" },
  { key: "contactName", kind: "text", ask: (d) => d.posterType === "company" ? "最後に、会社名とご担当者名を教えてください。" : "最後に、お名前を教えてください。", placeholder: "例：山田 太郎", check: (v) => v.trim() ? "" : "お名前を入力してください。" },
  { key: "contactPhone", kind: "text", optional: true, ask: (d) => `${d.contactName}さん、電話番号を教えてください。（メールだけの場合は「スキップ」）`, placeholder: "例：090-1234-5678" },
  { key: "contactEmail", kind: "text", optional: true, ask: (d) => d.contactPhone.trim() ? "メールアドレスもあれば教えてください。（なければ「スキップ」）" : "連絡用のメールアドレスを教えてください。", placeholder: "例：taro@example.com", check: (v, d) => v.trim() && !isEmail(v.trim()) ? "メールアドレスの形式を確認してください。" : !v.trim() && !d.contactPhone.trim() ? "電話番号かメールアドレスのどちらかが必要です。" : "" },
];

const answerText = (q: Question, draft: ListingDraft) => q.show ? q.show(draft) : String(draft[q.key] ?? "");
const rawValue = (q: Question, draft: ListingDraft) => q.key === "images" ? "" : String(draft[q.key] ?? "");

/** 別の入力方式ですでに入っている（初期値ではない）回答は、答え済みとして扱う。 */
function initiallyAnswered(draft: ListingDraft): Set<string> {
  const done = new Set<string>();
  for (const q of QUESTIONS) {
    if (q.key === "images") { if (draft.images.length) done.add(q.key); continue; }
    const value = rawValue(q, draft);
    if (value.trim() && value !== String(EMPTY_DRAFT[q.key] ?? "") && !q.check?.(value, draft)) done.add(q.key);
  }
  return done;
}

/** B：会話形式。質問に1つずつ答えると、同じ下書きに入力される。入力済みの項目は飛ばして続きから聞く。 */
export function ConversationForm({ draft, update, onUploadImage, onNext }: DraftProps & { onUploadImage: (file: File) => Promise<string>; onNext: () => void }) {
  const [answeredKeys, setAnsweredKeys] = useState<Set<string>>(() => initiallyAnswered(draft));
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const listRef = useRef<HTMLOListElement | null>(null);
  const asked = QUESTIONS.filter((q) => !q.when || q.when(draft));
  const current = editing ? asked.find((q) => q.key === editing) ?? null : asked.find((q) => !answeredKeys.has(q.key)) ?? null;
  const answered = asked.filter((q) => answeredKeys.has(q.key) && q.key !== current?.key);
  const markAnswered = (key: string) => setAnsweredKeys((all) => new Set(all).add(key));

  useEffect(() => { setValue(current && current.kind !== "photos" ? String(draft[current.key] ?? "") : ""); setError(""); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [current?.key]);
  useEffect(() => { const list = listRef.current; if (list) list.scrollTop = list.scrollHeight; }, [current?.key, answered.length]);

  const answer = (raw: string) => {
    if (!current) return;
    const text = current.kind === "photos" ? "" : raw.trim();
    if (!text && !current.optional && current.kind !== "photos") { setError("回答を入力してください。"); return; }
    const message = current.check?.(text, draft) ?? "";
    if (message) { setError(message); return; }
    if (current.kind !== "photos") {
      const patch = { [current.key]: text } as Partial<ListingDraft>;
      if (current.key === "priceText" || current.key === "ownerContributionText") patch.category = "";
      if (current.key === "priceText" && parsePriceText(text) !== 0) patch.ownerContributionText = "";
      update(patch);
    }
    markAnswered(current.key);
    setEditing(null); setValue(""); setError("");
  };
  const skip = () => answer("");

  return <div className="form-card convo-form">
    <ol className="chat-messages convo-messages" ref={listRef} aria-live="polite">
      {answered.map((q) => <li key={q.key} className="convo-pair">
        <div className="chat-message is-theirs"><p>{q.ask(draft)}</p></div>
        <div className="chat-message is-mine"><p>{answerText(q, draft) || "スキップ"}</p><button type="button" className="text-link convo-edit" onClick={() => setEditing(q.key)}>修正</button></div>
      </li>)}
      {current && <li className="chat-message is-theirs"><p>{current.ask(draft)}</p></li>}
      {!current && <li className="chat-message is-theirs"><p>ありがとうございます！これで仮掲載に必要な情報がそろいました。内容を確認して送信しましょう。</p></li>}
    </ol>
    <ErrorBox message={error}/>
    {current ? <div className="convo-answer">
      {current.kind === "choice" && <div className="choice-chips">{current.choices!(draft).map((choice) => <button type="button" key={choice} onClick={() => answer(choice)}>{choice}</button>)}</div>}
      {current.kind === "text" && current.choices && current.choices(draft).length > 0 && <div className="choice-chips">{current.choices(draft).map((choice) => <button type="button" key={choice} onClick={() => answer(choice)}>{choice}</button>)}</div>}
      {current.kind === "photos"
        ? <><ImageUploadField images={draft.images} onChange={(images) => update({ images })} onUpload={onUploadImage}/>
          <div className="convo-actions"><button type="button" className="button button-dark" onClick={skip}>{draft.images.length ? "この写真で次へ" : "写真なしで次へ"}</button></div></>
        : current.kind !== "choice" || current.placeholder
          ? <form className="chat-form" onSubmit={(e) => { e.preventDefault(); answer(value); }}>
            {current.kind === "textarea"
              ? <textarea rows={2} value={value} placeholder={current.placeholder} onChange={(e) => setValue(e.target.value)} aria-label="回答"/>
              : <input value={value} placeholder={current.placeholder} onChange={(e) => setValue(e.target.value)} aria-label="回答" list={current.key === "municipality" ? "convo-municipalities" : undefined}/>}
            {current.key === "municipality" && <datalist id="convo-municipalities">{municipalitiesFor(draft.prefecture).map((name) => <option key={name} value={name}/>)}</datalist>}
            <button className="button button-dark">答える</button>
          </form> : null}
      {current.optional && current.kind !== "photos" && <button type="button" className="text-link convo-skip" onClick={skip}>スキップ</button>}
    </div> : <div className="wizard-nav"><button className="button button-dark" onClick={onNext}>内容確認へ　→</button></div>}
  </div>;
}

import { LuBuilding2, LuClock, LuFileSpreadsheet, LuFileText, LuLink, LuMessageCircle, LuPenLine, LuUserRound } from "react-icons/lu";
import type { IconType } from "react-icons";
import { RENT_ONLY_MODE } from "../../domain/scope";
import type { EntryMethod, PosterType } from "../../domain/listingDraft";

type Choice = { value: string; icon: IconType; title: string; text: string; badge?: string; disabled?: boolean };

function ChoiceGrid({ choices, selected, onPick, label }: { choices: Choice[]; selected?: string; onPick: (value: string) => void; label: string }) {
  return <div className="submit-choices" role="list" aria-label={label}>
    {choices.map((choice) => <button key={choice.value} type="button" role="listitem" disabled={choice.disabled}
      className={"submit-choice" + (selected === choice.value ? " is-selected" : "") + (choice.disabled ? " is-disabled" : "")}
      onClick={() => onPick(choice.value)}>
      <span className="submit-choice-icon" aria-hidden="true"><choice.icon className="icon"/></span>
      <b>{choice.title}{choice.badge && <em>{choice.badge}</em>}</b>
      <span>{choice.text}</span>
    </button>)}
  </div>;
}

export function PosterChooser({ selected, onPick }: { selected: PosterType | ""; onPick: (value: PosterType) => void }) {
  return <section className="form-card">
    <div className="form-section-head"><h2>どなたが掲載しますか？</h2><p>あとから変更できます。</p></div>
    <ChoiceGrid label="掲載者の種類" selected={selected} onPick={(value) => onPick(value as PosterType)} choices={[
      { value: "general", icon: LuUserRound, title: "一般の方", text: RENT_ONLY_MODE ? "空き家の所有者・相続人の方、所有者から頼まれて掲載する方" : "家・土地の所有者・相続人の方、所有者から頼まれて掲載する方" },
      { value: "company", icon: LuBuilding2, title: "不動産会社", text: "宅建業者・不動産管理会社など。物件情報をまとめて掲載したい方" },
    ]}/>
  </section>;
}

export const METHOD_LABELS: Record<EntryMethod, string> = { form: "通常入力", chat: "会話形式", quick: "簡単掲載", url: "URL・資料から取り込み", csv: "CSVで一括登録" };

export function MethodChooser({ posterType, selected, onPick, onBack }: { posterType: PosterType; selected: EntryMethod | ""; onPick: (value: EntryMethod) => void; onBack: () => void }) {
  const general: Choice[] = [
    { value: "quick", icon: LuClock, title: "簡単掲載", badge: "約3分", text: RENT_ONLY_MODE ? "物件種別・場所・契約の種類・家賃だけで仮掲載。残りはあとから追加できます。" : "所在地・種別・価格の3項目だけで仮掲載。残りはあとから追加できます。" },
    { value: "chat", icon: LuMessageCircle, title: "会話形式", text: "質問に1つずつ答えるだけ。不動産の知識がなくても大丈夫です。" },
    { value: "form", icon: LuPenLine, title: "通常入力", text: "一般的な不動産サイトと同じフォーム。詳しく入力したい方に。" },
    { value: "url", icon: LuLink, title: "URL・資料から取り込み", text: "ほかのサイトや資料に載せた物件情報を読み取って、下書きを作ります。" },
  ];
  const company: Choice[] = [
    { value: "form", icon: LuPenLine, title: "通常入力", text: "物件ごとに項目を入力して掲載します。" },
    { value: "url", icon: LuLink, title: "URL・資料から取り込み", badge: "おすすめ", text: "自社サイトの物件ページのURL、またはポータルや販売図面・募集図面の文章から、条件と写真を読み取って下書きを作ります。" },
    { value: "pdf", icon: LuFileText, title: "図面（PDF）から取り込み", badge: "準備中", disabled: true, text: "図面から物件情報を読み取ります。" },
    { value: "csv", icon: LuFileSpreadsheet, title: "CSVで一括登録", text: "業務システムや表計算ソフトから書き出したCSVで、複数の物件をまとめて登録します。列の名前は自動で対応づけます。" },
  ];
  return <section className="form-card">
    <div className="form-section-head"><h2>入力方法を選んでください</h2><p>どの方法でも、途中で切り替えると入力済みの内容が引き継がれます。写真なしでも掲載できます。</p></div>
    <ChoiceGrid label="入力方法" selected={selected} onPick={(value) => onPick(value as EntryMethod)} choices={posterType === "company" ? company : general}/>
    {posterType === "company" && <p className="tiny muted">取り込めるのは、自社で作成した、または権利者の許諾を得た物件情報・写真だけです。SUUMO・アットホームなどのポータルのページは自動では取り込めないため、文章の貼り付けと、お手元の写真のアップロードで取り込みます。</p>}
    <div className="wizard-nav"><button className="button button-outline" onClick={onBack}>掲載者の選択に戻る</button></div>
  </section>;
}

/** 入力中に方式を切り替えるタブ。 */
export function MethodTabs({ posterType, current, onPick }: { posterType: PosterType; current: EntryMethod; onPick: (value: EntryMethod) => void }) {
  const methods: EntryMethod[] = posterType === "company" ? ["url", "csv", "form"] : ["quick", "chat", "form", "url"];
  if (methods.length < 2) return null;
  return <div className="method-tabs" role="tablist" aria-label="入力方法の切り替え">
    {methods.map((method) => <button key={method} type="button" role="tab" aria-selected={current === method} className={current === method ? "is-current" : ""} onClick={() => onPick(method)}>{METHOD_LABELS[method]}</button>)}
    <small>切り替えても入力内容は引き継がれます</small>
  </div>;
}

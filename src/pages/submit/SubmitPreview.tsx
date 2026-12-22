import { Fragment } from "react";
import { LuCamera, LuCircleCheck, LuClock, LuFileText, LuListChecks, LuLogIn, LuUserPlus } from "react-icons/lu";
import requirements from "../../domain/listingRequirements.json";
import { Breadcrumbs } from "../../components/ui";
import { LEASE_NOTE, LEASE_TEXT, LEASE_TYPES } from "../../domain/lease";
import { RENT_ONLY_MODE } from "../../domain/scope";

/** 写真ガイド（掲載前の案内用）。撮っておくと問い合わせで聞かれにくい場所。 */
const PHOTO_TIPS: { label: string; hint: string }[] = [
  { label: "外観", hint: "建物の全体。屋根が見える角度で1枚" },
  { label: "玄関", hint: "入口と、まわりの段差" },
  { label: "水回り", hint: "キッチン・浴室・トイレ・洗面所" },
  { label: "居室", hint: "いちばん広い部屋" },
  { label: "屋根・外壁", hint: "傷みがあればその部分も" },
  { label: "境界・敷地", hint: "境界の目印（境界標・塀）や駐車スペース" },
  { label: "間取り図", hint: "手書きの写真でも大丈夫です" },
];

const STEPS = [
  { title: "会員登録（無料）", text: "メールアドレスを確認します。" },
  { title: "物件の情報を入力", text: "4つの入力方法から選べます。途中で下書き保存できます。" },
  { title: "運営者が内容を確認", text: "公開できない内容がないかを確かめます。" },
  { title: "公開", text: "一覧と検索に載ります。公開後も編集・休止できます。" },
];

/**
 * ログイン前に /submit を開いたときの案内。
 * いきなりログインを求めず、入力する項目・時間・写真・公開までの流れを先に見せる。
 */
export function SubmitPreview({ go, next }: { go: (to: string) => void; next: string }) {
  const nextParam = encodeURIComponent(next);
  const required = [...requirements.provisional, ...requirements.public];
  const recommended = requirements.recommended.filter((item) => item.key !== "landOrBuildingArea" && !item.label.includes("または"));
  return <div className="wrap page-wrap submit-preview">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "物件を掲載する" }]} />
    <div className="submit-preview-head">
      <div>
        <h1>物件を掲載する</h1>
        <p>{RENT_ONLY_MODE ? "使っていない一戸建ての空き家を、持ち主が直接、無料で借り手を募集できます。" : "売りたい・譲りたい家や土地を、個人も業者も無料で掲載できます。"}</p>
      </div>
      <div className="button-row">
        <button className="button button-dark" onClick={() => go(`/signup?next=${nextParam}`)}><LuUserPlus className="icon" aria-hidden="true"/>会員登録して掲載する</button>
        <button className="button button-outline" onClick={() => go(`/login?next=${nextParam}`)}><LuLogIn className="icon" aria-hidden="true"/>ログイン</button>
      </div>
    </div>

    <div className="submit-preview-grid">
      {RENT_ONLY_MODE && <section className="submit-preview-block" aria-labelledby="sp-lease">
        <h2 id="sp-lease"><LuFileText className="icon" aria-hidden="true"/>先に決めておくこと：契約の種類</h2>
        <dl className="submit-preview-times">{LEASE_TYPES.map((type) => <Fragment key={type.id}><dt>{type.label}</dt><dd>{LEASE_TEXT[type.id].summary}</dd></Fragment>)}</dl>
        <p className="lease-note">{LEASE_NOTE}</p>
      </section>}
      <section className="submit-preview-block" aria-labelledby="sp-fields">
        <h2 id="sp-fields"><LuListChecks className="icon" aria-hidden="true"/>入力する項目</h2>
        <p className="submit-preview-lead">必ず入れるのは <b>{required.length}項目</b>。ほかは分かる範囲で大丈夫です（「わからない」も選べます）。</p>
        <h3>必ず入れる</h3>
        <ul className="submit-preview-list">{required.map((item) => <li key={item.key}><LuCircleCheck className="icon" aria-hidden="true"/>{item.label}</li>)}</ul>
        <h3>入れておくと伝わりやすい</h3>
        <ul className="submit-preview-tags">{recommended.map((item) => <li key={item.key}>{item.label}</li>)}</ul>
      </section>

      <section className="submit-preview-block" aria-labelledby="sp-time">
        <h2 id="sp-time"><LuClock className="icon" aria-hidden="true"/>かかる時間の目安</h2>
        <dl className="submit-preview-times">
          <dt>簡単掲載</dt><dd>約3分<small>必ず入れる項目だけで仮掲載</small></dd>
          <dt>会話形式</dt><dd>約10分<small>質問に答えていく</small></dd>
          <dt>通常入力</dt><dd>約15分<small>すべての項目を一覧で入力</small></dd>
          <dt>URL・資料から</dt><dd>約5分<small>ほかのサイトの掲載ページや資料から読み取る</small></dd>
        </dl>
      </section>

      <section className="submit-preview-block" aria-labelledby="sp-photos">
        <h2 id="sp-photos"><LuCamera className="icon" aria-hidden="true"/>あるとよい写真</h2>
        <p className="submit-preview-lead">写真なしでも掲載できます。あとから足すこともできます。</p>
        <ul className="submit-preview-photos">{PHOTO_TIPS.map((tip) => <li key={tip.label}><b>{tip.label}</b><span>{tip.hint}</span></li>)}</ul>
      </section>

      <section className="submit-preview-block" aria-labelledby="sp-flow">
        <h2 id="sp-flow">公開までの流れ</h2>
        <ol className="submit-preview-steps">{STEPS.map((step) => <li key={step.title}><b>{step.title}</b><span>{step.text}</span></li>)}</ol>
      </section>
    </div>
  </div>;
}

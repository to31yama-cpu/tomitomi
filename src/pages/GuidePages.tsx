import { LuInfo, LuPrinter } from "react-icons/lu";
import { DOC_CHECKLIST, SAMPLE_TEXT } from "../domain/constants";
import { Breadcrumbs, LegalNotice, PageIntro } from "../components/ui";
import { LeaseLinks } from "../components/Lease";
import { LEASE_NOTE, LEASE_TEXT, LEASE_TYPES } from "../domain/lease";
import { RENT_ONLY_MODE } from "../domain/scope";
import { RENT_ARTICLES, RENT_FAQ, RENT_GUIDE, RENT_PREP_ITEMS } from "../domain/rentTexts";

/** 定期借家・普通借家の意味（案内・よくある質問で共通）。 */
function LeaseGuide() {
  return <section className="lease-guide" aria-labelledby="lease-guide-title"><h2 id="lease-guide-title">定期借家と普通借家のちがい</h2>
    {LEASE_TYPES.map((type) => <div key={type.id}><h3>{type.label}</h3><p>{LEASE_TEXT[type.id].summary}</p><ul>{LEASE_TEXT[type.id].points.map((point) => <li key={point}>{point}</li>)}</ul></div>)}
    <p className="lease-note">{LEASE_NOTE}</p><LeaseLinks/></section>;
}

export function GuidePage({ go, owners }: { go: (to: string) => void; owners: boolean }) {
  const text = RENT_ONLY_MODE ? RENT_GUIDE[owners ? "owners" : "buyers"] : null;
  const steps = text ? text.steps : owners
    ? [["01", "物件情報を登録", "所在地は市町村まで、建物状態や希望条件を入力します。段階式フォームで、途中まで入力して下書き保存もできます。"], ["02", "運営者が内容を確認", "権利関係や必要資料を整理してください。試作では確認書類の提出は受け付けません。"], ["03", "確認後に掲載", "内容確認後に公開する想定です。問い合わせ先は一般公開しません。"]]
    : [["01", "エリア・条件を検索", "都道府県、物件種別、価格、土地面積などから探します。並び替えや条件保存もできます。"], ["02", "詳細と費用を確認", "掲載内容を読み、現地・権利・法令・修繕費を自分で確認します。気になる物件は「気になる」で残せます。"], ["03", "掲載者とトーク", "物件ページから掲載者にメッセージを送り、サイト内のトークでやり取りします。契約条件や手続きは当事者が専門家へ確認します。"]];
  return <div className="wrap page-wrap narrow">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: text ? text.crumb : owners ? "売りたい・譲りたい方へ" : "探している方へ" }]} />
    <PageIntro kicker="" title={text ? text.title : owners ? "家・土地を売りたい・譲りたい方へ" : "家・土地を探している方へ"} text={text ? text.lead : owners ? "使っていない家や土地を、次の使い手に伝えるための試作サービスです。" : "無償譲渡・有償譲渡・通常売買の物件情報を、エリアや条件から探せます。"}/>
    <div className="sample-note"><span><LuInfo className="icon" aria-hidden="true"/></span>{SAMPLE_TEXT}</div>
    <div className="guide-steps">{steps.map((s) => <div key={s[0]}><span>{s[0]}</span><h2>{s[1]}</h2><p>{s[2]}</p></div>)}</div>
    {text && <LeaseGuide/>}
    <LegalNotice/>
    <div className="guide-warning"><h2>ご利用前に</h2><p>{text ? text.caution : "0円の譲渡でも登記費用・税金・残置物処分・修繕等の費用がかかる場合があります。運営者は取引の媒介・代理・交渉・契約締結を行いません。利用者ご自身で現地と条件を確認し、必要に応じて宅建業者、司法書士、税理士、自治体等へご相談ください。"}</p></div>
    <button className="button button-dark" onClick={() => go(owners ? "/submit" : "/listings")}>{owners ? (text ? "空き家を掲載する" : "物件情報を登録する") : text ? "貸家を探す" : "物件一覧を探す"}</button>
  </div>;
}

function printChecklist() {
  const cleanup = () => document.body.classList.remove("printing-checklist");
  document.body.classList.add("printing-checklist");
  window.addEventListener("afterprint", cleanup, { once: true });
  window.requestAnimationFrame(() => window.print());
}

const PREP_ITEMS = RENT_ONLY_MODE ? RENT_PREP_ITEMS : [
  "登記上の名義、共有者、相続など、所有者や関係者を整理する",
  "建物・土地の状態、雨漏り・設備・修繕・残置物の有無を確認する",
  "道路への接道、境界、上下水道など、未確認の点を洗い出す",
  "税金・管理・修繕など、譲渡代金以外に想定される費用を整理する",
  "引渡し時期や残置物など、掲載者が希望する条件を整理する",
  "写真に表札・車のナンバー・個人情報が写っていないか確認する",
];

export function ArticlesPage({ go }: { go: (to: string) => void }) {
  const articles = RENT_ONLY_MODE ? RENT_ARTICLES : [
    ["0円物件でも確認したい費用", "譲渡代金が0円でも、登記・税金・片付け・修繕などの費用が発生する場合があります。"],
    ["現地確認のチェックポイント", "接道、雨漏り、傾き、水回り、境界、災害リスクなど、専門家にも相談しながら確認しましょう。"],
    ["空き家を手放す前に整理すること", "所有者、相続、共有名義、賃貸借、残置物などを整理し、必要書類を確認します。"],
    ["空き家の活用アイデア", "住まい、作業場、地域交流の場など、使い方は様々です。試作サンプルとしてご覧ください。"],
    ["手続きの一般的な流れ", "トーク→現地確認→条件調整→契約、という流れが一般的です。この試作では物件ページから掲載者にメッセージを送り、サイト内のトークでやり取りします。連絡先はお互いに表示されません。メール通知はありません。"],
    ["空き家関連の制度について", "自治体によって補助金や相談窓口があります。お住まいの自治体の公式情報をご確認ください。"],
  ];
  return <div className="wrap page-wrap">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "読みもの" }]} />
    <PageIntro kicker="KNOWLEDGE" title={RENT_ONLY_MODE ? "空き家を貸す・借りる読みもの" : "家・土地と地域の読みもの"} text="利用者が判断するときに役立つテーマの記事例です。法律・税務などは専門家へご確認ください。"/>
    <section className="resource-checklist" aria-labelledby="resource-checklist-title">
      <div className="resource-checklist-head">
        <div><h2 id="resource-checklist-title">掲載前の準備チェックリスト</h2><p>必要書類と確認事項をまとめました。印刷するか、印刷画面からPDFとして保存できます。</p></div>
        <button type="button" className="button button-outline resource-checklist-no-print" onClick={printChecklist}><LuPrinter className="icon" aria-hidden="true"/>印刷・PDF保存</button>
      </div>
      <div className="resource-checklist-columns">
        <div><h3>手元に用意できる資料</h3><ul>{DOC_CHECKLIST.map((item) => <li key={item}><span className="check-box" aria-hidden="true"></span>{item}</li>)}</ul></div>
        <div><h3>事前に確認しておくこと</h3><ul>{PREP_ITEMS.map((item) => <li key={item}><span className="check-box" aria-hidden="true"></span>{item}</li>)}</ul></div>
      </div>
      <div className="resource-checklist-notes"><b>メモ</b><span></span><span></span></div>
      <p className="resource-checklist-footnote">項目例です。すべての物件に当てはまるとは限りません。試作版では書類の提出や本人確認を受け付けていません。権利・法令・税務・契約については、関係機関や専門家へご確認ください。</p>
    </section>
    <div className="article-grid">{articles.map((item, i) => <article className="article-card" key={item[0]}><span>GUIDE 0{(i % 9) + 1}</span><h2>{item[0]}</h2><p>{item[1]}</p><button onClick={() => go("/faq")}>関連する質問を見る</button></article>)}</div>
    <div className="guide-warning"><h2>参考情報について</h2><p>ここに表示される記事は試作データです。個別の取引判断、法律・税務の助言として利用しないでください。</p></div>
  </div>;
}

export function FaqPage() {
  const items = RENT_ONLY_MODE ? RENT_FAQ : [
    ["0円物件とは何ですか？", "譲渡代金を0円とする希望条件で掲載された物件です。税金、登記費用、修繕費、残置物処分などが0円になるわけではありません。"],
    ["掲載物件は実在しますか？", "現在表示されている物件カードはすべて動作確認用の架空サンプルです。現実の物件情報ではありません。"],
    ["物件を掲載するには？", "掲載フォームから基本情報を登録します。本番では本人確認・権利確認・資料提出の方法を整え、運営者確認後に公開する想定です。"],
    ["問い合わせや掲載申請は送信されますか？", "フォーム送信時は試作サーバーに保存され、運営者が管理画面で確認します。メール通知や掲載者への自動送信はありません。サーバーに接続できない場合は、入力中のブラウザー内だけに保存されます。"],
    ["0円なら費用はかかりませんか？", "譲渡代金が0円でも、登記、税金、測量、解体、修繕、残置物処分などが必要となる場合があります。"],
    ["運営者が契約を手伝いますか？", "運営者は宅建業者ではなく、情報掲載とトークの場の提供のみを行います。媒介、代理、交渉、契約締結は行わず、トークの内容も確認しません。"],
    ["利用者の情報はどこに保存されますか？", "掲載申請、問い合わせ、トークは試作サーバーのデータファイルに暗号化して保存されます（トークの内容は運営画面にも表示されません）。「気になる」や検索条件など一部の利用情報は閲覧中のブラウザーに保存されます。試作サーバーには保存期間やバックアップがありません。実在の個人情報は入力しないでください。"],
  ];
  return <div className="wrap page-wrap narrow">
    <Breadcrumbs items={[{ label: "ホーム", to: "/" }, { label: "よくある質問" }]} />
    <PageIntro kicker="HELP CENTER" title="よくある質問" text="試作版の使い方と、掲載物件を確認する際の注意点をまとめました。"/>
    <div className="sample-note"><span><LuInfo className="icon" aria-hidden="true"/></span>{SAMPLE_TEXT}</div>
    <div className="faq-list">{items.map((item, i) => <details key={item[0]} open={i === 0}><summary><span>Q</span>{item[0]}</summary><p>{item[1]}</p></details>)}</div>
    {RENT_ONLY_MODE && <LeaseGuide/>}
    <div className="guide-warning"><h2>法的ページについて</h2><p>利用規約・免責・個人情報の取扱いは仮文面です。本番運用前に、事業モデルと個人情報の保存・提供方法を含めて専門家確認が必要です。</p></div>
  </div>;
}


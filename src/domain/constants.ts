// 画面・サーバー双方の文言や選択肢などの固定値。
import type { Category, Status } from "./types";
import { RENT_ONLY_MODE } from "./scope";

export const SELECTION_PRIORITY_LABELS = { reuse: "活用方法を重視", timing: RENT_ONLY_MODE ? "入居時期を重視" : "引渡し時期を重視", price: RENT_ONLY_MODE ? "家賃を重視" : "希望金額を重視", other: "その他の条件を重視", any: "特に指定なし" } as const;
/** トークの最初のメッセージの例（タップで入力欄に入る）。 */
export const TALK_STARTERS = RENT_ONLY_MODE ? ["見学できますか？", "契約期間と、再契約の相談ができるか教えてください。", "DIYをしてもよい範囲を教えてください。", "こわれた所の修繕は、どちらの負担になりますか？"] as const : ["見学できますか？", "もう少し詳しい状態を教えてください。", "費用の負担について相談したいです。", "活用方法について相談したいです。"] as const;

export const PREFECTURES = "北海道,青森県,岩手県,宮城県,秋田県,山形県,福島県,茨城県,栃木県,群馬県,埼玉県,千葉県,東京都,神奈川県,新潟県,富山県,石川県,福井県,山梨県,長野県,岐阜県,静岡県,愛知県,三重県,滋賀県,京都府,大阪府,兵庫県,奈良県,和歌山県,鳥取県,島根県,岡山県,広島県,山口県,徳島県,香川県,愛媛県,高知県,福岡県,佐賀県,長崎県,熊本県,大分県,宮崎県,鹿児島県,沖縄県".split(",");
export const LEGAL = RENT_ONLY_MODE
  ? "おうち掲示板は、空き家の一戸建てを貸したい人と借りたい人が、情報を載せて探せる掲示板です。連絡先はお互いに開示されず、やり取りはサイト内のトークで当事者間で直接行います。運営者はトークの内容を仲介・確認しません。運営者は宅地建物取引業者ではなく、賃貸借の媒介・代理・交渉・契約締結、契約の種類（定期借家・普通借家）の判断、権利確認、法的助言は行いません。"
  : "おうち掲示板は、家・土地の情報を載せて探せる掲示板です。連絡先はお互いに開示されず、やり取りはサイト内のトークで当事者間で直接行います。運営者はトークの内容を仲介・確認しません。運営者は宅地建物取引業者ではなく、売買・賃貸の媒介・代理・交渉・契約締結、権利確認、法的助言は行いません。";
export const SAMPLE_TEXT = "掲載例は動作確認用の架空サンプルです。実在の物件・金額・条件ではありません。";
export const CAT: Record<Category, string> = { free: "無償譲渡", "owner-pays": "有償譲渡", bargain: "通常売買", "paid-transfer": "通常売買", rent: "賃貸", share: "シェアハウス", "short-term": "短期賃貸", space: "土地・駐車場・倉庫" };
/** 区分の短い説明（選択肢の補足に使う）。 */
export const CATEGORY_HINTS: Record<Category, string> = {
  free: "0円で譲渡",
  "owner-pays": "0円で譲渡し、所有者が引取り・撤去費用などを負担",
  bargain: "価格をつけて売る",
  "paid-transfer": "価格をつけて売る",
  rent: "空き家の一戸建てを貸す",
  share: "個室・相部屋を貸す",
  "short-term": "マンスリー・ウィークリー",
  space: "貸地・月極駐車場・倉庫・畑など",
};
export const CATEGORIES = Object.keys(CAT) as Category[];
/** 売買の区分だけ（価格から自動で判定するもの）。 */
/** 売買の区分の選択肢。以前の「格安売却」（bargain）は「通常売買」にまとめ、選択肢には出さない（既存データはそのまま読める）。 */
export const SALE_ONLY: Category[] = ["free", "owner-pays", "paid-transfer"];
/** 売買価格が必ず0円になる区分。 */
export const ZERO_PRICE_CATEGORIES: readonly Category[] = ["free", "owner-pays"];
export const DOC_CHECKLIST = RENT_ONLY_MODE ? [
  "登記情報が確認できる書類（登記事項証明書など）",
  "名義がほかの人・共有のときは、貸すことの了承が分かる資料",
  "間取り図・図面があればそれら",
  "設備の状態のメモ（給湯器・水回り・電気・ガスの使用可否）",
  "契約書のひな形と、定期借家にするときの説明の書面（作り方は専門家へ相談）",
  "火災保険の契約内容（人に貸すときの扱いを保険会社に確認）",
] : [
  "登記情報が確認できる書類（登記事項証明書など）",
  "固定資産税・都市計画税の納税通知書または課税明細書",
  "測量図・図面・間取り図があればそれら",
  "権利関係（相続・共有）が分かる資料",
  "残置物の有無と処分の考え方のメモ",
];

/** 物件の状態の表示名（仕様書 v0.2 の 8-4）。 */
export const STATUS_LABELS: Record<Status, string> = {
  pending: "審査待ち", public: "掲載中", revision: "修正依頼中", expired: "掲載休止中", sold: "成約済み",
  closed: "掲載終了", rejected: "掲載見送り", hidden: "掲載停止", withdrawn: "掲載終了",
};
/** 一覧に出る状態（掲載休止中・成約済みは詳細を見られない）。 */
export const LISTED_STATUSES: readonly Status[] = ["public", "expired", "sold"];

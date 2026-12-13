// 画面・サーバー双方の文言や選択肢などの固定値。
import type { Category } from "./types";

export const SELECTION_PRIORITY_LABELS = { reuse: "活用方法を重視", timing: "引渡し時期を重視", price: "希望金額を重視", other: "その他の条件を重視", any: "特に指定なし" } as const;
export const CONTACT_PURPOSES = ["見学したい", "条件を聞きたい", "譲渡・購入を検討したい", "その他"] as const;
export const CONTACT_TIMINGS = ["できるだけ早く", "1か月以内", "時期は未定"] as const;

export const PREFECTURES = "北海道,青森県,岩手県,宮城県,秋田県,山形県,福島県,茨城県,栃木県,群馬県,埼玉県,千葉県,東京都,神奈川県,新潟県,富山県,石川県,福井県,山梨県,長野県,岐阜県,静岡県,愛知県,三重県,滋賀県,京都府,大阪府,兵庫県,奈良県,和歌山県,鳥取県,島根県,岡山県,広島県,山口県,徳島県,香川県,愛媛県,高知県,福岡県,佐賀県,長崎県,熊本県,大分県,宮崎県,鹿児島県,沖縄県".split(",");
export const LEGAL = "この試作サービスは物件情報の掲載表示と、双方の同意に基づく連絡先開示の動作確認を行います。連絡先開示が承認された場合に限り、申請者と掲載者の連絡先が互いに開示され、サイト内のトークや連絡先を使って当事者間で直接やり取りします。運営者はトークの内容を仲介・確認しません。運営者は宅地建物取引業者ではなく、売買の媒介・代理・交渉・契約締結、権利確認、法的助言は行いません。";
export const SAMPLE_TEXT = "掲載例は動作確認用の架空サンプルです。実在の物件・価格・条件ではありません。";
export const CAT: Record<Category, string> = { free: "無償譲渡", "owner-pays": "有償譲渡", bargain: "格安売却", "paid-transfer": "通常売却" };
/** 区分の短い説明（選択肢の補足に使う）。 */
export const CATEGORY_HINTS: Record<Category, string> = {
  free: "0円で譲渡",
  "owner-pays": "0円で譲渡し、所有者が引取り・撤去費用などを負担",
  bargain: "格安で売却（目安300万円以下）",
  "paid-transfer": "通常の価格で売却",
};
export const CATEGORIES = Object.keys(CAT) as Category[];
/** 売買価格が必ず0円になる区分。 */
export const ZERO_PRICE_CATEGORIES: readonly Category[] = ["free", "owner-pays"];
export const DOC_CHECKLIST = [
  "登記情報が確認できる書類（登記事項証明書など）",
  "固定資産税・都市計画税の納税通知書または課税明細書",
  "測量図・図面・間取り図があればそれら",
  "権利関係（相続・共有）が分かる資料",
  "残置物の有無と処分の考え方のメモ",
];

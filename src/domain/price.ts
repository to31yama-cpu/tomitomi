// 価格の自由入力の読み取りと、取引条件の補助判定。
// 補助判定は今はルールで行い、将来 AI に置き換えられるよう suggestDealCategory() の形にしています。
// 判定はあくまで提案で、最終的な区分は掲載者が確認・確定します。
import type { Category } from "./types";

/**
 * 「1,500万円」「98万」「1.2億」「0円」「無料」「980000」などを円の数値に。読めなければ null。
 * 「約」「程度」「希望」「税込」などの言葉は無視します。
 */
export function parsePriceText(input: string): number | null {
  const text = String(input ?? "").normalize("NFKC").replace(/[,，、\s]/g, "").replace(/(約|程度|ほど|くらい|ぐらい|希望|税込|税別|前後|円)/g, "");
  if (!text) return null;
  if (/^(無料|無償|タダ|ただ|0|ゼロ|零)$/.test(text)) return 0;
  const match = text.match(/^(?:(\d+(?:\.\d+)?)億)?(?:(\d+(?:\.\d+)?)万)?(?:(\d+(?:\.\d+)?)千)?(\d+)?$/);
  if (!match || match[0] === "") return null;
  const [, oku, man, sen, rest] = match;
  if (!oku && !man && !sen && !rest) return null;
  const yen = Number(oku || 0) * 1e8 + Number(man || 0) * 1e4 + Number(sen || 0) * 1e3 + Number(rest || 0);
  return Number.isFinite(yen) && yen >= 0 ? Math.round(yen) : null;
}

/** 金額を「1,500万円」のような読みやすい形に。 */
export function formatYen(yen: number): string {
  if (yen === 0) return "0円";
  if (yen >= 1e4 && yen % 1e4 === 0) return new Intl.NumberFormat("ja-JP").format(yen / 1e4) + "万円";
  return new Intl.NumberFormat("ja-JP").format(yen) + "円";
}

/** 格安売却と通常売却の境目（円）。運用しながら調整する想定。 */
export const BARGAIN_LIMIT_YEN = 3_000_000;

export type DealKind = "無償譲渡" | "有償譲渡（引取り費用あり）" | "格安売却" | "通常売却";
export type DealSuggestion = { kind: DealKind; category: Category; reason: string };

/** 希望価格と、所有者が負担する引取り・撤去費用から、取引条件の区分を提案する。 */
export function suggestDealCategory(price: number | null, ownerContribution: number | null): DealSuggestion | null {
  if (price === null) return null;
  const contribution = ownerContribution ?? 0;
  if (price === 0 && contribution > 0) return { kind: "有償譲渡（引取り費用あり）", category: "owner-pays", reason: `売買価格は0円で、所有者が引取り・撤去費用など（${formatYen(contribution)}）を負担する条件です。` };
  if (price === 0) return { kind: "無償譲渡", category: "free", reason: "売買価格が0円のため、無償での譲渡と判定しました。" };
  if (price <= BARGAIN_LIMIT_YEN) return { kind: "格安売却", category: "bargain", reason: `希望価格が${formatYen(BARGAIN_LIMIT_YEN)}以下のため、格安での売却と判定しました。` };
  return { kind: "通常売却", category: "paid-transfer", reason: `希望価格が${formatYen(BARGAIN_LIMIT_YEN)}を超えるため、通常の売却と判定しました。` };
}

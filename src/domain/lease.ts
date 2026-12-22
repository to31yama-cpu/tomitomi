// 賃貸の契約の種類（定期借家／普通借家）と、その説明。
// 説明は国土交通省の案内をもとにした一般的な内容。「この物件の契約がどちらに当たるか」は運営者もシステムも判断しない。
// 文言を直すときは docs/legal-review.md の「賃貸版（v6）」も見直すこと。
import kinds from "./listingKinds.json";
import type { Property } from "./types";

export type LeaseType = "fixed" | "ordinary";
/** 契約の種類（サーバーの server/validation.mjs と共通の一覧） */
export const LEASE_TYPES = kinds.leaseTypes as { id: LeaseType; label: string }[];
export const isLeaseType = (value: unknown): value is LeaseType => LEASE_TYPES.some((item) => item.id === value);
export const leaseLabel = (value: unknown) => LEASE_TYPES.find((item) => item.id === value)?.label ?? "";
/** 契約の種類を必ず選ぶ区分か（家を貸す掲載） */
export const needsLease = (category: unknown) => category === "rent";

export const LEASE_TEXT: Record<LeaseType, { summary: string; points: string[] }> = {
  fixed: {
    summary: "決めた期間が終わると、更新されずに終わる契約です。",
    points: [
      "続けて住むには、貸主と借主が合意して、あらためて契約（再契約）を結びます。",
      "貸主は契約の前に、更新がなく期間の満了で終わることを、契約書とは別の書面などで説明する必要があるとされています。",
      "期間が1年以上のときは、終わる1年前から6か月前までに、貸主から終了の通知が必要とされています。",
    ],
  },
  ordinary: {
    summary: "期間が終わっても、借主が住み続けたいときは更新されるのが基本の契約です。",
    points: [
      "貸主から更新を断ったり解約を申し入れたりするには、正当な事由が必要とされています。",
      "あとで自分や家族が使う予定がある家は、契約の前に専門家へ相談しておくと安心です。",
    ],
  },
};
export const LEASE_NOTE = "一般的な説明です。実際にどちらの契約になるかは、契約の内容や手続きによって変わることがあります。ここに出る種類は掲載者の予定で、運営者は判断も確認もしません。契約書の作り方や手続きは、弁護士・司法書士・宅地建物取引士などの専門家へ相談してください。";
/** 送信前の確認で出す短い注意（説明文が画面にないとき用） */
export const LEASE_PLAN_NOTE = "掲載者の予定として表示します。実際にどちらの契約になるかは契約の内容や手続きによって変わることがあり、運営者は判断も確認もしません。";
export const LEASE_LINKS = [
  { label: "定期建物賃貸借 Q&A（国土交通省）", url: "https://www.mlit.go.jp/jutakukentiku/house/jutakukentiku_house_tk3_000060.html" },
  { label: "DIY型賃貸借の契約書式例とガイドブック（国土交通省）", url: "https://www.mlit.go.jp/jutakukentiku/house/jutakukentiku_house_tk3_000046.html" },
];

export const RECONTRACT_CHOICES = ["再契約の相談ができる", "再契約の予定はない", "まだ決めていない"];
export const REPAIR_CHOICES = ["貸主が直す", "借主が直す", "内容ごとに相談"];
export const DIY_CHOICES = ["DIYは不可", "壁紙・床・棚など内装だけ", "水回りも相談できる", "工事の前に貸主へ相談", "退去時に元に戻さなくてよい"];

/** 契約の種類まわりの入力もれ（なければ空文字）。掲載フォーム・編集・CSV で共通。 */
export function leaseProblem(category: unknown, leaseType: unknown, contractTerm: unknown): string {
  if (!needsLease(category)) return "";
  if (!isLeaseType(leaseType)) return "契約の種類（定期借家・普通借家）を選んでください。";
  if (leaseType === "fixed" && !String(contractTerm ?? "").trim()) return "定期借家のときは、契約期間を「2年」のように入力してください。";
  return "";
}

/** 一覧・詳細で使う短い表示（「定期借家（3年）」）。 */
export const leaseSummary = (p: Pick<Property, "leaseType" | "contractTerm">) => {
  const label = leaseLabel(p.leaseType);
  return label && p.contractTerm ? `${label}（${p.contractTerm}）` : label;
};

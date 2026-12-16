// 購入判断に大事な項目の「確認状況」。掲載者の自己申告と、専門家（運営者が資料で確認したものを含む）の確認を分けて持つ。
// 登録がない項目は「未確認」。掲載者の回答（再建築可・公道に接している など）があっても、自動で「問題なし／あり」にはしない。
import type { Property } from "./types";

export type VerifyKey = "rebuild" | "roadAccess" | "water" | "sewer" | "roofLeak" | "boundary";
export type VerifyStatus = "ok" | "ng" | "unconfirmed" | "investigating";
export type VerifySource = "self" | "expert";
export type VerifyEntry = { status: VerifyStatus; source?: VerifySource; basis?: string; date?: string; by?: string; note?: string };

export const VERIFY_ITEMS: { key: VerifyKey; label: string; short: string; building?: boolean; detail?: boolean }[] = [
  { key: "rebuild", label: "再建築可否", short: "再建築", detail: true },
  { key: "roadAccess", label: "接道状況", short: "接道" },
  { key: "water", label: "上水道", short: "上水道" },
  { key: "sewer", label: "下水道", short: "下水道" },
  { key: "roofLeak", label: "雨漏り", short: "雨漏り", building: true },
  { key: "boundary", label: "境界確定状況", short: "境界" },
];
export const VERIFY_KEYS = VERIFY_ITEMS.map((item) => item.key);

export const STATUS_INFO: Record<VerifyStatus, { label: string; short: string; icon: string }> = {
  ok: { label: "確認済み・問題なし", short: "問題なし", icon: "✓" },
  ng: { label: "確認済み・問題あり", short: "問題あり", icon: "!" },
  unconfirmed: { label: "未確認", short: "未確認", icon: "?" },
  investigating: { label: "調査中", short: "調査中", icon: "…" },
};
export const STATUS_ORDER: VerifyStatus[] = ["unconfirmed", "investigating", "ok", "ng"];
export const SOURCE_LABEL: Record<VerifySource, string> = { self: "掲載者の申告", expert: "専門家が確認" };

const isStatus = (value: unknown): value is VerifyStatus => typeof value === "string" && value in STATUS_INFO;

/** 掲載者が以前の質問で答えた内容（あれば）。確認状況とは別に「掲載者の回答」として見せる。 */
export function legacyAnswer(p: Partial<Property>, key: VerifyKey): string {
  const v = (value: unknown) => typeof value === "string" ? value.trim() : "";
  if (key === "rebuild") return v(p.rebuild);
  if (key === "roadAccess") return v(p.roadAccess);
  if (key === "roofLeak") return v(p.roofLeak);
  if (key === "boundary") return v(p.boundary);
  return v(p.utilities);
}

/** 項目の確認状況（登録がなければ未確認）。 */
export function verificationOf(p: Partial<Property>, key: VerifyKey): VerifyEntry & { source: VerifySource; registered: boolean } {
  const entry = p.verifications?.[key];
  if (entry && isStatus(entry.status)) return { ...entry, source: entry.source === "expert" ? "expert" : "self", registered: true };
  return { status: "unconfirmed", source: "self", registered: false };
}

/** 物件の種類に合う項目（建物がないときは雨漏りを出さない）。 */
export function verifyItemsFor(p: Pick<Property, "propertyType">) {
  const building = !["土地", "空き地", "駐車場", "倉庫", "資材置き場", "畑・農地"].includes(p.propertyType);
  return VERIFY_ITEMS.filter((item) => building || !item.building);
}

/**
 * 一覧カードに出す最大3つ：①再建築 ②接道 ③上下水道（建物があり上下水道が両方未登録で雨漏りが登録済みなら雨漏り）。
 * 上下水道は2つの状態がそろっていればその状態、どちらかに問題があれば「問題あり」、調査中があれば「調査中」、それ以外は「未確認」。
 */
export function cardVerifications(p: Property): { key: string; short: string; status: VerifyStatus; source: VerifySource }[] {
  const one = (key: VerifyKey) => { const item = VERIFY_ITEMS.find((i) => i.key === key)!; const v = verificationOf(p, key); return { key, short: item.short, status: v.status, source: v.source }; };
  const water = verificationOf(p, "water"); const sewer = verificationOf(p, "sewer");
  const both = [water.status, sewer.status];
  const combined: VerifyStatus = both[0] === both[1] ? both[0] : both.includes("ng") ? "ng" : both.includes("investigating") ? "investigating" : "unconfirmed";
  const third = !water.registered && !sewer.registered && verifyItemsFor(p).some((i) => i.key === "roofLeak") && verificationOf(p, "roofLeak").registered
    ? one("roofLeak")
    : { key: "water-sewer", short: "上下水道", status: combined, source: (water.source === "expert" && sewer.source === "expert" ? "expert" : "self") as VerifySource };
  return [one("rebuild"), one("roadAccess"), third];
}

/** 確認済み・問題ありの項目から付く問題点タグ（掲載者・専門家が「問題あり」としたものだけ）。 */
export function verificationTags(p: Partial<Property>): string[] {
  const ng = (key: VerifyKey) => verificationOf(p, key).status === "ng";
  return [
    ng("rebuild") ? "no-rebuild" : "", ng("roadAccess") ? "road-access-check" : "", ng("boundary") ? "boundary-unconfirmed" : "",
    ng("roofLeak") ? "roof-leak" : "", ng("water") || ng("sewer") ? "utilities-check" : "",
  ].filter(Boolean);
}

/** 売買・譲渡の物件か（確認状況を出す対象）。 */
export const showsVerification = (p: Pick<Property, "category">) => ["free", "owner-pays", "bargain", "paid-transfer"].includes(p.category);

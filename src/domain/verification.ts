// 購入判断に大事な項目の「確認状況」。掲載者の自己申告と、専門家（運営者が資料で確認したものを含む）の確認を分けて持つ。
// 登録がない項目は「未確認」。掲載者の回答（再建築可・公道に接している など）があっても、自動で「問題なし／あり」にはしない。
import type { Property } from "./types";

export type VerifyKey = "rebuild" | "roadAccess" | "water" | "sewer" | "roofLeak" | "boundary";
export type VerifyStatus = "ok" | "conditional" | "ng" | "unconfirmed" | "investigating";
export type VerifySource = "self" | "expert";
export type VerifyEntry = { status: VerifyStatus; source?: VerifySource; basis?: string; date?: string; by?: string; note?: string };

export const VERIFY_ITEMS: { key: VerifyKey; label: string; short: string; building?: boolean; detail?: boolean; conditional?: boolean }[] = [
  { key: "rebuild", label: "再建築可否", short: "再建築", conditional: true },
  { key: "roadAccess", label: "接道状況", short: "接道", conditional: true },
  { key: "water", label: "上水道", short: "上水道" },
  { key: "sewer", label: "下水道", short: "下水道" },
  { key: "roofLeak", label: "雨漏り", short: "雨漏り", building: true },
  { key: "boundary", label: "境界確定状況", short: "境界" },
];
export const VERIFY_KEYS = VERIFY_ITEMS.map((item) => item.key);
/**
 * 画面に出さない項目（2026-12：「接道」は表示・入力とも外す。再建築可否の備考に書ける）。
 * 保存済みのデータは消さない。戻すときはここから外す。
 */
export const HIDDEN_VERIFY_KEYS: VerifyKey[] = ["roadAccess"];
export const isShownVerifyKey = (key: string) => !HIDDEN_VERIFY_KEYS.includes(key as VerifyKey);
/** 画面に出す確認項目 */
export const SHOWN_VERIFY_ITEMS = VERIFY_ITEMS.filter((item) => isShownVerifyKey(item.key));
/** 運営者の「確認済み」を付けない項目 */
export const SELF_ONLY_KEYS: VerifyKey[] = ["rebuild"];

export const STATUS_INFO: Record<VerifyStatus, { label: string; short: string; icon: string }> = {
  ok: { label: "問題なし", short: "問題なし", icon: "✓" },
  conditional: { label: "条件付きで可", short: "条件付き可", icon: "△" },
  ng: { label: "問題あり", short: "問題あり", icon: "!" },
  unconfirmed: { label: "未確認", short: "未確認", icon: "?" },
  investigating: { label: "調査中", short: "調査中", icon: "…" },
};
export const STATUS_ORDER: VerifyStatus[] = ["unconfirmed", "investigating", "ok", "conditional", "ng"];
/** 項目ごとに選べる状態（「条件付きで可」はセットバックなどがある再建築・接道だけ）。 */
export const statusesFor = (key: VerifyKey) => STATUS_ORDER.filter((status) => status !== "conditional" || VERIFY_ITEMS.find((item) => item.key === key)?.conditional);
/** 項目に合わせた言い方（再建築は「問題あり」ではなく「再建築不可」）。 */
const ITEM_WORDS: Partial<Record<VerifyKey, Partial<Record<VerifyStatus, { label: string; short: string; icon?: string }>>>> = {
  rebuild: {
    ok: { label: "再建築可能", short: "可" },
    conditional: { label: "条件付きで再建築可能", short: "条件付き可" },
    ng: { label: "再建築不可", short: "不可", icon: "×" },
  },
  roadAccess: { conditional: { label: "条件付き（セットバック等）", short: "条件付き" } },
};
export function statusText(key: VerifyKey | string, status: VerifyStatus): { label: string; short: string; icon: string } {
  const words = ITEM_WORDS[key as VerifyKey]?.[status];
  return { ...STATUS_INFO[status], ...(words || {}) };
}
/** 情報の出どころ。「確認済み」は運営者が根拠（資料など）を確認したときだけ。 */
export const SOURCE_LABEL: Record<VerifySource, string> = { self: "掲載者申告", expert: "確認済み" };
/** 回答の項目のうち、運営者が根拠を確認して「確認済み」にできるもの（仕様 v2 の9章）。 */
export const ANSWER_VERIFY_KEYS = ["termite", "buildingState"] as const;
/** 回答の項目が運営者の確認済みか（回答が変わっていれば確認済みではない）。 */
export function answerConfirmed(p: Partial<Property>, key: string): boolean {
  const entry = (p.verifications as Record<string, VerifyEntry & { answer?: string }> | undefined)?.[key];
  return Boolean(entry && entry.source === "expert" && entry.answer !== undefined && entry.answer === String((p as Record<string, unknown>)[key] ?? ""));
}

const isStatus = (value: unknown): value is VerifyStatus => typeof value === "string" && value in STATUS_INFO;

/** 掲載者が以前の質問で答えた内容（あれば）。確認状況とは別に「掲載者の回答」として見せる。 */
export function legacyAnswer(p: Partial<Property>, key: VerifyKey): string {
  const v = (value: unknown) => typeof value === "string" ? value.trim() : "";
  const tags = Array.isArray(p.specialNoteTags) ? p.specialNoteTags : [];
  if (key === "rebuild") return v(p.rebuild) || (tags.includes("no-rebuild") ? "再建築不可" : "");
  if (key === "roadAccess") return v(p.roadAccess) || (tags.includes("road-access-check") ? "接道に問題あり" : "");
  if (key === "roofLeak") return v(p.roofLeak);
  if (key === "boundary") return v(p.boundary) || (tags.includes("boundary-unconfirmed") ? "未確定" : "");
  return v(p.utilities);
}

/** 項目の確認状況（登録がなければ未確認）。 */
export function verificationOf(p: Partial<Property>, key: VerifyKey): VerifyEntry & { source: VerifySource; registered: boolean } {
  const entry = p.verifications?.[key];
  // 再建築は「確認済み」を付けない（掲載者の申告として表示する）
  if (entry && isStatus(entry.status)) return { ...entry, source: entry.source === "expert" && !SELF_ONLY_KEYS.includes(key) ? "expert" : "self", registered: true };
  return { status: "unconfirmed", source: "self", registered: false };
}

/** 物件の種類に合う項目（建物がないときは雨漏りを出さない）。 */
export function verifyItemsFor(p: Pick<Property, "propertyType">) {
  const building = !["土地", "空き地", "駐車場", "倉庫", "資材置き場", "畑・農地"].includes(p.propertyType);
  return SHOWN_VERIFY_ITEMS.filter((item) => building || !item.building);
}

/**
 * 一覧カードに出す最大3つ：①再建築 ②接道（いまは非表示） ③上下水道（建物があり上下水道が両方未登録で雨漏りが登録済みなら雨漏り）。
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
  return [one("rebuild"), one("roadAccess"), third].filter((item) => isShownVerifyKey(item.key));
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

/** 「出会う」などで見せる、かんたんな条件チェック（売買：確認状況の4項目）。 */
export function quickChecks(p: Property): { key: string; label: string; status: VerifyStatus; text: string; expert: boolean }[] {
  const items: { key: VerifyKey | "water-sewer"; label: string }[] = [{ key: "rebuild", label: "再建築" }, { key: "roadAccess", label: "接道" }, { key: "water-sewer", label: "上下水道" }];
  for (let i = items.length - 1; i >= 0; i--) if (!isShownVerifyKey(items[i].key)) items.splice(i, 1);
  if (verifyItemsFor(p).some((i) => i.key === "roofLeak")) items.push({ key: "roofLeak", label: "雨漏り" });
  const card = cardVerifications(p);
  return items.map((item) => {
    if (item.key === "water-sewer") { const c = card.find((x) => x.key === "water-sewer") || { status: "unconfirmed" as VerifyStatus, source: "self" as VerifySource }; return { key: item.key, label: item.label, status: c.status, text: statusText("water", c.status).short, expert: c.source === "expert" }; }
    const v = verificationOf(p, item.key);
    return { key: item.key, label: item.label, status: v.status, text: statusText(item.key, v.status).short, expert: v.source === "expert" };
  });
}

/** 一覧で確認状況のバッジと重なる問題点タグ（バッジのほうを見せる）。 */
// 接道を画面に出さない間は「接道問題あり」のタグを一覧でも見せる（バッジがないため）
const VERIFIED_TAGS = new Set(["no-rebuild", ...(isShownVerifyKey("roadAccess") ? ["road-access-check"] : []), "boundary-unconfirmed", "roof-leak", "utilities-check"]);
export const withoutVerifiedTags = (tags: string[]) => tags.filter((id) => !VERIFIED_TAGS.has(id));

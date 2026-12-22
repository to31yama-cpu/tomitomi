import type { Property } from "./types";
import { isShownVerifyKey, showsVerification, statusText, verificationOf, verifyItemsFor, type VerifyKey, type VerifySource, type VerifyStatus } from "./verification";
import { isUnknownValue } from "./unknown";
import { leaseSummary, needsLease } from "./lease";

/**
 * 買う・譲り受ける前に確かめたい項目（権利関係・境界・残置物・修繕履歴・雨漏り など）。
 * 掲載者が書いた内容をそのまま見せ、書かれていない・「わからない」の項目を「未確認」として数える。
 * 確認したかどうかの判定はしない（掲載者の申告のまま）。
 */
export type CheckState = "stated" | "unconfirmed";
/** status：確認状況の項目のときの状態（色分けに使う：緑=問題なし／赤=不可・問題あり／オレンジ=条件付き／黄=未確認／青=調査中）。 */
export type CheckItem = { key: string; label: string; state: CheckState; text: string; status?: VerifyStatus; source?: VerifySource };

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

const fromText = (key: string, label: string, value: string): CheckItem =>
  !value || isUnknownValue(value) || /未確認|不明/.test(value) ? { key, label, state: "unconfirmed", text: !value ? "未確認" : isUnknownValue(value) ? "わからない" : value } : { key, label, state: "stated", text: value };

/** 家を借りる前に確かめたい項目。掲載者が書いた内容をそのまま見せる。 */
function rentChecklist(p: Property): CheckItem[] {
  return [
    fromText("leaseType", "契約の種類と期間", leaseSummary(p)),
    ...(p.leaseType === "fixed" ? [fromText("recontract", "再契約の考え方", text(p.recontract))] : []),
    fromText("repairTerms", "修繕の分担", text(p.repairTerms)),
    fromText("diyNote", "DIYの範囲・退去時の扱い", text(p.diyNote)),
    fromText("roofLeak", "雨漏り", text(p.roofLeak)),
    fromText("plumbing", "水回りの状態", text(p.plumbing)),
    fromText("utilities", "上下水道・設備", text(p.utilities)),
    fromText("leftovers", "残置物", text(p.leftovers)),
  ];
}

export function purchaseChecklist(p: Property): CheckItem[] {
  if (needsLease(p.category)) return rentChecklist(p);
  if (!showsVerification(p)) return [];
  const fromVerify = (key: VerifyKey, label: string): CheckItem => {
    const v = verificationOf(p, key);
    if (!v.registered || v.status === "unconfirmed" || v.status === "investigating") return { key, label, state: "unconfirmed", text: v.status === "investigating" ? "調査中" : "未確認", status: v.registered ? v.status : "unconfirmed" };
    return { key, label, state: "stated", text: statusText(key, v.status).label, status: v.status, source: v.source };
  };
  const building = verifyItemsFor(p).some((item) => item.key === "roofLeak");
  const items: CheckItem[] = [
    fromText("rights", "権利関係（名義・登記）", text(p.rights) || text(p.registry)),
    fromVerify("boundary", "境界"),
    fromVerify("rebuild", "再建築"),
    ...(isShownVerifyKey("roadAccess") ? [fromVerify("roadAccess", "接道")] : []),
    fromVerify("water", "上水道"),
    fromVerify("sewer", "下水道"),
  ];
  if (building) {
    items.push(fromText("leftovers", "残置物", text(p.leftovers)));
    items.push(fromText("repairHistory", "修繕履歴", text(p.repairHistory) || text(p.repairs)));
    items.push(fromVerify("roofLeak", "雨漏り"));
  }
  return items;
}

/** 未確認の項目数（確かめたい項目がない種類は null）。 */
export function unconfirmedCount(p: Property): number | null {
  if (!showsVerification(p) && !needsLease(p.category)) return null;
  return purchaseChecklist(p).filter((item) => item.state === "unconfirmed").length;
}

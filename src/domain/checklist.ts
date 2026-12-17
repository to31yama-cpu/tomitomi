import type { Property } from "./types";
import { showsVerification, statusText, verificationOf, verifyItemsFor, type VerifyKey } from "./verification";
import { isUnknownValue } from "./unknown";

/**
 * 買う・譲り受ける前に確かめたい項目（権利関係・境界・残置物・修繕履歴・雨漏り など）。
 * 掲載者が書いた内容をそのまま見せ、書かれていない・「わからない」の項目を「未確認」として数える。
 * 確認したかどうかの判定はしない（掲載者の申告のまま）。
 */
export type CheckState = "stated" | "unconfirmed";
export type CheckItem = { key: string; label: string; state: CheckState; text: string };

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export function purchaseChecklist(p: Property): CheckItem[] {
  if (!showsVerification(p)) return [];
  const fromText = (key: string, label: string, value: string): CheckItem =>
    !value || isUnknownValue(value) || /未確認|不明/.test(value) ? { key, label, state: "unconfirmed", text: !value ? "未確認" : isUnknownValue(value) ? "わからない" : value } : { key, label, state: "stated", text: value };
  const fromVerify = (key: VerifyKey, label: string): CheckItem => {
    const v = verificationOf(p, key);
    if (!v.registered || v.status === "unconfirmed" || v.status === "investigating") return { key, label, state: "unconfirmed", text: v.status === "investigating" ? "調査中" : "未確認" };
    return { key, label, state: "stated", text: statusText(key, v.status).label };
  };
  const building = verifyItemsFor(p).some((item) => item.key === "roofLeak");
  const items: CheckItem[] = [
    fromText("rights", "権利関係（名義・登記）", text(p.rights) || text(p.registry)),
    fromVerify("boundary", "境界"),
    fromVerify("rebuild", "再建築"),
    fromVerify("roadAccess", "接道"),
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

/** 未確認の項目数（売買・譲渡以外は null）。 */
export function unconfirmedCount(p: Property): number | null {
  if (!showsVerification(p)) return null;
  return purchaseChecklist(p).filter((item) => item.state === "unconfirmed").length;
}

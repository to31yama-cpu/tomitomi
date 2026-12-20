// 保存した検索条件（会員ごと）。画面側の src/domain/savedSearch.ts と同じ形・同じ比べ方。
import { randomUUID } from "node:crypto";
import { cleanText } from "./validation.mjs";

export const MAX_SAVED_SEARCHES = 20;
const validDate = (value) => typeof value === "string" && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : "";

/** 同じ条件かどうかを比べる形（並び順だけ違うものは同じ）。 */
export function normalizeQuery(query) {
  const params = new URLSearchParams(query.startsWith("?") ? query.slice(1) : query);
  params.delete("sort");
  const entries = [...params.entries()].filter(([, v]) => v !== "").sort(([a], [b]) => a.localeCompare(b));
  return "?" + new URLSearchParams(entries).toString();
}

/** 送られてきた一覧を検査して整える（形が違うものは捨てる。最大20件） */
export function cleanSavedSearches(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set(); const rows = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const query = typeof item.query === "string" ? item.query.slice(0, 2000) : "";
    if (!query.startsWith("?") || /[\u0000-\u001F]/.test(query)) continue;
    const key = normalizeQuery(query);
    if (seen.has(key)) continue;
    seen.add(key);
    const now = new Date().toISOString();
    const createdAt = validDate(item.createdAt) || now;
    rows.push({
      id: typeof item.id === "string" && /^[\w-]{1,64}$/.test(item.id) ? item.id : randomUUID(),
      query, name: cleanText(item.name, 40) || "保存した条件",
      createdAt, seenAt: validDate(item.seenAt) || createdAt,
    });
    if (rows.length >= MAX_SAVED_SEARCHES) break;
  }
  return rows;
}

/** ログインしたときに、このブラウザーの条件とアカウントの条件を合わせる（同じ条件は新しい方の「見た日時」を残す） */
export function mergeSavedSearches(local, stored) {
  const byKey = new Map();
  for (const item of [...cleanSavedSearches(stored), ...cleanSavedSearches(local)]) {
    const key = normalizeQuery(item.query);
    const old = byKey.get(key);
    if (!old) { byKey.set(key, item); continue; }
    byKey.set(key, { ...old, seenAt: Date.parse(item.seenAt) > Date.parse(old.seenAt) ? item.seenAt : old.seenAt });
  }
  return [...byKey.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, MAX_SAVED_SEARCHES);
}

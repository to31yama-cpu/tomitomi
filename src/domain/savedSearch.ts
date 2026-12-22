import type { Filters, Property } from "./types";
import { CAT } from "./constants";
import { emptyFilters, filtersFromSearch, SORT_OPTIONS, tagList } from "./filters";
import { FEATURES, GROUP_TABS, shortYen } from "./rent";
import { specialNoteLabels } from "./specialNotes";
import { ONLY_GROUP } from "./scope";
import { leaseLabel } from "./lease";

/**
 * 保存した検索条件。このブラウザー（localStorage）に保存する。
 * query は一覧ページの URL の検索部分（例："?group=sale&prefecture=茨城県"）。
 * seenAt はこの条件で最後に一覧を開いた日時。これより後に掲載された物件を「新着」と数える。
 */
export type SavedSearch = { id: string; query: string; name: string; createdAt: string; seenAt: string };

export const SAVED_SEARCH_LIMIT = 20;
const NAME_MAX = 40;

const newId = () => (globalThis.crypto?.randomUUID?.() ?? `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

/** 同じ条件かどうかを比べるための形（並び順だけ違うものは同じ条件とみなす） */
export function normalizeQuery(query: string): string {
  const params = new URLSearchParams(query.startsWith("?") ? query.slice(1) : query);
  params.delete("sort");
  if (ONLY_GROUP && params.get("group") === ONLY_GROUP) params.delete("group"); // 扱う種類が1つだけのときは種類の指定がなくても同じ
  const entries = [...params.entries()].filter(([, v]) => v !== "").sort(([a], [b]) => a.localeCompare(b));
  return "?" + new URLSearchParams(entries).toString();
}

/** 古い形式（URL の文字列だけの配列）も読み込めるようにする */
export function migrateSavedSearches(raw: unknown): SavedSearch[] {
  if (!Array.isArray(raw)) return [];
  const now = new Date().toISOString();
  const rows: SavedSearch[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.startsWith("?")) {
      rows.push({ id: newId(), query: item, name: autoName(filtersFromSearch(item)), createdAt: now, seenAt: now });
    } else if (item && typeof item === "object") {
      const o = item as Record<string, unknown>;
      if (typeof o.query !== "string" || !o.query.startsWith("?")) continue;
      const created = typeof o.createdAt === "string" && !Number.isNaN(Date.parse(o.createdAt)) ? o.createdAt : now;
      rows.push({
        id: typeof o.id === "string" && o.id ? o.id.slice(0, 64) : newId(),
        query: o.query.slice(0, 2000),
        name: typeof o.name === "string" && o.name.trim() ? o.name.trim().slice(0, NAME_MAX) : autoName(filtersFromSearch(o.query)),
        createdAt: created,
        seenAt: typeof o.seenAt === "string" && !Number.isNaN(Date.parse(o.seenAt)) ? o.seenAt : created,
      });
    }
  }
  return rows.slice(0, SAVED_SEARCH_LIMIT);
}

const yen = (value: string) => shortYen(Number(value));

/** 条件を短い言葉の一覧にする（画面の表示用）。指定のないものは出さない。 */
export function describeFilters(f: Filters): string[] {
  const out: string[] = [];
  const group = GROUP_TABS.find((tab) => tab.id && tab.id === f.group);
  if (group && !ONLY_GROUP) out.push(group.label);
  if (f.category) out.push(CAT[f.category as keyof typeof CAT] ?? f.category);
  if (f.prefecture) out.push(f.municipality ? `${f.prefecture}${f.municipality}` : f.prefecture);
  else if (f.municipality) out.push(f.municipality);
  if (f.keyword) out.push(`「${f.keyword}」`);
  if (f.minPrice && f.maxPrice) out.push(`${yen(f.minPrice)}〜${yen(f.maxPrice)}`);
  else if (f.maxPrice) out.push(f.maxPrice === "0" ? "0円のみ" : `${yen(f.maxPrice)}以下`);
  else if (f.minPrice) out.push(`${yen(f.minPrice)}以上`);
  if (f.maxInitial) out.push(`初期費用${yen(f.maxInitial)}以下`);
  if (f.noDepositKey) out.push("敷金・礼金なし");
  if (f.leaseType) out.push(leaseLabel(f.leaseType));
  if (f.maxWalk) out.push(`駅徒歩${f.maxWalk}分以内`);
  if (f.type) out.push(f.type);
  if (f.floorPlan) out.push(f.floorPlan);
  if (f.minBuilding) out.push(`建物${f.minBuilding}㎡以上`);
  if (f.minLand && f.maxLand) out.push(`土地${f.minLand}〜${f.maxLand}㎡`);
  else if (f.minLand) out.push(`土地${f.minLand}㎡以上`);
  else if (f.maxLand) out.push(`土地${f.maxLand}㎡以下`);
  if (f.minBuiltYear && !f.maxBuiltYear) out.push(`築${Math.max(0, new Date().getFullYear() - Number(f.minBuiltYear))}年以内`);
  else if (f.minBuiltYear || f.maxBuiltYear) out.push(`${f.minBuiltYear || ""}〜${f.maxBuiltYear || ""}年築`);
  if (f.occupancy) out.push(f.occupancy);
  if (f.buildingState) out.push(f.buildingState);
  if (f.hasPhoto) out.push("写真あり");
  if (f.parking) out.push("駐車場あり");
  if (f.repair) out.push("修繕が必要な家");
  if (f.noLeak) out.push("雨漏りなし");
  if (f.noTermite) out.push("シロアリ被害なし");
  if (f.plumbingOk) out.push("水回りが使える");
  if (f.postedWithin) out.push(f.postedWithin === "1" ? "今日・昨日の投稿" : `${f.postedWithin}日以内の投稿`);
  if (f.availability) out.push(f.availability === "open" ? "問い合わせ受付中" : f.availability === "paused" ? "受付を一時停止中" : "受付終了");
  for (const id of tagList(f.features)) out.push(FEATURES.find((item) => item.id === id)?.label ?? id);
  out.push(...specialNoteLabels(tagList(f.tags)));
  return out;
}

/** 名前を付けなかったときの名前 */
export function autoName(f: Filters): string {
  const parts = describeFilters(f);
  if (!parts.length) return "すべての物件";
  const joined = parts.slice(0, 3).join("・");
  return (parts.length > 3 ? joined + " ほか" : joined).slice(0, NAME_MAX);
}

export function sortLabel(f: Filters): string {
  return f.sort && f.sort !== emptyFilters.sort ? SORT_OPTIONS.find((o) => o.value === f.sort)?.label ?? "" : "";
}

/** 掲載された日時（新着の判定に使う） */
const postedAt = (p: Property) => Date.parse(p.publishedAt || p.createdAt || "") || 0;

/** この条件に合う物件のうち、前回この条件を開いた後に掲載されたもの */
export function newSince(rows: Property[], search: SavedSearch): Property[] {
  const seen = Date.parse(search.seenAt) || 0;
  return rows.filter((p) => postedAt(p) > seen);
}

export function createSavedSearch(query: string, name: string): SavedSearch {
  const now = new Date().toISOString();
  const clean = name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
  return { id: newId(), query, name: clean || autoName(filtersFromSearch(query)), createdAt: now, seenAt: now };
}

export const findSaved = (list: SavedSearch[], query: string) => {
  const key = normalizeQuery(query);
  return list.find((item) => normalizeQuery(item.query) === key);
};
export const cleanName = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);

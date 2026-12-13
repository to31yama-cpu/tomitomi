import { PREFECTURES, SELECTION_PRIORITY_LABELS } from "./constants";
import type { Filters, Property } from "./types";
import { normalizeSpecialNoteTags, specialNoteLabels } from "./specialNotes";

export const emptyFilters: Filters = {
  prefecture: "茨城県", municipality: "", category: "", type: "", occupancy: "",
  keyword: "", minPrice: "", maxPrice: "", minLand: "", maxLand: "",
  minBuilding: "", floorPlan: "", availability: "", sort: "newest",
  minBuiltYear: "", maxBuiltYear: "", postedWithin: "", tags: "",
  hasPhoto: "", parking: "", buildingState: "",
};

/** 建物の状態の選択肢（掲載フォームと詳細検索で共通）。 */
export const BUILDING_STATES = ["すぐ住める", "一部修繕が必要", "大規模な修繕が必要", "解体前提・古家付き土地", "不明"];

/** 駐車場の記載が「なし」でないか。 */
export const hasParking = (parking: string) => Boolean(parking.trim()) && !/^(なし|無し|無|不可|ありません)/.test(parking.trim());

const ERA_START: Record<string, number> = { 明治: 1867, 大正: 1911, 昭和: 1925, 平成: 1988, 令和: 2018 };

/** Western year from free-text built year ("1980年頃", "昭和55年"). Returns null when unknown. */
export function parseBuiltYear(value: string): number | null {
  const text = (value || "").normalize("NFKC");
  const western = text.match(/(1[89]\d{2}|20\d{2})/);
  if (western) return Number(western[1]);
  const era = text.match(/(明治|大正|昭和|平成|令和)\s*(元|\d{1,2})\s*年?/);
  if (era) return ERA_START[era[1]] + (era[2] === "元" ? 1 : Number(era[2]));
  return null;
}

export const tagList = (tags: string) => tags ? tags.split(",").filter(Boolean) : [];

export function filtersFromSearch(search: string): Filters {
  const p = new URLSearchParams(search);
  const get = (key: string) => p.get(key) ?? "";
  const numeric = (key: keyof Filters) => {
    const value = get(key);
    return /^\d+(\.\d+)?$/.test(value) ? value : "";
  };
  const year = (key: keyof Filters) => /^\d{4}$/.test(get(key)) ? get(key) : "";
  const sort = get("sort");
  const category = get("category");
  const availability = get("availability");
  // `specialNote` is the pre-tag single-value parameter used by older shared URLs and saved searches.
  const tags = normalizeSpecialNoteTags([...p.getAll("tags").flatMap((value) => value.split(",")), ...p.getAll("specialNote")]);
  return {
    ...emptyFilters,
    prefecture: p.has("prefecture")
      ? (PREFECTURES.includes(get("prefecture")) ? get("prefecture") : "")
      : emptyFilters.prefecture,
    municipality: get("municipality"),
    category: category === "paid-takeover" ? "owner-pays" : ["free", "owner-pays", "bargain", "paid-transfer"].includes(category) ? category : "",
    type: get("type"),
    occupancy: get("occupancy"),
    keyword: get("keyword"),
    minPrice: numeric("minPrice"),
    maxPrice: numeric("maxPrice"),
    minLand: numeric("minLand"),
    maxLand: numeric("maxLand"),
    minBuilding: numeric("minBuilding"),
    floorPlan: get("floorPlan"),
    availability: ["open", "paused", "closed"].includes(availability) ? availability : "",
    minBuiltYear: year("minBuiltYear"),
    maxBuiltYear: year("maxBuiltYear"),
    postedWithin: ["7", "30", "90"].includes(get("postedWithin")) ? get("postedWithin") : "",
    tags: tags.join(","),
    hasPhoto: get("hasPhoto") === "1" ? "1" : "",
    parking: get("parking") === "1" ? "1" : "",
    buildingState: BUILDING_STATES.includes(get("buildingState")) ? get("buildingState") : "",
    sort: ["newest", "price-asc", "price-desc", "land-desc", "views"].includes(sort) ? sort : "newest",
  };
}

const COUNTED_KEYS: (keyof Filters)[] = ["prefecture", "municipality", "category", "type", "occupancy", "keyword", "minPrice", "maxPrice", "minLand", "maxLand", "minBuilding", "floorPlan", "availability", "minBuiltYear", "maxBuiltYear", "postedWithin", "hasPhoto", "parking", "buildingState"];

/** Number of applied conditions. Each selected special-note tag counts as one condition. */
export function activeFilterCount(f: Filters): number {
  const base = COUNTED_KEYS.filter((k) => f[k] !== "" && f[k] !== emptyFilters[k]).length;
  return base + tagList(f.tags).length;
}

export function applyFilters(properties: Property[], f: Filters, isPublic: (p: Property) => boolean): Property[] {
  const words = f.keyword.trim().toLocaleLowerCase();
  const wantedTags = tagList(f.tags);
  const minYear = f.minBuiltYear ? Number(f.minBuiltYear) : null;
  const maxYear = f.maxBuiltYear ? Number(f.maxBuiltYear) : null;
  const rows = properties.filter((p) => {
    if (!isPublic(p)) return false;
    if (f.availability && (p.availability || "open") !== f.availability) return false;
    if (f.prefecture && p.prefecture !== f.prefecture) return false;
    if (f.municipality && !p.municipality.includes(f.municipality)) return false;
    if (f.category && p.category !== f.category) return false;
    if (f.type && !p.propertyType.includes(f.type)) return false;
    if (f.occupancy && !p.occupancy.includes(f.occupancy)) return false;
    if (f.floorPlan && !p.floorPlan.replace(/\s/g, "").includes(f.floorPlan.replace(/\s/g, ""))) return false;
    if (f.minPrice !== "" && p.price < Number(f.minPrice)) return false;
    if (f.maxPrice !== "" && p.price > Number(f.maxPrice)) return false;
    if (f.minLand !== "" && Number(p.landArea || 0) < Number(f.minLand)) return false;
    if (f.maxLand !== "" && Number(p.landArea || 0) > Number(f.maxLand)) return false;
    if (f.minBuilding !== "" && Number(p.buildingArea || 0) < Number(f.minBuilding)) return false;
    if (minYear !== null || maxYear !== null) {
      const year = parseBuiltYear(p.builtYear);
      if (year === null) return false;
      if (minYear !== null && year < minYear) return false;
      if (maxYear !== null && year > maxYear) return false;
    }
    if (f.postedWithin) {
      const days = (Date.now() - new Date(p.createdAt).getTime()) / 86400000;
      if (days > Number(f.postedWithin)) return false;
    }
    if (f.hasPhoto && !(p.images?.length > 0)) return false;
    if (f.parking && !hasParking(p.parking || "")) return false;
    if (f.buildingState && p.buildingState !== f.buildingState) return false;
    const tags = normalizeSpecialNoteTags(p.specialNoteTags, p.specialNotes);
    if (wantedTags.some((tag) => !tags.includes(tag))) return false;
    if (words) {
      const haystack = [p.title, p.municipality, p.prefecture, p.floorPlan, p.condition, p.notes, p.propertyType, p.access, p.zoning, p.preferredUse, ...specialNoteLabels(tags), SELECTION_PRIORITY_LABELS[p.selectionPriority] ?? ""].join(" ").toLocaleLowerCase();
      if (!haystack.includes(words)) return false;
    }
    return true;
  });
  // 写真付きの物件を優先表示する。標準の並び（新着順）では写真付きを先に、
  // 価格順などを選んだときは、その並びを崩さず同じ値どうしの中で写真付きを先にする。
  const photoFirst = (a: Property, b: Property) => Number((b.images?.length ?? 0) > 0) - Number((a.images?.length ?? 0) > 0);
  return rows.sort((a, b) => {
    if (f.sort === "price-asc") return a.price - b.price || photoFirst(a, b);
    if (f.sort === "price-desc") return b.price - a.price || photoFirst(a, b);
    if (f.sort === "land-desc") return Number(b.landArea || 0) - Number(a.landArea || 0) || photoFirst(a, b);
    if (f.sort === "views") return b.views - a.views || photoFirst(a, b);
    return photoFirst(a, b) || b.createdAt.localeCompare(a.createdAt);
  });
}

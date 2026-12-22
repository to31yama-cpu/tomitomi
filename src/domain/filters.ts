import { PREFECTURES, SELECTION_PRIORITY_LABELS } from "./constants";
import type { Filters, Property } from "./types";
import { RENT_ONLY_MODE, SALE_ONLY_MODE } from "./scope";
import { isLeaseType, leaseLabel } from "./lease";
import { GROUP_TABS, FEATURES, initialCost, isRent, moveInTotal, noDepositKey, walkMinutesOf } from "./rent";
import { normalizeSpecialNoteTags, specialNoteLabels } from "./specialNotes";
import { needsRepair, problemTagsOf } from "./conditionFields";
import { verificationOf } from "./verification";
import { completenessOf } from "./completeness";

export const emptyFilters: Filters = {
  prefecture: "", municipality: "", category: "", type: "", occupancy: "",
  keyword: "", minPrice: "", maxPrice: "", minLand: "", maxLand: "",
  minBuilding: "", floorPlan: "", availability: "", sort: "newest",
  minBuiltYear: "", maxBuiltYear: "", postedWithin: "", tags: "",
  hasPhoto: "", parking: "", buildingState: "",
  group: "", maxInitial: "", maxWalk: "", features: "", noDepositKey: "", leaseType: "",
  repair: "", noLeak: "", noTermite: "", plumbingOk: "",
};

/** 並び替えの選択肢（ジモティーにない「初期費用の安い順」「駅から近い順」など）。 */
export const SORT_OPTIONS = [
  { value: "recommended", label: "おすすめ順" },
  { value: "newest", label: "新着順" },
  { value: "photo-first", label: "写真付き優先" },
  { value: "info-desc", label: "情報が充実している順" },
  { value: "price-asc", label: RENT_ONLY_MODE ? "家賃の安い順" : SALE_ONLY_MODE ? "価格の安い順" : "価格・家賃の安い順" },
  { value: "initial-asc", label: "初期費用の安い順" },
  { value: "movein-asc", label: "入居時の支払いが安い順" },
  { value: "walk-asc", label: "駅から近い順" },
  { value: "area-desc", label: "広い順" },
  { value: "built-desc", label: "築年数の新しい順" },
  { value: "price-desc", label: RENT_ONLY_MODE ? "家賃の高い順" : SALE_ONLY_MODE ? "価格の高い順" : "価格・家賃の高い順" },
  { value: "views", label: "よく見られている順" },
];
/** 並び順のメニューに出すもの（そのほかの並びもURLでは使える）。 */
export const MAIN_SORTS = ["recommended", "newest", "price-asc", "area-desc", "info-desc"];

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
    category: category === "paid-takeover" ? "owner-pays" : category === "bargain" ? "paid-transfer" : ["free", "owner-pays", "bargain", "paid-transfer", "rent", "share", "short-term", "space"].includes(category) ? category : "",
    group: GROUP_TABS.some((tab) => tab.id && tab.id === get("group")) ? get("group") : "",
    maxInitial: numeric("maxInitial"),
    maxWalk: numeric("maxWalk"),
    features: get("features").split(",").filter((id) => FEATURES.some((feature) => feature.id === id)).join(","),
    noDepositKey: get("noDepositKey") === "1" ? "1" : "",
    leaseType: isLeaseType(get("leaseType")) ? get("leaseType") : "",
    repair: get("repair") === "1" ? "1" : "", noLeak: get("noLeak") === "1" ? "1" : "", noTermite: get("noTermite") === "1" ? "1" : "", plumbingOk: get("plumbingOk") === "1" ? "1" : "",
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
    postedWithin: ["1", "7", "30", "90"].includes(get("postedWithin")) ? get("postedWithin") : "",
    tags: tags.join(","),
    hasPhoto: get("hasPhoto") === "1" ? "1" : "",
    parking: get("parking") === "1" ? "1" : "",
    buildingState: BUILDING_STATES.includes(get("buildingState")) ? get("buildingState") : "",
    sort: ["recommended", "newest", "price-asc", "price-desc", "land-desc", "views", "initial-asc", "movein-asc", "walk-asc", "area-desc", "built-desc", "photo-first", "info-desc"].includes(sort) ? sort : "newest",
  };
}

const COUNTED_KEYS: (keyof Filters)[] = ["prefecture", "municipality", "category", "type", "occupancy", "keyword", "minPrice", "maxPrice", "minLand", "maxLand", "minBuilding", "floorPlan", "availability", "minBuiltYear", "maxBuiltYear", "postedWithin", "hasPhoto", "parking", "buildingState", "maxInitial", "maxWalk", "noDepositKey", "leaseType", "repair", "noLeak", "noTermite", "plumbingOk"];

/** Number of applied conditions. Each selected special-note tag counts as one condition. */
export function activeFilterCount(f: Filters): number {
  const base = COUNTED_KEYS.filter((k) => f[k] !== "" && f[k] !== emptyFilters[k]).length;
  return base + tagList(f.tags).length + tagList(f.features).length;
}

const RELAX_LABELS: Partial<Record<keyof Filters, string>> = {
  keyword: "キーワード", prefecture: "都道府県", municipality: "市区町村", category: "譲渡のかたち", type: "種別", occupancy: "現況",
  minPrice: "金額の下限", maxPrice: "金額の上限", maxInitial: "初期費用", noDepositKey: "敷金・礼金なし", leaseType: "契約の種類", maxWalk: "駅からの距離",
  floorPlan: "間取り", minBuilding: "広さ", minLand: "土地の広さ（下限）", maxLand: "土地の広さ（上限）", minBuiltYear: "築年数", maxBuiltYear: "築年数",
  features: "こだわり条件", tags: "問題点・特徴タグ", hasPhoto: "写真あり", parking: "駐車場あり", postedWithin: "投稿日", availability: "受付状況",
  buildingState: "建物の状態", repair: "修繕必要", noLeak: "雨漏りなし", noTermite: "シロアリ被害なし", plumbingOk: "水回りが使える", group: "種類",
};
/**
 * 0件のときの「条件をゆるめる」提案：条件を1つ外すと何件になるかを数え、多い順に返す。
 */
export function relaxSuggestions(properties: Property[], f: Filters, isPublic: (p: Property) => boolean, limit = 5): { key: keyof Filters; label: string; count: number }[] {
  const keys = (Object.keys(RELAX_LABELS) as (keyof Filters)[]).filter((key) => f[key] !== "" && f[key] !== emptyFilters[key]);
  const seen = new Set<string>();
  return keys.map((key) => {
    const relaxed = { ...f, [key]: emptyFilters[key] } as Filters;
    if (key === "minBuiltYear" || key === "maxBuiltYear") { relaxed.minBuiltYear = ""; relaxed.maxBuiltYear = ""; }
    if (key === "group") relaxed.category = "";
    return { key, label: RELAX_LABELS[key]!, count: applyFilters(properties, relaxed, isPublic).length };
  }).filter((item) => item.count > 0 && !seen.has(item.label) && Boolean(seen.add(item.label))).sort((a, b) => b.count - a.count).slice(0, limit);
}

export function applyFilters(properties: Property[], f: Filters, isPublic: (p: Property) => boolean): Property[] {
  const words = f.keyword.trim().toLocaleLowerCase();
  const wantedTags = tagList(f.tags);
  const wantedFeatures = tagList(f.features);
  const minYear = f.minBuiltYear ? Number(f.minBuiltYear) : null;
  const maxYear = f.maxBuiltYear ? Number(f.maxBuiltYear) : null;
  const rows = properties.filter((p) => {
    if (!isPublic(p)) return false;
    if (f.availability && (p.availability || "open") !== f.availability) return false;
    if (f.prefecture && p.prefecture !== f.prefecture) return false;
    // 市区町村・公開用の地域（町名・エリア名）で探せる。詳しい住所は検索に使わない
    if (f.municipality && !p.municipality.includes(f.municipality) && !(p.publicArea || "").includes(f.municipality)) return false;
    if (f.group) { const tab = GROUP_TABS.find((t) => t.id === f.group); if (tab && !tab.categories.includes(p.category)) return false; }
    // 以前の「格安売却」は「通常売買」に含める
    if (f.category && p.category !== f.category && !(f.category === "paid-transfer" && p.category === "bargain")) return false;
    if (f.maxInitial !== "" && (!isRent(p.category) || initialCost(p) > Number(f.maxInitial))) return false;
    if (f.noDepositKey && !noDepositKey(p)) return false;
    if (f.leaseType && p.leaseType !== f.leaseType) return false;
    if (f.maxWalk !== "") { const walk = walkMinutesOf(p); if (walk === null || walk > Number(f.maxWalk)) return false; }
    if (wantedFeatures.some((id) => !(p.features || []).includes(id))) return false;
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
    const tags = problemTagsOf(p);
    if (wantedTags.some((tag) => !tags.includes(tag))) return false;
    if (f.repair && !needsRepair(p)) return false;
    if (f.noLeak && !/^なし|修繕済/.test(p.roofLeak || "") && verificationOf(p, "roofLeak").status !== "ok") return false;
    if (f.noTermite && !/^なし|駆除済/.test(p.termite || "")) return false;
    if (f.plumbingOk && !/^使える/.test(p.plumbing || "")) return false;
    if (words) {
      const haystack = [p.title, p.municipality, p.publicArea || "", p.prefecture, p.floorPlan, p.condition, p.notes, p.propertyType, p.access, p.zoning, p.preferredUse, p.description, leaseLabel(p.leaseType), p.contractTerm, p.diyNote, ...specialNoteLabels(tags), ...(p.features || []).map((id) => FEATURES.find((x) => x.id === id)?.label ?? ""), SELECTION_PRIORITY_LABELS[p.selectionPriority] ?? ""].join(" ").toLocaleLowerCase();
      if (!haystack.includes(words)) return false;
    }
    return true;
  });
  // 写真付きの物件を優先表示する。標準の並び（新着順）では写真付きを先に、
  // 価格順などを選んだときは、その並びを崩さず同じ値どうしの中で写真付きを先にする。
  const scores = new Map<string, number>();
  const infoScore = (p: Property) => { if (!scores.has(p.id)) scores.set(p.id, completenessOf(p as Property & Record<string, unknown>).percent); return scores.get(p.id)!; };
  const photoFirst = (a: Property, b: Property) => Number((b.images?.length ?? 0) > 0) - Number((a.images?.length ?? 0) > 0);
  return rows.sort((a, b) => {
    if (f.sort === "price-asc") return a.price - b.price || photoFirst(a, b);
    if (f.sort === "price-desc") return b.price - a.price || photoFirst(a, b);
    if (f.sort === "land-desc") return Number(b.landArea || 0) - Number(a.landArea || 0) || photoFirst(a, b);
    // 初期費用・入居時の支払いは賃貸だけの値。売買の物件は後ろに回す
    const rentFirst = (x: Property) => isRent(x.category) ? 0 : 1;
    if (f.sort === "initial-asc") return rentFirst(a) - rentFirst(b) || initialCost(a) - initialCost(b) || a.price - b.price;
    if (f.sort === "movein-asc") return rentFirst(a) - rentFirst(b) || moveInTotal(a) - moveInTotal(b);
    if (f.sort === "walk-asc") return (walkMinutesOf(a) ?? 9999) - (walkMinutesOf(b) ?? 9999) || photoFirst(a, b);
    if (f.sort === "area-desc") return (Number(b.buildingArea) || Number(b.landArea) || 0) - (Number(a.buildingArea) || Number(a.landArea) || 0);
    if (f.sort === "built-desc") return (parseBuiltYear(b.builtYear) ?? 0) - (parseBuiltYear(a.builtYear) ?? 0) || photoFirst(a, b);
    if (f.sort === "views") return b.views - a.views || photoFirst(a, b);
    // 情報が充実している順（%は掲載者だけに見せるので、並びにだけ使う）
    if (f.sort === "info-desc") return infoScore(b) - infoScore(a) || b.createdAt.localeCompare(a.createdAt);
    // おすすめ：写真があり、情報がそろっている物件を先に（同じくらいなら新しい順）
    if (f.sort === "recommended") return photoFirst(a, b) || Math.floor(infoScore(b) / 25) - Math.floor(infoScore(a) / 25) || b.createdAt.localeCompare(a.createdAt);
    return photoFirst(a, b) || b.createdAt.localeCompare(a.createdAt);
  });
}

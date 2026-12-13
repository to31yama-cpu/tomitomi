import { PREFECTURES, SELECTION_PRIORITY_LABELS, type Filters, type Property } from "./types";

export const emptyFilters: Filters = {
  prefecture: "茨城県", municipality: "", category: "", type: "", occupancy: "",
  keyword: "", minPrice: "", maxPrice: "", minLand: "", maxLand: "",
  minBuilding: "", floorPlan: "", availability: "", sort: "newest",
  maxBuiltYear: "", postedWithin: "", specialNote: "",
};

export function filtersFromSearch(search: string): Filters {
  const p = new URLSearchParams(search);
  const get = (key: keyof Filters) => p.get(key) ?? "";
  const numeric = (key: keyof Filters) => {
    const value = get(key);
    return /^\d+(\.\d+)?$/.test(value) ? value : "";
  };
  const sort = get("sort");
  const category = get("category");
  const availability = get("availability");
  return {
    ...emptyFilters,
    prefecture: p.has("prefecture")
      ? (PREFECTURES.includes(get("prefecture")) ? get("prefecture") : "")
      : emptyFilters.prefecture,
    municipality: get("municipality"),
    category: ["free", "bargain", "paid-transfer"].includes(category) ? category : "",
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
    maxBuiltYear: numeric("maxBuiltYear"),
    postedWithin: ["7", "30", "90"].includes(get("postedWithin")) ? get("postedWithin") : "",
    specialNote: get("specialNote"),
    sort: ["newest", "price-asc", "price-desc", "land-desc", "views"].includes(sort) ? sort : "newest",
  };
}

export function activeFilterCount(f: Filters): number {
  return (["prefecture", "municipality", "category", "type", "occupancy", "keyword", "minPrice", "maxPrice", "minLand", "maxLand", "minBuilding", "floorPlan", "availability", "maxBuiltYear", "postedWithin", "specialNote"].filter((k) => {
    const value = f[k as keyof Filters];
    return typeof value === "string" && value !== "" && value !== emptyFilters[k as keyof Filters];
  }).length);
}

export function applyFilters(properties: Property[], f: Filters, isPublic: (p: Property) => boolean): Property[] {
  const words = f.keyword.trim().toLocaleLowerCase();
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
    if (f.maxBuiltYear !== "") {
      const year = Number((p.builtYear || "").match(/\d{4}/)?.[0] || "");
      if (!Number.isFinite(year) || year === 0 || year > Number(f.maxBuiltYear)) return false;
    }
    if (f.postedWithin) {
      const days = (Date.now() - new Date(p.createdAt).getTime()) / 86400000;
      if (days > Number(f.postedWithin)) return false;
    }
    if (f.specialNote && !(p.specialNotes || "").includes(f.specialNote)) return false;
    if (words) {
      const haystack = [p.title, p.municipality, p.prefecture, p.floorPlan, p.condition, p.notes, p.propertyType, p.access, p.zoning, p.preferredUse, p.specialNotes || "", SELECTION_PRIORITY_LABELS[p.selectionPriority] ?? ""].join(" ").toLocaleLowerCase();
      if (!haystack.includes(words)) return false;
    }
    return true;
  });
  return rows.sort((a, b) => {
    if (f.sort === "price-asc") return a.price - b.price;
    if (f.sort === "price-desc") return b.price - a.price;
    if (f.sort === "land-desc") return Number(b.landArea || 0) - Number(a.landArea || 0);
    if (f.sort === "views") return b.views - a.views;
    return b.createdAt.localeCompare(a.createdAt);
  });
}


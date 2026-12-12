import type { Filters, Property } from "./types";

export const emptyFilters: Filters = {
  prefecture: "茨城県", municipality: "", category: "", type: "", occupancy: "",
  keyword: "", minPrice: "", maxPrice: "", minLand: "", maxLand: "",
  minBuilding: "", floorPlan: "", recruitment: "public", sort: "newest",
};

export function filtersFromSearch(search: string): Filters {
  const p = new URLSearchParams(search);
  return {
    ...emptyFilters,
    prefecture: p.get("prefecture") ?? emptyFilters.prefecture,
    municipality: p.get("municipality") ?? "",
    category: p.get("category") ?? "",
    type: p.get("type") ?? "",
    keyword: p.get("keyword") ?? "",
    sort: p.get("sort") ?? "newest",
    recruitment: p.get("recruitment") ?? "public",
  };
}

export function activeFilterCount(f: Filters): number {
  return (["prefecture", "municipality", "category", "type", "occupancy", "keyword", "minPrice", "maxPrice", "minLand", "maxLand", "minBuilding", "floorPlan"].filter((k) => {
    const value = f[k as keyof Filters];
    return typeof value === "string" && value !== "" && value !== emptyFilters[k as keyof Filters];
  }).length);
}

export function applyFilters(properties: Property[], f: Filters, isPublic: (p: Property) => boolean): Property[] {
  const words = f.keyword.trim().toLocaleLowerCase();
  const rows = properties.filter((p) => {
    if (f.recruitment === "public" ? !isPublic(p) : false) return false;
    if (f.recruitment === "all" ? !p.status : false) return false;
    if (f.recruitment === "public" && !isPublic(p)) return false;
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
    if (words) {
      const haystack = [p.title, p.municipality, p.prefecture, p.floorPlan, p.condition, p.notes, p.propertyType, p.access, p.zoning].join(" ").toLocaleLowerCase();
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

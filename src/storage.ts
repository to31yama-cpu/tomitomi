import { SAMPLE_PROPERTIES, SELECTION_PRIORITY_LABELS, type Property, type SelectionPriority, type Inquiry, type Wish, type Report } from "./types";

const KEYS = {
  properties: "ib-properties-v2",
  inquiries: "ib-inquiries-v2",
  wishes: "ib-wishes-v2",
  reports: "ib-reports-v2",
  favorites: "ib-favorites-v2",
  searches: "ib-searches-v2",
  recent: "ib-recent-v2",
  skipped: "ib-skipped-v2",
  compare: "ib-compare-v2",
  draft: "ib-submit-draft-v2",
};

export const storageKeys = KEYS;

function readArray<T>(key: string): T[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value.filter((item) => item && typeof item === "object") as T[] : [];
  } catch { return []; }
}

export function loadProperties(): Property[] {
  try {
    const raw = localStorage.getItem(KEYS.properties);
    if (raw === null) return SAMPLE_PROPERTIES;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SAMPLE_PROPERTIES;
    const rows = parsed.filter((item): item is Record<string, unknown> => !!item && typeof item === "object" && typeof (item as Record<string, unknown>).id === "string" && typeof (item as Record<string, unknown>).title === "string");
    if (parsed.length > 0 && rows.length === 0) return SAMPLE_PROPERTIES;
    return rows.map((row) => {
      const sampleDefaults = row.isSample === true ? SAMPLE_PROPERTIES.find((property) => property.id === row.id) : undefined;
      const priority = String(row.selectionPriority ?? "");
      const legacyTakeover = String(row.category) === "paid-takeover";
      const legacyContribution = Number(row.price);
      return ({
      ...row,
      id: String(row.id), title: String(row.title),
      prefecture: typeof row.prefecture === "string" ? row.prefecture : "茨城県",
      municipality: typeof row.municipality === "string" ? row.municipality : "",
      category: legacyTakeover ? "bargain" : ["free", "bargain", "paid-transfer"].includes(String(row.category)) ? row.category : "bargain",
      listingRole: ["owner", "authorized-agent", "business"].includes(String(row.listingRole)) ? row.listingRole : "owner",
      price: legacyTakeover ? 0 : Number.isFinite(Number(row.price)) && Number(row.price) >= 0 ? Number(row.price) : 0,
      ownerContribution: Number.isFinite(Number(row.ownerContribution)) && Number(row.ownerContribution) >= 0 ? Number(row.ownerContribution) : legacyTakeover && Number.isFinite(legacyContribution) && legacyContribution >= 0 ? legacyContribution : sampleDefaults?.ownerContribution ?? 0,
      images: (() => { const saved = Array.isArray(row.images) ? row.images.filter((image): image is string => typeof image === "string").slice(0, 6) : []; return saved.length ? saved : sampleDefaults?.images ?? []; })(),
      availability: ["open", "paused", "closed"].includes(String(row.availability)) ? row.availability : "open",
      status: ["pending", "public", "hidden", "withdrawn"].includes(String(row.status)) ? row.status : "pending",
      propertyType: typeof row.propertyType === "string" ? row.propertyType : "その他",
      floorPlan: typeof row.floorPlan === "string" ? row.floorPlan : "",
      structure: typeof row.structure === "string" ? row.structure : "",
      builtYear: typeof row.builtYear === "string" ? row.builtYear : "",
      buildingArea: typeof row.buildingArea === "string" ? row.buildingArea : "",
      landArea: typeof row.landArea === "string" ? row.landArea : "",
      condition: typeof row.condition === "string" ? row.condition : "",
      occupancy: typeof row.occupancy === "string" ? row.occupancy : "",
      parking: typeof row.parking === "string" ? row.parking : "",
      utilities: typeof row.utilities === "string" ? row.utilities : "",
      access: typeof row.access === "string" ? row.access : "",
      repairs: typeof row.repairs === "string" ? row.repairs : "",
      notes: typeof row.notes === "string" ? row.notes : "",
      rights: typeof row.rights === "string" ? row.rights : "",
      disclosure: typeof row.disclosure === "string" ? row.disclosure : "",
      contactName: typeof row.contactName === "string" ? row.contactName : "",
      contactEmail: typeof row.contactEmail === "string" ? row.contactEmail : "",
      contactPhone: typeof row.contactPhone === "string" ? row.contactPhone : "",
      isSample: row.isSample === true,
      editCode: typeof row.editCode === "string" ? row.editCode : "",
      createdAt: typeof row.createdAt === "string" && !Number.isNaN(Date.parse(row.createdAt)) ? row.createdAt : new Date().toISOString(),
      views: Number.isFinite(Number(row.views)) && Number(row.views) >= 0 ? Number(row.views) : 0,
      handover: typeof row.handover === "string" ? row.handover : "相談",
      zoning: typeof row.zoning === "string" ? row.zoning : "",
      taxAmount: typeof row.taxAmount === "string" ? row.taxAmount : "",
      selectionPriority: Object.hasOwn(SELECTION_PRIORITY_LABELS, priority) ? priority as SelectionPriority : sampleDefaults?.selectionPriority ?? "any",
      preferredUse: typeof row.preferredUse === "string" ? row.preferredUse : sampleDefaults?.preferredUse ?? "",
    } as Property);
    });
  } catch { return SAMPLE_PROPERTIES; }
}
export const loadInquiries = (): Inquiry[] => readArray<Inquiry>(KEYS.inquiries);
export const loadWishes = (): Wish[] => readArray<Wish>(KEYS.wishes);
export const loadReports = (): Report[] => readArray<Report>(KEYS.reports);
export const loadFavorites = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(KEYS.favorites) || "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; } };
export const loadSearches = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(KEYS.searches) || "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.startsWith("?")) : []; } catch { return []; } };
export const loadRecent = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(KEYS.recent) || "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 12) : []; } catch { return []; } };
export const loadSkipped = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(KEYS.skipped) || "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []; } catch { return []; } };
export const loadCompare = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(KEYS.compare) || "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 3) : []; } catch { return []; } };
export const loadDraft = (): Record<string, unknown> | null => {
  try { const v: unknown = JSON.parse(localStorage.getItem(KEYS.draft) || "null"); return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null; } catch { return null; }
};
export const saveDraft = (value: unknown) => { try { localStorage.setItem(KEYS.draft, JSON.stringify(value)); } catch { /* full */ } };
export const clearDraft = () => { try { localStorage.removeItem(KEYS.draft); } catch { /* ignore */ } };


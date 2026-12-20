// ブラウザー内（localStorage）に保存するデータの読み書き。キー名はここだけで管理します。
import { migrateSavedSearches, type SavedSearch } from "../domain/savedSearch";
import { CATEGORIES, SELECTION_PRIORITY_LABELS } from "../domain/constants";
import { SAMPLE_PROPERTIES } from "../domain/samples";
import type { ChatMessage, Inquiry, Property, Report, SelectionPriority } from "../domain/types";

export const storageKeys = {
  properties: "ib-properties-v2",
  inquiries: "ib-inquiries-v2",
  reports: "ib-reports-v2",
  favorites: "ib-favorites-v2",
  searches: "ib-searches-v2",
  recent: "ib-recent-v2",
  skipped: "ib-skipped-v2",
  draft: "ib-submit-draft-v2",
  talks: "ib-talks-v1",
  clientId: "ib-client-id-v1",
} as const;
const KEYS = storageKeys;

export function read<T>(key: string, fallback: T): T {
  try { const value = localStorage.getItem(key); return value === null ? fallback : JSON.parse(value) as T; } catch { return fallback; }
}
export function persist(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage may be full */ } }

function readArray<T>(key: string): T[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value.filter((item) => item && typeof item === "object") as T[] : [];
  } catch { return []; }
}

/** 文字列の配列として保存された値を読み出す。条件に合わない要素は捨て、limit件までに切り詰める。 */
function readStringArray(key: string, accept: (value: string) => boolean = () => true, limit?: number): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    if (!Array.isArray(value)) return [];
    const rows = value.filter((x): x is string => typeof x === "string" && accept(x));
    return limit === undefined ? rows : rows.slice(0, limit);
  } catch { return []; }
}

/** サンプル物件で、常にコードの最新を使う項目 */
const SAMPLE_CONTENT_KEYS = ["images", "imageLabels", "buildingArea", "landArea", "builtYear", "floorPlan", "title", "description", "verifications"] as const;
const pickSampleContent = (sample: Property): Partial<Property> => Object.fromEntries(SAMPLE_CONTENT_KEYS.map((key) => [key, sample[key]])) as Partial<Property>;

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
      ...sampleDefaults,
      ...row,
      id: String(row.id), title: String(row.title),
      prefecture: typeof row.prefecture === "string" ? row.prefecture : "茨城県",
      municipality: typeof row.municipality === "string" ? row.municipality : "",
      category: legacyTakeover ? "owner-pays" : (CATEGORIES as string[]).includes(String(row.category)) ? row.category : "bargain",
      listingRole: ["owner", "authorized-agent", "business"].includes(String(row.listingRole)) ? row.listingRole : "owner",
      price: legacyTakeover ? 0 : Number.isFinite(Number(row.price)) && Number(row.price) >= 0 ? Number(row.price) : 0,
      ownerContribution: Number.isFinite(Number(row.ownerContribution)) && Number(row.ownerContribution) >= 0 ? Number(row.ownerContribution) : legacyTakeover && Number.isFinite(legacyContribution) && legacyContribution >= 0 ? legacyContribution : sampleDefaults?.ownerContribution ?? 0,
      images: (() => { const saved = Array.isArray(row.images) ? row.images.filter((image): image is string => typeof image === "string").slice(0, 20) : []; return saved.length ? saved : sampleDefaults?.images ?? []; })(),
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
      likes: Number.isFinite(Number(row.likes)) && Number(row.likes) >= 0 ? Number(row.likes) : sampleDefaults?.likes ?? 0,
      handover: typeof row.handover === "string" ? row.handover : "相談",
      zoning: typeof row.zoning === "string" ? row.zoning : "",
      taxAmount: typeof row.taxAmount === "string" ? row.taxAmount : "",
      selectionPriority: Object.hasOwn(SELECTION_PRIORITY_LABELS, priority) ? priority as SelectionPriority : sampleDefaults?.selectionPriority ?? "any",
      preferredUse: typeof row.preferredUse === "string" ? row.preferredUse : sampleDefaults?.preferredUse ?? "",
    } as Property);
    }).map((property) => property.category === "bargain" && property.price === 0 && property.ownerContribution > 0 ? { ...property, category: "owner-pays" as const } : property)
      // サンプル物件の中身（画像・広さ・築年など）はコードの最新を使う。以前このブラウザーに保存した古いサンプル（イラストの画像など）が残らないように
      .map((property) => { const latest = property.isSample ? SAMPLE_PROPERTIES.find((sample) => sample.id === property.id) : undefined; return latest ? { ...property, ...pickSampleContent(latest) } : property; })
      // 後から追加したサンプル（賃貸など）も、以前の保存データに足して表示する
      .concat(SAMPLE_PROPERTIES.filter((sample) => !rows.some((row) => row.id === sample.id)));
  } catch { return SAMPLE_PROPERTIES; }
}
export const loadInquiries = (): Inquiry[] => readArray<Inquiry>(KEYS.inquiries);
export const loadReports = (): Report[] => readArray<Report>(KEYS.reports);
export const loadFavorites = (): string[] => readStringArray(KEYS.favorites);
/** 保存した検索条件（古い形式の「URLだけの配列」も読み込んで新しい形に直す） */
export const loadSearches = (): SavedSearch[] => {
  try { return migrateSavedSearches(JSON.parse(localStorage.getItem(KEYS.searches) || "[]")); } catch { return []; }
};
export const loadRecent = (): string[] => readStringArray(KEYS.recent, undefined, 12);
export const loadSkipped = (): string[] => readStringArray(KEYS.skipped);
export const loadDraft = (): Record<string, unknown> | null => {
  try { const v: unknown = JSON.parse(localStorage.getItem(KEYS.draft) || "null"); return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null; } catch { return null; }
};
export const saveDraft = (value: unknown) => { try { localStorage.setItem(KEYS.draft, JSON.stringify(value)); } catch { /* full */ } };
export const clearDraft = () => { try { localStorage.removeItem(KEYS.draft); } catch { /* ignore */ } };


// ---- トーク（検討者側）：トークIDとトークコードはこのブラウザーにだけ保存する ----
export type SavedTalk = {
  talkId: string; talkCode: string; propertyId: string; propertyTitle: string; startedAt: string;
  /** 架空サンプル物件で試したデモのトーク（サーバーには送らない）。 */
  sample?: boolean; demoMessages?: ChatMessage[];
};

const LEGACY_CONTACT_PREFIX = "ib-contact-request-";

/** 保存済みのトーク一覧。旧方式（連絡先開示の申請）の記録もトークとして読み込む。 */
export function loadSavedTalks(): SavedTalk[] {
  const list = readArray<SavedTalk>(KEYS.talks).filter((talk) => typeof talk.talkId === "string" && typeof talk.talkCode === "string");
  try {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (!key?.startsWith(LEGACY_CONTACT_PREFIX)) continue;
      const legacy = read<{ requestId?: string; requestCode?: string; sample?: boolean } | null>(key, null);
      const propertyId = key.slice(LEGACY_CONTACT_PREFIX.length);
      if (legacy?.requestId && legacy.requestCode && !legacy.sample && !list.some((talk) => talk.talkId === legacy.requestId)) {
        list.push({ talkId: legacy.requestId, talkCode: legacy.requestCode, propertyId, propertyTitle: "", startedAt: "" });
      }
      localStorage.removeItem(key);
    }
  } catch { /* storage unavailable */ }
  return list;
}
export const saveSavedTalks = (talks: SavedTalk[]) => persist(KEYS.talks, talks);

/** いいねを数えるための、このブラウザーの匿名ID（個人を特定する情報は含まない）。 */
export function getClientId(): string {
  const saved = read<string>(KEYS.clientId, "");
  if (/^[A-Za-z0-9_-]{16,64}$/.test(saved)) return saved;
  const bytes = new Uint8Array(18);
  globalThis.crypto?.getRandomValues?.(bytes);
  const id = Array.from(bytes, (b) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[b % 64]).join("") || Math.random().toString(36).slice(2).padEnd(16, "0");
  persist(KEYS.clientId, id);
  return id;
}

import { SAMPLE_PROPERTIES, type Property, type Inquiry, type Wish, type Report } from "./types";

const KEYS = {
  properties: "ib-properties-v2",
  inquiries: "ib-inquiries-v2",
  wishes: "ib-wishes-v2",
  reports: "ib-reports-v2",
  favorites: "ib-favorites-v2",
  searches: "ib-searches-v2",
  recent: "ib-recent-v2",
  compare: "ib-compare-v2",
  draft: "ib-submit-draft-v2",
};

export const storageKeys = KEYS;

export function loadProperties(): Property[] {
  try {
    const raw = localStorage.getItem(KEYS.properties);
    if (raw === null) return SAMPLE_PROPERTIES;
    const parsed = JSON.parse(raw) as Property[];
    return Array.isArray(parsed) ? parsed : SAMPLE_PROPERTIES;
  } catch { return SAMPLE_PROPERTIES; }
}
export const loadInquiries = (): Inquiry[] => { try { return JSON.parse(localStorage.getItem(KEYS.inquiries) || "[]") as Inquiry[]; } catch { return []; } };
export const loadWishes = (): Wish[] => { try { return JSON.parse(localStorage.getItem(KEYS.wishes) || "[]") as Wish[]; } catch { return []; } };
export const loadReports = (): Report[] => { try { return JSON.parse(localStorage.getItem(KEYS.reports) || "[]") as Report[]; } catch { return []; } };
export const loadFavorites = (): string[] => { try { return JSON.parse(localStorage.getItem(KEYS.favorites) || "[]") as string[]; } catch { return []; } };
export const loadSearches = (): string[] => { try { return JSON.parse(localStorage.getItem(KEYS.searches) || "[]") as string[]; } catch { return []; } };
export const loadRecent = (): string[] => { try { return JSON.parse(localStorage.getItem(KEYS.recent) || "[]") as string[]; } catch { return []; } };
export const loadCompare = (): string[] => { try { return JSON.parse(localStorage.getItem(KEYS.compare) || "[]") as string[]; } catch { return []; } };
export const loadDraft = (): Record<string, unknown> | null => {
  try { const v = localStorage.getItem(KEYS.draft); return v ? JSON.parse(v) as Record<string, unknown> : null; } catch { return null; }
};
export const saveDraft = (value: unknown) => { try { localStorage.setItem(KEYS.draft, JSON.stringify(value)); } catch { /* full */ } };
export const clearDraft = () => { try { localStorage.removeItem(KEYS.draft); } catch { /* ignore */ } };

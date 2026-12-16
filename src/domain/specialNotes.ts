import definitions from "./specialNoteTags.json";

export type SpecialNoteGroup = "building" | "land" | "handover" | "use";
export type SpecialNoteTag = { id: string; label: string; group: SpecialNoteGroup; legacy: string[] };
export const SPECIAL_NOTE_GROUPS: { id: SpecialNoteGroup; label: string }[] = [
  { id: "building", label: "建物" }, { id: "land", label: "土地・権利" }, { id: "handover", label: "引き渡し" }, { id: "use", label: "向いている使い方" },
];

export const SPECIAL_NOTE_TAGS: readonly SpecialNoteTag[] = definitions as SpecialNoteTag[];
export const SPECIAL_NOTE_DISCLAIMER = "特記事項は掲載者の申告です。運営者は内容を確認していません。必ず現地・登記・役所等で要確認です。";

const byId = new Map(SPECIAL_NOTE_TAGS.map((tag) => [tag.id, tag]));
const byText = new Map(SPECIAL_NOTE_TAGS.flatMap((tag) => [[tag.label, tag.id], ...tag.legacy.map((word) => [word, tag.id] as [string, string])]));

export const isSpecialNoteTagId = (value: unknown): value is string => typeof value === "string" && byId.has(value);
export const specialNoteLabel = (id: string) => byId.get(id)?.label ?? "";

/** Accepts tag ids, labels, or the legacy "相続・私道" string and returns allowlisted ids in canonical order. */
export function normalizeSpecialNoteTags(tags: unknown, legacyText?: unknown): string[] {
  const found = new Set<string>();
  const take = (value: unknown) => {
    if (typeof value !== "string") return;
    const text = value.trim();
    const id = byId.has(text) ? text : byText.get(text);
    if (id) found.add(id);
  };
  if (Array.isArray(tags)) tags.forEach(take);
  if (found.size === 0 && typeof legacyText === "string") legacyText.split(/[・、,，/／\s]+/).forEach(take);
  return SPECIAL_NOTE_TAGS.map((tag) => tag.id).filter((id) => found.has(id));
}

export const specialNoteGroupOf = (id: string) => byId.get(id)?.group;
export const specialNoteLabels = (ids: string[]) => ids.map(specialNoteLabel).filter(Boolean);

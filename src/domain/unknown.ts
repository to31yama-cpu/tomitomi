/** 「わからない」と同じ意味の値（以前の「不明」「要確認」も含む）。掲載者が把握していない項目。 */
export const isUnknownValue = (value: string) => ["わからない", "分からない", "不明", "要確認"].includes(String(value || "").trim());

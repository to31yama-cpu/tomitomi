// 外部リンクの小さな線画アイコン。各サービスのロゴは使わず、用途がわかる一般的な形にする（サービス名は文字でも出す）。
const PATHS: Record<string, string> = {
  website: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z",
  instagram: "M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Zm5 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM16.8 7.2h.01",
  x: "M5 5l14 14M19 5L5 19",
  youtube: "M4 7.5c0-1.4 1.1-2.5 2.5-2.5h11C18.9 5 20 6.1 20 7.5v9c0 1.4-1.1 2.5-2.5 2.5h-11C5.1 19 4 17.9 4 16.5v-9ZM10 9v6l5-3-5-3Z",
  tiktok: "M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm10-2a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  facebook: "M8 21v-8H5.5V9.5H8V7.5C8 5 9.5 3.5 12 3.5h2.5V7H13c-.8 0-1.2.4-1.2 1.2v1.3h2.7L14 13h-2.2v8",
  line: "M21 11.5c0 4.1-4 7.5-9 7.5-1.1 0-2.1-.2-3.1-.5L4 20l1.4-3.6C4.5 15 4 13.3 4 11.5 4 7.4 8 4 12 4s9 3.4 9 7.5Z",
  linkedin: "M4 9h4v11H4zM6 4.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3ZM11 9h3.6v1.6c.6-1 1.8-1.8 3.4-1.8 2.6 0 3 1.8 3 4.2V20h-4v-6c0-1.3-.3-2.2-1.5-2.2S14 12.7 14 14v6h-3z",
  other: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
};
export function LinkIcon({ platform }: { platform: string }) {
  return <svg className="link-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[platform] || PATHS.other}/></svg>;
}

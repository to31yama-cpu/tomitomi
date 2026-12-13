/** 物件写真として表示してよい参照か（自サーバーのアップロード、または https の画像URL）。 */
export function isAllowedImageReference(image: string): boolean {
  if (/^\/api\/uploads\/[0-9a-f-]{36}\.(?:jpg|png|webp)$/.test(image)) return true;
  try { return new URL(image).protocol === "https:"; } catch { return false; }
}

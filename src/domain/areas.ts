// 仕様書 v0.4「地域別ページ」：/area/<都道府県>/<市区町村> の独立したURL。
// まずは茨城県の主な市町村をローマ字の短いURLにし、ほかの市区町村は日本語名のURLで開ける。
export type AreaLink = { prefecture: string; municipality: string; slug: string };
const PREF_SLUGS: Record<string, string> = { 茨城県: "ibaraki" };
/** 仕様書に挙がった茨城県の地域別ページ（順番もそのまま）。 */
export const FEATURED_AREAS: AreaLink[] = [
  ["つくば市", "tsukuba"], ["土浦市", "tsuchiura"], ["牛久市", "ushiku"], ["つくばみらい市", "tsukubamirai"],
  ["常総市", "joso"], ["下妻市", "shimotsuma"], ["筑西市", "chikusei"], ["石岡市", "ishioka"],
  ["水戸市", "mito"], ["笠間市", "kasama"], ["日立市", "hitachi"], ["常陸太田市", "hitachiota"],
].map(([municipality, slug]) => ({ prefecture: "茨城県", municipality, slug }));

export function areaPath(prefecture: string, municipality: string): string {
  const pref = PREF_SLUGS[prefecture];
  const featured = FEATURED_AREAS.find((area) => area.prefecture === prefecture && area.municipality === municipality);
  return featured && pref ? `/area/${pref}/${featured.slug}` : `/area/${encodeURIComponent(prefecture)}/${encodeURIComponent(municipality)}`;
}

/** URL から都道府県・市区町村を読み取る（ローマ字・日本語のどちらでも）。 */
export function areaFromPath(path: string): { prefecture: string; municipality: string } | null {
  const match = path.match(/^\/area\/([^/]+)\/([^/]+)\/?$/);
  if (!match) return null;
  let pref: string, city: string;
  try { pref = decodeURIComponent(match[1]); city = decodeURIComponent(match[2]); } catch { return null; }
  const prefecture = Object.entries(PREF_SLUGS).find(([, slug]) => slug === pref)?.[0] || pref;
  const featured = FEATURED_AREAS.find((area) => area.prefecture === prefecture && (area.slug === city || area.municipality === city));
  return { prefecture, municipality: featured?.municipality || city };
}

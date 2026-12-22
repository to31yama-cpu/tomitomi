/**
 * 架空サンプル物件の「イメージ画像（AI生成）」。public/samples/photos/ にある。
 * - 実在の物件の写真ではない。画面では必ず「イメージ画像」と表示し、実際の掲載写真と混同しないようにする。
 * - サンプル物件（isSample）にだけ使う。会員の掲載には使わない。
 * - どれも 4:3 にそろえてトリミングし、WebP にしてある（大：最大1200×900、小：480×360「-480.webp」）。
 *   作り直すときは docs/design/sample-images.md を参照。
 */
const DIR = "/samples/photos/";

/** 種類ごとの画像（同じ画像が並ばないよう、物件ごとに別のものを割り当てる） */
export const SAMPLE_PHOTOS = {
  house: ["house-1", "house-2", "house-3", "house-4", "house-5"],
  kominka: ["kominka-1", "kominka-2", "kominka-3", "kominka-4"],
  living: ["living-1", "living-2", "living-3", "living-4"],
  land: ["land-1", "land-2", "land-3", "land-4"],
} as const;

export const photo = (name: string) => `${DIR}${name}.webp`;

/** AI生成のイメージ画像か（「イメージ画像」の表示に使う） */
export const isAiSampleImage = (url: string | undefined) => Boolean(url && url.startsWith(DIR));

/** 一覧のサムネイル用の小さい画像（イメージ画像だけ。ほかはそのまま） */
export const thumbOf = (url: string) => isAiSampleImage(url) ? url.replace(/\.webp$/, "-480.webp") : url;

/** 画面幅に合わせて大小を選ばせる（イメージ画像だけ） */
export const srcSetOf = (url: string) => isAiSampleImage(url) ? `${thumbOf(url)} 480w, ${url} 1200w` : undefined;

/**
 * サンプル物件ごとの割り当て（1枚目＝一覧のサムネイル。1枚目は物件どうしで重ならない）。
 * 種類に合わせる：古民家・古い家 → kominka、戸建て・平屋 → house、土地が主 → land。2枚目以降は室内・土地。
 * 店舗の家（sample-9）は合う画像がないので、イラストのまま。
 */
export const SAMPLE_PHOTO_SETS: Record<string, string[]> = {
  "sample-19": ["house-1", "living-1"],
  "sample-1": ["house-2", "living-2", "land-1"],
  "sample-2": ["kominka-1", "living-3"],
  "sample-3": ["land-4", "land-3"],
  "sample-4": ["house-3", "living-4"],
  "sample-5": ["kominka-3", "land-2"],
  "sample-6": ["house-4", "living-1"],
  "sample-7": ["house-5", "living-3"],
  "sample-8": ["kominka-2", "living-4"],
  "sample-10": ["kominka-4", "living-2"],
  // 貸家の掲載例（賃貸版。売買のサンプルとは同時に出ない）
  "sample-12": ["house-5", "living-3"],
  "sample-21": ["house-1", "living-2", "land-1"],
  "sample-22": ["kominka-1", "living-3", "land-2"],
  "sample-23": ["house-4", "living-1"],
  "sample-24": ["house-3", "living-4"],
  "sample-26": ["kominka-3"],
  "sample-27": ["house-2", "living-1"],
  "sample-28": ["kominka-2", "living-4", "land-3"],
};

/** イメージ画像のラベル（写真の撮影場所の欄に出す） */
export const photoLabel = (name: string) => name.startsWith("living") ? "リビング・居室" : name.startsWith("land") ? "庭・駐車場・外構" : "外観";

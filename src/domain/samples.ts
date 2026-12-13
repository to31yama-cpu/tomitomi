// 動作確認用の架空サンプル物件。実在の物件ではありません。
import { normalizeSpecialNoteTags } from "./specialNotes";
import type { Category, Property } from "./types";

/** サンプルのいいね数（架空・物件ごとに固定）。 */
const sampleLikes = (id: string) => [...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 14 + 2;

export function sample(id: string, title: string, city: string, category: Category, price: number, floorPlan: string, landArea: string, createdAt: string, condition: string, notes: string, occupancy = "空き家", propType = "戸建て", specialNotes = "", ownerContribution = 0): Property {
  const specialNoteTags = normalizeSpecialNoteTags([], specialNotes);
  return {
    specialNoteTags,
    listingRole: "owner",
    id, title, prefecture: "茨城県", municipality: city, category, price, ownerContribution, propertyType: propType, floorPlan,
    structure: "木造", builtYear: "1980年頃", buildingArea: "86", landArea, condition, occupancy,
    parking: "敷地内あり（サンプル）", utilities: "設備状況は現地確認が必要（サンプル）", access: "最寄り駅から車で約15分（サンプル）",
    repairs: "専門家による点検を推奨", notes, rights: "サンプル情報。権利関係は未確認です。", disclosure: "サンプル情報。現地・法令・災害リスクを確認してください。",
    images: [1, 2, 3].map((n) => `https://picsum.photos/seed/iematch-${id}-${n}/900/620`), contactName: "サンプル掲載者", contactEmail: "", contactPhone: "", status: "public", availability: "open", isSample: true, editCode: "", createdAt, views: 20, likes: sampleLikes(id),
    handover: "相談", zoning: "無指定（サンプル）", taxAmount: "サンプルのため記載なし", selectionPriority: "reuse", preferredUse: "地域の暮らしや小規模事業での活用を希望（架空の条件）", specialNotes,
  };
}

export const SAMPLE_PROPERTIES: Property[] = [
  sample("sample-1", "里山の景色を楽しむ平屋", "笠間市", "free", 0, "4DK", "320", "2026-12-01T09:00:00.000Z", "長期空き家。水回りは要確認。", "菜園スペースあり。残置物の有無は現地でご確認ください。", "空き家", "戸建て", "相続・ライフライン"),
  sample("sample-2", "駅と商店街に近い古民家", "常陸太田市", "bargain", 1800000, "5DK", "245", "2026-11-27T08:00:00.000Z", "内装に経年劣化あり", "商店街まで歩いて行ける立地を想定した掲載例です。", "空き家", "古民家", "境界未確定・抵当権"),
  sample("sample-3", "広い敷地の古家付き土地", "石岡市", "paid-transfer", 3500000, "6DK", "680", "2026-11-20T08:00:00.000Z", "建物の一部に傷みあり", "広さを活かす使い方を想定したサンプルです。", "空き家", "戸建て", "相続・私道"),
  sample("sample-4", "海辺の町の小さな家", "北茨城市", "free", 0, "3DK", "150", "2026-11-18T08:00:00.000Z", "室内清掃・一部補修が必要", "海沿いの暮らしをイメージした架空サンプルです。", "空き家", "戸建て", "残置物あり・再建築不可"),
  sample("sample-5", "里道の先にある小さな農家住宅", "桜川市", "bargain", 500000, "4K", "410", "2026-11-14T08:00:00.000Z", "長期間使用されていません", "道幅・接道・ライフラインを必ず確認する想定のサンプルです。", "空き家", "戸建て", "農地・市街化調整区域・接道要確認"),
  sample("sample-6", "つくばの自然に囲まれた住宅", "つくば市", "paid-transfer", 6200000, "4LDK", "230", "2026-11-10T08:00:00.000Z", "入居前の点検を推奨", "郊外の暮らしをイメージした架空の掲載例です。", "空き家", "戸建て", "傾斜地"),
  sample("sample-7", "水戸市街まで車で15分の平屋", "水戸市", "bargain", 980000, "3DK", "185", "2026-11-05T08:00:00.000Z", "屋根・外壁の補修が想定される", "利便性重視の方を想定した架空サンプルです。"),
  sample("sample-8", "筑波山を望む北向きの古家", "取手市", "paid-transfer", 2400000, "5DK", "280", "2026-10-30T08:00:00.000Z", "浴室・キッチンの更新が前提", "関東方面からの移住を想定した架空サンプルです。"),
  sample("sample-9", "利根川沿いの古い商店仕様の家", "龍ケ崎市", "free", 0, "5DK", "260", "2026-10-25T08:00:00.000Z", "店舗部分の改修が必要", "商いの場としての再活用を想定した架空サンプルです。", "空き家", "店舗"),
  sample("sample-10", "費用負担つきで次の使い手を探す古民家", "常陸大宮市", "owner-pays", 0, "5DK", "285", "2026-10-18T08:00:00.000Z", "修繕の要確認箇所あり", "所有者が引取り費用を一部負担する想定の架空掲載例です。金額・条件はすべて架空です。", "空き家", "古民家", "残置物あり・相続・屋根", 250000),
];

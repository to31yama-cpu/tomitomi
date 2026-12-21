// 動作確認用の架空サンプル物件。実在の物件ではありません。
import { photo, photoLabel, SAMPLE_PHOTO_SETS } from "./sampleImages";
import { normalizeSpecialNoteTags } from "./specialNotes";
import type { Category, Property } from "./types";

/** サンプルのいいね数（架空・物件ごとに固定）。 */
const sampleLikes = (id: string) => [...id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 14 + 2;

/** サンプルごとに値を変えるための決まった数（同じ値の繰り返しを避け、比べて確かめられるようにする） */
const seedOf = (id: string) => [...id].reduce((sum, ch, i) => sum + ch.charCodeAt(0) * (i + 7), 0);
const roomsOf = (plan: string) => Number(plan.match(/\d/)?.[0] || 2);

export function sample(id: string, title: string, city: string, category: Category, price: number, floorPlan: string, landArea: string, createdAt: string, condition: string, notes: string, occupancy = "空き家", propType = "戸建て", specialNotes = "", ownerContribution = 0): Property {
  const specialNoteTags = normalizeSpecialNoteTags([], specialNotes);
  return {
    specialNoteTags,
    listingRole: "owner",
    id, title, prefecture: "茨城県", municipality: city, category, price, ownerContribution, propertyType: propType, floorPlan,
    structure: "木造", builtYear: `${1962 + seedOf(id) % 34}年頃`, buildingArea: String(roomsOf(floorPlan) * 17 + seedOf(id) % 23 + 18), landArea, condition, occupancy,
    parking: "敷地内あり（サンプル）", utilities: "設備状況は現地確認が必要（サンプル）", access: "最寄り駅から車で約15分（サンプル）",
    repairs: "専門家による点検を推奨", notes, rights: "サンプル情報。権利関係は未確認です。", disclosure: "サンプル情報。現地・法令・災害リスクを確認してください。",
    images: [1, 2, 3].map((n) => `/samples/${id}-${n}.svg`), contactName: "サンプル掲載者", contactEmail: "", contactPhone: "", status: "public", availability: "open", isSample: true, editCode: "", createdAt, views: 9 + seedOf(id) % 57, likes: sampleLikes(id),
    handover: "相談", zoning: "無指定（サンプル）", taxAmount: "サンプルのため記載なし", selectionPriority: "reuse", rebuild: "わからない", boundary: "わからない", roofLeak: "なし", preferredUse: "地域の暮らしや小規模事業での活用を希望（架空の条件）", specialNotes,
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

/** 賃貸・シェアハウス・短期・駐車場など（架空）。 */
function rentSample(id: string, title: string, prefecture: string, city: string, category: Category, rent: number, propType: string, floorPlan: string, area: string, createdAt: string,
  terms: { managementFee?: number; deposit?: number; keyMoney?: number; otherInitialCost?: number; walkMinutes?: number; features?: string[]; availableFrom?: string; contractTerm?: string; rentUnit?: string; access?: string; description?: string; business?: boolean; images?: boolean }): Property {
  const base = sample(id, title, city, category, rent, floorPlan, category === "space" ? area : "", createdAt, "", "", "空室", propType);
  return {
    ...base, prefecture, buildingArea: category === "space" ? "" : area, structure: category === "space" ? "" : base.structure, builtYear: category === "space" ? "" : base.builtYear,
    listingRole: terms.business ? "business" : "owner", occupancy: "空室", condition: "", notes: "", zoning: "", taxAmount: "", handover: "",
    access: terms.access ?? (terms.walkMinutes ? `最寄り駅から徒歩${terms.walkMinutes}分（サンプル）` : "最寄り駅から車で10分（サンプル）"),
    images: terms.images === false ? [1, 2].map((n) => `/samples/${id}-${n}.svg`) : base.images, rentUnit: terms.rentUnit ?? "月",
    managementFee: terms.managementFee ?? 0, deposit: terms.deposit ?? 0, keyMoney: terms.keyMoney ?? 0, otherInitialCost: terms.otherInitialCost ?? 0,
    walkMinutes: terms.walkMinutes, features: terms.features ?? [], availableFrom: terms.availableFrom ?? "即入居可", contractTerm: terms.contractTerm ?? "2年（更新料なし）",
    description: terms.description ?? "架空のサンプル掲載です。実在の物件ではありません。", preferredUse: "", rebuild: "", boundary: "", roofLeak: "",
  };
}

SAMPLE_PROPERTIES.push(
  rentSample("sample-11", "駅徒歩7分・敷金礼金0の1Kアパート", "東京都", "八王子市", "rent", 28000, "アパート", "1K", "18", "2026-12-12T09:00:00.000Z", { managementFee: 2000, otherInitialCost: 15000, walkMinutes: 7, features: ["no-guarantor", "immediate", "foreigner-ok"], description: "コンビニまで2分。初期費用は鍵交換と清掃費のみ（架空）。", business: true }),
  rentSample("sample-12", "ペット相談可・DIY可の平屋貸家", "福岡県", "北九州市", "rent", 45000, "戸建て", "3DK", "62", "2026-12-11T09:00:00.000Z", { deposit: 45000, walkMinutes: 18, features: ["pet-ok", "diy-ok", "senior-ok"], description: "庭付きの古い平屋。壁紙や床は自由に変えて構いません（架空）。" }),
  rentSample("sample-13", "家具家電付きシェアハウスの個室", "京都府", "京都市左京区", "share", 30000, "シェアハウス", "個室", "9", "2026-12-10T09:00:00.000Z", { managementFee: 8000, otherInitialCost: 20000, walkMinutes: 9, features: ["furnished", "wifi", "foreigner-ok", "women-only"], contractTerm: "3か月から", description: "共益費に水道光熱費・ネット代込み（架空）。", business: true }),
  rentSample("sample-14", "家賃1.5万円・2DKのアパート", "北海道", "旭川市", "rent", 15000, "アパート", "2DK", "40", "2026-12-08T09:00:00.000Z", { managementFee: 3000, deposit: 15000, keyMoney: 15000, walkMinutes: 22, features: ["welfare-ok", "senior-ok"], description: "冬は灯油ストーブ。除雪は入居者で分担（架空）。" }),
  rentSample("sample-15", "マンスリー・家具付きワンルーム", "宮城県", "仙台市青葉区", "short-term", 60000, "マンスリー", "1R", "20", "2026-12-07T09:00:00.000Z", { otherInitialCost: 11000, walkMinutes: 5, features: ["furnished", "wifi", "no-guarantor"], contractTerm: "1か月から", description: "光熱費込み。出張や仮住まいに（架空）。", business: true }),
  rentSample("sample-16", "月極駐車場・大型車OK", "千葉県", "木更津市", "space", 4000, "駐車場", "", "15", "2026-12-06T09:00:00.000Z", { features: ["large-vehicle", "anytime-access"], contractTerm: "1か月単位", access: "国道沿い（サンプル）", images: false, description: "未舗装・区画線なし（架空）。" }),
  rentSample("sample-17", "物置に使える小さな倉庫", "長野県", "松本市", "space", 10000, "倉庫", "", "20", "2026-12-04T09:00:00.000Z", { deposit: 10000, features: ["anytime-access"], contractTerm: "半年から", images: false, description: "電気なし。農機具や季節用品の保管に（架空）。" }),
  rentSample("sample-18", "初期費用ほぼゼロの2LDKマンション", "大阪府", "堺市堺区", "rent", 52000, "マンション", "2LDK", "48", "2026-12-03T09:00:00.000Z", { managementFee: 5000, walkMinutes: 12, features: ["free-rent", "pet-ok", "instrument-ok"], description: "フリーレント1か月。保証会社の加入が必要（架空）。", business: true }),
);

// サンプルの確認状況（架空）。いろいろな状態の見え方を確かめられるように。
const SAMPLE_VERIFICATIONS: Record<string, Property["verifications"]> = {
  "sample-1": { rebuild: { status: "ok", source: "expert", basis: "建築計画概要書（サンプル）", date: "2026-11-20", by: "宅建士（サンプル）" }, roadAccess: { status: "ok", source: "self", note: "南側4mの公道（サンプル）" }, water: { status: "ok", source: "self" }, sewer: { status: "investigating", source: "self", note: "浄化槽の状態を確認中（サンプル）" } },
  "sample-2": { rebuild: { status: "ng", source: "self", basis: "市役所で確認（サンプル）", date: "2026-10-02", by: "所有者本人（サンプル）", note: "接道2m未満" }, roadAccess: { status: "ng", source: "self" } },
  "sample-3": { rebuild: { status: "conditional", source: "self", basis: "市役所で確認（サンプル）", by: "所有者本人（サンプル）", note: "セットバック約0.5mが必要" }, water: { status: "ok", source: "self" }, sewer: { status: "ok", source: "self" } },
  "sample-7": { rebuild: { status: "ok", source: "self", basis: "所有者が役所で確認（サンプル）", by: "所有者本人（サンプル）" }, roadAccess: { status: "investigating", source: "self" } },
};
for (const property of SAMPLE_PROPERTIES) if (SAMPLE_VERIFICATIONS[property.id]) property.verifications = SAMPLE_VERIFICATIONS[property.id];

// 情報がすべてそろったサンプル（物件情報の充実度100%の見え方を確かめるため。架空）。
{
  const img = (name: string) => `/samples/sample-19-${name}.svg`;
  const photos: [string, string][] = [
    ["exterior-1", "外観"], ["exterior-2", "外観"], ["living-1", "リビング・居室"], ["living-2", "リビング・居室"], ["kitchen", "キッチン"], ["bath", "浴室"],
    ["washroom", "洗面所"], ["toilet", "トイレ"], ["room-1", "その他の室内"], ["room-2", "その他の室内"], ["damage", "損傷・劣化箇所"], ["yard", "庭・駐車場・外構"], ["plan", "間取り図"],
  ];
  const base = sample("sample-19", "情報がそろった庭付きの平屋（土浦市）", "土浦市", "paid-transfer", 4800000, "3LDK", "264", "2026-12-14T09:00:00.000Z", "", "", "空き家", "戸建て");
  SAMPLE_PROPERTIES.unshift({
    ...base,
    publicArea: "右籾",
    description: "土浦駅から車で10分ほどの住宅地にある平屋です（架空のサンプル）。南向きで日当たりがよく、庭で家庭菜園ができます。屋根は2018年に葺き替え済み。北側の外壁に小さなひびがあり、写真で載せています。",
    condition: "北側の外壁に小さなひびがあります（写真あり）。水回りはそのまま使えます。",
    buildingArea: "92", builtYear: "1988年", structure: "木造", floors: "平屋", rights: "土地・建物とも単独名義（架空）", registry: "相続登記済み（架空）",
    occupancy: "空き家", handover: "即時",
    roadWidth: "4m以上", roadDirection: "南", legalRestrictions: "特になし",
    buildingState: "一部修繕が必要", termite: "なし", roofLeak: "なし", electricity: "使える", gas: "プロパンガス", parking: "敷地内に2台（架空）", leftovers: "なし", repairHistory: "2018年に屋根を葺き替え",
    utilities: "公営水道・浄化槽", access: "土浦駅から車で約10分（架空）", zoning: "第一種低層住居専用地域（架空）", taxAmount: "",
    verifications: {
      rebuild: { status: "ok", source: "self", note: "南側4mの公道に6m接道（架空）" },
      roadAccess: { status: "ok", source: "self", note: "南側4mの公道（架空）" },
      water: { status: "ok", source: "self", note: "公営水道" }, sewer: { status: "ok", source: "self", note: "浄化槽" },
      roofLeak: { status: "ok", source: "self" }, boundary: { status: "ok", source: "self" },
    },
    images: photos.map(([name]) => img(name)),
    imageLabels: Object.fromEntries(photos.map(([name, label]) => [img(name), label])),
    specialNoteTags: ["for-diy"], selectionPriority: "reuse", preferredUse: "住まいとして、または週末の家庭菜園の拠点に（架空の条件）",
    rebuild: "", boundary: "", views: 34, likes: 9,
  });
}

// 架空サンプルの画像を「イメージ画像（AI生成）」にする（src/domain/sampleImages.ts）。
// sample-19 は、外観とリビングの1枚目だけを差し替え、ほかの場所（キッチン・浴室など）はイラストのまま残す。
for (const property of SAMPLE_PROPERTIES) {
  const set = SAMPLE_PHOTO_SETS[property.id];
  if (!set) continue;
  const photos = set.map(photo);
  const labels = Object.fromEntries(set.map((name) => [photo(name), photoLabel(name)]));
  if (property.id === "sample-19") {
    const rest = property.images.filter((url) => !/sample-19-(exterior-1|living-1)\.svg$/.test(url));
    property.images = [photos[0], ...rest.slice(0, 1), photos[1], ...rest.slice(1)];
    property.imageLabels = { ...(property.imageLabels || {}), ...labels };
  } else {
    property.images = photos; // イラストとイメージ画像を混ぜない
    property.imageLabels = labels;
  }
}

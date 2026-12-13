import { normalizeSpecialNoteTags } from "./specialNotes";

export type Category = "free" | "bargain" | "paid-transfer";
export type Status = "pending" | "public" | "hidden" | "withdrawn";
export type Availability = "open" | "paused" | "closed";
export const SELECTION_PRIORITY_LABELS = { reuse: "活用方法を重視", timing: "引渡し時期を重視", price: "希望金額を重視", other: "その他の条件を重視", any: "特に指定なし" } as const;
export type SelectionPriority = keyof typeof SELECTION_PRIORITY_LABELS;

export type Property = {
  id: string; title: string; prefecture: string; municipality: string; category: Category; price: number; ownerContribution: number;
  listingRole: "owner" | "authorized-agent" | "business";
  propertyType: string; floorPlan: string; structure: string; builtYear: string; buildingArea: string; landArea: string;
  condition: string; occupancy: string; parking: string; utilities: string; access: string; repairs: string; notes: string;
  rights: string; disclosure: string; images: string[]; contactName: string; contactEmail: string; contactPhone: string;
  status: Status; availability: Availability; isSample: boolean; editCode: string; createdAt: string; views: number;
  handover: string; zoning: string; taxAmount: string; selectionPriority: SelectionPriority; preferredUse: string;
  /** Allowlisted ids from specialNoteTags.json. Self-reported by the owner; always "要確認". */
  specialNoteTags: string[];
  /** Legacy display string (labels joined with "・"), kept for older clients and saved data. */
  specialNotes: string;
};

export type Inquiry = { id: string; propertyId: string; propertyTitle: string; name: string; email: string; phone: string; message: string; status: "new" | "in-progress" | "closed"; createdAt: string; kind: "property" | "wish-application" | "general" };
export type Wish = { id: string; name: string; email: string; phone: string; prefecture: string; municipality: string; category: string; budget: string; message: string; createdAt: string; status: "new" | "in-progress" | "closed" };
export type Report = { id: string; propertyId: string; reason: string; message: string; createdAt: string; handled: boolean };
export const CONTACT_PURPOSES = ["見学したい", "条件を聞きたい", "譲渡・購入を検討したい", "その他"] as const;
export const CONTACT_TIMINGS = ["できるだけ早く", "1か月以内", "時期は未定"] as const;
export type ContactRequestStatus = "pending" | "approved" | "declined";
export type ContactRequestInput = { name: string; email: string; phone: string; purpose: string; timing: string };
export type OwnerContactRequest = { id: string; propertyId: string; name: string; purpose: string; timing: string; status: ContactRequestStatus; createdAt: string; email?: string; phone?: string };
export type ContactRequestStatusResult = { status: ContactRequestStatus; propertyTitle: string; contact?: { name: string; email: string; phone: string } };
export type PropertyDraft = Omit<Property, "id" | "status" | "isSample" | "editCode" | "createdAt" | "views">;

export type Filters = {
  prefecture: string; municipality: string; category: string; type: string; occupancy: string;
  keyword: string; minPrice: string; maxPrice: string; minLand: string; maxLand: string;
  minBuilding: string; floorPlan: string; availability: string; sort: string;
  minBuiltYear: string; maxBuiltYear: string; postedWithin: string;
  /** Comma-separated allowlisted special-note tag ids; a listing must have every selected tag. */
  tags: string;
};

export const PREFECTURES = "北海道,青森県,岩手県,宮城県,秋田県,山形県,福島県,茨城県,栃木県,群馬県,埼玉県,千葉県,東京都,神奈川県,新潟県,富山県,石川県,福井県,山梨県,長野県,岐阜県,静岡県,愛知県,三重県,滋賀県,京都府,大阪府,兵庫県,奈良県,和歌山県,鳥取県,島根県,岡山県,広島県,山口県,徳島県,香川県,愛媛県,高知県,福岡県,佐賀県,長崎県,熊本県,大分県,宮崎県,鹿児島県,沖縄県".split(",");
export const LEGAL = "この試作サービスは物件情報の掲載表示と、双方の同意に基づく連絡先開示の動作確認を行います。サイト内メッセージはありません。連絡先開示が承認された場合に限り、申請者と掲載者の連絡先が互いに開示され、連絡は当事者間で直接行います。運営者は宅地建物取引業者ではなく、売買の媒介・代理・交渉・契約締結、権利確認、法的助言は行いません。";
export const SAMPLE_TEXT = "掲載例は動作確認用の架空サンプルです。実在の物件・価格・条件ではありません。";
export function isAllowedImageReference(image: string): boolean {
  if (/^\/api\/uploads\/[0-9a-f-]{36}\.(?:jpg|png|webp)$/.test(image)) return true;
  try { return new URL(image).protocol === "https:"; } catch { return false; }
}
export const CAT: Record<Category, string> = { free: "0円譲渡", bargain: "お手頃物件", "paid-transfer": "有償譲渡" };
export const DOC_CHECKLIST = [
  "登記情報が確認できる書類（登記事項証明書など）",
  "固定資産税・都市計画税の納税通知書または課税明細書",
  "測量図・図面・間取り図があればそれら",
  "権利関係（相続・共有）が分かる資料",
  "残置物の有無と処分の考え方のメモ",
];

export const makeId = () => (globalThis.crypto && "randomUUID" in globalThis.crypto ? globalThis.crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
export const now = () => new Date().toISOString();
export const money = (n: number) => n === 0 ? "0円" : new Intl.NumberFormat("ja-JP").format(n) + "円";

export function read<T>(key: string, fallback: T): T {
  try { const value = localStorage.getItem(key); return value === null ? fallback : JSON.parse(value) as T; } catch { return fallback; }
}
export function persist(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage may be full */ } }

export function sample(id: string, title: string, city: string, category: Category, price: number, floorPlan: string, landArea: string, createdAt: string, condition: string, notes: string, occupancy = "空き家", propType = "戸建て", specialNotes = "", ownerContribution = 0): Property {
  const specialNoteTags = normalizeSpecialNoteTags([], specialNotes);
  return {
    specialNoteTags,
    listingRole: "owner",
    id, title, prefecture: "茨城県", municipality: city, category, price, ownerContribution, propertyType: propType, floorPlan,
    structure: "木造", builtYear: "1980年頃", buildingArea: "86", landArea, condition, occupancy,
    parking: "敷地内あり（サンプル）", utilities: "設備状況は現地確認が必要（サンプル）", access: "最寄り駅から車で約15分（サンプル）",
    repairs: "専門家による点検を推奨", notes, rights: "サンプル情報。権利関係は未確認です。", disclosure: "サンプル情報。現地・法令・災害リスクを確認してください。",
    images: [1, 2, 3].map((n) => `https://picsum.photos/seed/iematch-${id}-${n}/900/620`), contactName: "サンプル掲載者", contactEmail: "", contactPhone: "", status: "public", availability: "open", isSample: true, editCode: "", createdAt, views: 20,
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
  sample("sample-10", "費用負担つきで次の使い手を探す古民家", "常陸大宮市", "bargain", 0, "5DK", "285", "2026-10-18T08:00:00.000Z", "修繕の要確認箇所あり", "所有者が引取り費用を一部負担する想定の架空掲載例です。金額・条件はすべて架空です。", "空き家", "古民家", "残置物あり・相続・屋根", 250000),
];


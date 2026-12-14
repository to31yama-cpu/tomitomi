// 物件掲載フォームの共通データ。通常入力・会話形式・簡単掲載の3方式すべてがこの下書きを読み書きするので、
// 途中で方式を切り替えても入力済みの内容が引き継がれます。
import { CAT, SELECTION_PRIORITY_LABELS, ZERO_PRICE_CATEGORIES } from "./constants";
import requirements from "./listingRequirements.json";
import { formatYen, parsePriceText, suggestDealCategory } from "./price";
import { normalizeSpecialNoteTags, specialNoteLabels } from "./specialNotes";
import type { Category } from "./types";

export type PosterType = "general" | "company";
export type EntryMethod = "form" | "chat" | "quick" | "url" | "csv";

export type ListingDraft = {
  posterType: PosterType | ""; entryMethod: EntryMethod | "";
  title: string; prefecture: string; municipality: string; listingRole: string;
  /** 希望価格の自由入力（例：「100万円」「0円」）。送信時に数値へ変換する。 */
  priceText: string;
  /** 所有者が負担する引取り費用・撤去費用など（自由入力・任意）。売買価格とは別に管理する。 */
  ownerContributionText: string;
  /** 掲載者が確定した区分。空なら補助判定の結果を使う。 */
  category: Category | "";
  propertyType: string; floorPlan: string; structure: string; builtYear: string; buildingArea: string; landArea: string;
  condition: string; occupancy: string; parking: string; utilities: string; access: string; repairs: string; notes: string;
  rights: string; disclosure: string; handover: string; availability: string; zoning: string; taxAmount: string;
  selectionPriority: string; preferredUse: string; specialNoteTags: string[]; images: string[];
  contactName: string; contactEmail: string; contactPhone: string; consent: boolean;
  /** 仕様書 v0.2 の項目（detailAddress は非公開） */
  description: string; buildingState: string; gas: string; boundary: string; leftovers: string; registry: string;
  roofLeak: string; termite: string; rebuild: string; inheritanceRegistration: string; detailAddress: string;
  /** 会話形式で聞いた「この物件のいいところ」。紹介文の下書きに使う（サーバーには送らない） */
  appeal: string;
  /** URL・資料から取り込んだときの取り込み元（運営者だけが見る） */
  importSource: string;
  /** 不動産ID（13桁-4桁。非公開・重複確認用） */
  realEstateId: string;
};

export const EMPTY_DRAFT: ListingDraft = {
  posterType: "", entryMethod: "",
  title: "", prefecture: "茨城県", municipality: "", listingRole: "owner", priceText: "", ownerContributionText: "", category: "",
  propertyType: "戸建て", floorPlan: "", structure: "", builtYear: "", buildingArea: "", landArea: "", condition: "", occupancy: "空き家",
  parking: "", utilities: "", access: "", repairs: "", notes: "", rights: "", disclosure: "", handover: "相談", availability: "open",
  zoning: "", taxAmount: "", selectionPriority: "any", preferredUse: "", specialNoteTags: [], images: [],
  contactName: "", contactEmail: "", contactPhone: "", consent: false,
  description: "", buildingState: "", gas: "", boundary: "", leftovers: "", registry: "",
  roofLeak: "", termite: "", rebuild: "", inheritanceRegistration: "", detailAddress: "",
  appeal: "", importSource: "", realEstateId: "",
};

const str = (value: unknown, fallback = "") => typeof value === "string" ? value : typeof value === "number" ? String(value) : fallback;

/** 保存済みの下書き（旧形式を含む）を現在の形にそろえる。 */
export function normalizeDraft(saved: Record<string, unknown> | null): ListingDraft {
  const s = saved || {};
  const draft = { ...EMPTY_DRAFT } as Record<string, unknown>;
  for (const key of Object.keys(EMPTY_DRAFT)) {
    const fallback = (EMPTY_DRAFT as Record<string, unknown>)[key];
    if (typeof fallback === "string") draft[key] = str(s[key], fallback);
  }
  // 旧フォームは数値の price / ownerContribution と区分 category を持っていた
  const legacyTakeover = s.category === "paid-takeover";
  // 旧フォームは初期値が「0円譲渡・0円」だったので、0円は入力済みとみなさず空欄から始める
  if (!s.priceText && typeof s.price === "number" && s.price > 0 && !legacyTakeover) draft.priceText = formatYen(s.price);
  if (!s.ownerContributionText && typeof s.ownerContribution === "number" && s.ownerContribution > 0) draft.ownerContributionText = formatYen(s.ownerContribution);
  if (legacyTakeover && typeof s.price === "number" && !s.ownerContribution) draft.ownerContributionText = formatYen(s.price);
  const category = legacyTakeover ? "owner-pays" : str(s.category);
  draft.category = category in CAT ? category : "";
  draft.posterType = s.posterType === "general" || s.posterType === "company" ? s.posterType : "";
  draft.entryMethod = s.entryMethod === "form" || s.entryMethod === "chat" || s.entryMethod === "quick" || s.entryMethod === "url" || s.entryMethod === "csv" ? s.entryMethod : "";
  draft.specialNoteTags = normalizeSpecialNoteTags(s.specialNoteTags);
  draft.images = Array.isArray(s.images) ? s.images.filter((x): x is string => typeof x === "string").slice(0, 6) : [];
  draft.consent = s.consent === true;
  return draft as ListingDraft;
}

export const priceOf = (draft: ListingDraft) => parsePriceText(draft.priceText);
/** 売却価格が0円のときだけ引取り費用を入力できる。0円以外なら引取り費用はないものとして扱う。 */
export const canEnterContribution = (draft: ListingDraft) => priceOf(draft) === 0;
export const contributionOf = (draft: ListingDraft) => canEnterContribution(draft) && draft.ownerContributionText.trim() ? parsePriceText(draft.ownerContributionText) : 0;
export const dealSuggestionOf = (draft: ListingDraft) => suggestDealCategory(priceOf(draft), contributionOf(draft));
/** 掲載者が選んだ区分、未選択なら補助判定の区分。 */
export const categoryOf = (draft: ListingDraft): Category | "" => draft.category || dealSuggestionOf(draft)?.category || "";

/** タイトル未入力なら「笠間市の戸建て」のように自動で付ける。 */
export const titleOf = (draft: ListingDraft) => draft.title.trim() || `${draft.municipality.trim() || draft.prefecture}の${draft.propertyType || "物件"}`;

type Requirement = { key: string; label: string };

function hasValue(draft: ListingDraft, key: string): boolean {
  if (key === "price") return priceOf(draft) !== null;
  if (key === "contact") return Boolean(draft.contactPhone.trim() || draft.contactEmail.trim());
  if (key === "area") return Boolean(draft.landArea.trim() || draft.buildingArea.trim());
  if (key === "images") return draft.images.length > 0;
  if (key === "descriptionOrImages") return Boolean(draft.description?.trim()) || draft.images.length > 0;
  const value = (draft as Record<string, unknown>)[key];
  return typeof value === "string" ? Boolean(value.trim()) : Boolean(value);
}
const missing = (draft: ListingDraft, list: Requirement[]) => list.filter((item) => !hasValue(draft, item.key)).map((item) => item.label);

/** 仮掲載に必要で、まだ入っていない項目。 */
export const missingForProvisional = (draft: ListingDraft) => missing(draft, requirements.provisional);
/** 本公開までに入れてほしい項目（仮掲載のあとで追加できる）。 */
export const missingForPublic = (draft: ListingDraft) => missing(draft, requirements.public);
/** 入れると見つけてもらいやすくなる推奨項目（入力不足項目の提案）。 */
export const missingRecommended = (draft: ListingDraft) => missing(draft, requirements.recommended.filter((item) => !requirements.public.some((required) => required.key === item.key)));

export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

/** 仮掲載として送れるかを確認し、問題があれば最初の1件のメッセージを返す。 */
export function validateDraftForSubmit(draft: ListingDraft): string {
  if (!draft.municipality.trim()) return "物件の市区町村を入力してください。";
  if (!draft.propertyType) return "物件種別を選んでください。";
  if (priceOf(draft) === null) return "希望価格を「100万円」「0円」のように入力してください。";
  if (canEnterContribution(draft) && draft.ownerContributionText.trim() && parsePriceText(draft.ownerContributionText) === null) return "引取り費用などは「50万円」のように入力してください。";
  if (draft.contactEmail.trim() && !isEmail(draft.contactEmail.trim())) return "メールアドレスの形式を確認してください。";
  if (!categoryOf(draft)) return "取引条件の区分を選んでください。";
  return "";
}

/** サーバーへ送る形（数値の価格・確定した区分・自動タイトル）に変換する。 */
export function toSubmission(draft: ListingDraft): Record<string, unknown> {
  const { posterType, priceText, ownerContributionText, consent, appeal, ...rest } = draft;
  void appeal;
  const category = categoryOf(draft) || "bargain";
  const price = ZERO_PRICE_CATEGORIES.includes(category) ? 0 : priceOf(draft) ?? 0;
  return {
    ...rest,
    title: titleOf(draft),
    category,
    price,
    ownerContribution: contributionOf(draft) ?? 0,
    entryMethod: draft.entryMethod || "form",
    images: draft.images.map((x) => x.trim()).filter(Boolean).slice(0, 20),
  };
}

const LISTING_ROLE_LABELS: Record<string, string> = { owner: "所有者本人", "authorized-agent": "所有者の許可を得た掲載代行", business: "不動産会社・法人" };
export const listingRoleLabel = (role: string) => LISTING_ROLE_LABELS[role] || role;

/** 内容確認に並べる項目（順番どおりに表示）。 */
export const CONFIRM_ROWS: { label: string; value: (draft: ListingDraft) => string }[] = [
  { label: "物件タイトル", value: (d) => titleOf(d) + (d.title.trim() ? "" : "（自動）") },
  { label: "所在地", value: (d) => `${d.prefecture}${d.municipality}` },
  { label: "物件種別", value: (d) => d.propertyType },
  { label: "希望価格", value: (d) => { const p = priceOf(d); return p === null ? d.priceText || "未入力" : formatYen(p); } },
  { label: "引取り費用など（所有者負担）", value: (d) => { if (!canEnterContribution(d)) return ""; const c = contributionOf(d); return c ? formatYen(c) : "なし"; } },
  { label: "掲載者の立場", value: (d) => listingRoleLabel(d.listingRole) },
  { label: "物件説明", value: (d) => d.description },
  { label: "詳細住所（非公開）", value: (d) => d.detailAddress },
  { label: "取り込み元（非公開）", value: (d) => d.importSource },
  { label: "建物の状態", value: (d) => d.buildingState },
  { label: "間取り", value: (d) => d.floorPlan }, { label: "構造", value: (d) => d.structure }, { label: "築年", value: (d) => d.builtYear },
  { label: "建物面積（㎡）", value: (d) => d.buildingArea }, { label: "土地面積（㎡）", value: (d) => d.landArea },
  { label: "建物・土地の状態", value: (d) => d.condition }, { label: "現況", value: (d) => d.occupancy },
  { label: "引渡し", value: (d) => d.handover }, { label: "用途地域", value: (d) => d.zoning }, { label: "税額の目安", value: (d) => d.taxAmount },
  { label: "駐車場", value: (d) => d.parking }, { label: "設備・ライフライン", value: (d) => d.utilities }, { label: "交通・アクセス", value: (d) => d.access },
  { label: "修繕の目安", value: (d) => d.repairs }, { label: "権利に関する情報", value: (d) => d.rights }, { label: "告知事項", value: (d) => d.disclosure },
  { label: "ガス", value: (d) => d.gas }, { label: "境界確定", value: (d) => d.boundary }, { label: "残置物", value: (d) => d.leftovers },
  { label: "登記情報", value: (d) => d.registry }, { label: "雨漏り", value: (d) => d.roofLeak }, { label: "シロアリ被害", value: (d) => d.termite },
  { label: "再建築", value: (d) => d.rebuild }, { label: "相続登記", value: (d) => d.inheritanceRegistration },
  { label: "その他の条件", value: (d) => d.notes },
  { label: "条件で重視すること", value: (d) => SELECTION_PRIORITY_LABELS[d.selectionPriority as keyof typeof SELECTION_PRIORITY_LABELS] || "特に指定なし" },
  { label: "希望する活用方法", value: (d) => d.preferredUse },
  { label: "特記事項（掲載者申告・要確認）", value: (d) => specialNoteLabels(normalizeSpecialNoteTags(d.specialNoteTags)).join(" / ") },
  { label: "写真", value: (d) => d.images.length ? `${d.images.length}枚` : "なし（あとから追加できます）" },
  { label: "お名前・会社名", value: (d) => d.contactName }, { label: "電話番号", value: (d) => d.contactPhone }, { label: "メールアドレス", value: (d) => d.contactEmail },
];

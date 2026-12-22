// 物件掲載フォームの共通データ。通常入力・会話形式・簡単掲載の3方式すべてがこの下書きを読み書きするので、
// 途中で方式を切り替えても入力済みの内容が引き継がれます。
import { answeredTags } from "./conditionFields";
import { CAT, SALE_ONLY, SELECTION_PRIORITY_LABELS, ZERO_PRICE_CATEGORIES } from "./constants";
import { FEATURES, featureLabel, kindOf } from "./rent";
import requirements from "./listingRequirements.json";
import { formatYen, parsePriceText, suggestDealCategory } from "./price";
import { normalizeSpecialNoteTags, specialNoteLabels } from "./specialNotes";
import type { Category, Property } from "./types";
import { ACTIVE_GROUPS, ONLY_GROUP, RENT_HOME_TYPES, RENT_ONLY_MODE } from "./scope";
import { isLeaseType, leaseLabel, leaseProblem, needsLease } from "./lease";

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
  floors: string; floorTilt: string; exteriorWall: string; roofCondition: string; plumbing: string; repairNeed: string; roadAccess: string;
  publicArea: string; detailTown: string; detailChome: string; detailBanchi: string; detailBuilding: string;
  roadWidth: string; roadDirection: string; setback: string; legalRestrictions: string; repairHistory: string; electricity: string;
  removalCostNote: string; otherCostNote: string; imageLabels: Record<string, string>;
  verifications: NonNullable<Property["verifications"]>;
  /** 会話形式で聞いた「この物件のいいところ」。紹介文の下書きに使う（サーバーには送らない） */
  appeal: string;
  /** URL・資料から取り込んだときの取り込み元（運営者だけが見る） */
  importSource: string;
  /** 不動産ID（13桁-4桁。非公開・重複確認用） */
  realEstateId: string;
  /** 何を載せるか：sale=売る・譲る / rent=賃貸 / share=シェアハウス / short-term=短期賃貸 / space=土地・駐車場・倉庫を貸す */
  listingGroup: "" | "sale" | "rent" | "share" | "short-term" | "space";
  /** 賃貸の条件（金額は「3万円」「1か月」のように自由入力。送信時に円へ直す） */
  managementFeeText: string; depositText: string; keyMoneyText: string; otherInitialCostText: string; initialCostNote: string;
  availableFrom: string; contractTerm: string; rentUnit: string; walkMinutesText: string;
  /** 契約の種類（fixed=定期借家／ordinary=普通借家）と、再契約・修繕の分担・DIYの扱い */
  leaseType: string; recontract: string; repairTerms: string; diyNote: string;
  /** こだわり条件（listingKinds.json の features の id） */
  features: string[];
};

export const EMPTY_DRAFT: ListingDraft = {
  posterType: "", entryMethod: "",
  title: "", prefecture: "", municipality: "", listingRole: "owner", priceText: "", ownerContributionText: "", category: "",
  propertyType: "戸建て", floorPlan: "", structure: "", builtYear: "", buildingArea: "", landArea: "", condition: "", occupancy: "空き家",
  parking: "", utilities: "", access: "", repairs: "", notes: "", rights: "", disclosure: "", handover: "相談", availability: "open",
  zoning: "", taxAmount: "", selectionPriority: "any", preferredUse: "", specialNoteTags: [], images: [],
  contactName: "", contactEmail: "", contactPhone: "", consent: false,
  description: "", buildingState: "", gas: "", boundary: "", leftovers: "", registry: "",
  roofLeak: "", termite: "", rebuild: "", inheritanceRegistration: "", detailAddress: "",
  floors: "", floorTilt: "", exteriorWall: "", roofCondition: "", plumbing: "", repairNeed: "", roadAccess: "",
  publicArea: "", detailTown: "", detailChome: "", detailBanchi: "", detailBuilding: "",
  roadWidth: "", roadDirection: "", setback: "", legalRestrictions: "", repairHistory: "", electricity: "",
  removalCostNote: "", otherCostNote: "", imageLabels: {}, verifications: {},
  appeal: "", importSource: "", realEstateId: "",
  // 扱う種類が1つだけのとき（いまは売買・譲渡だけ）は、最初から選んだ状態にする
  listingGroup: ACTIVE_GROUPS.length === 1 ? ACTIVE_GROUPS[0] as ListingDraft["listingGroup"] : "", managementFeeText: "", depositText: "", keyMoneyText: "", otherInitialCostText: "", initialCostNote: "",
  availableFrom: "", contractTerm: "", rentUnit: "月", walkMinutesText: "", features: [],
  leaseType: "", recontract: "", repairTerms: "", diyNote: "",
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
  draft.listingGroup = ["sale", "rent", "share", "short-term", "space"].includes(str(s.listingGroup)) ? s.listingGroup as ListingDraft["listingGroup"] : EMPTY_DRAFT.listingGroup;
  draft.leaseType = isLeaseType(s.leaseType) ? s.leaseType : "";
  draft.features = Array.isArray(s.features) ? s.features.filter((x): x is string => typeof x === "string" && FEATURES.some((f) => f.id === x)) : [];
  draft.images = Array.isArray(s.images) ? s.images.filter((x): x is string => typeof x === "string").slice(0, 20) : [];
  draft.imageLabels = s.imageLabels && typeof s.imageLabels === "object" && !Array.isArray(s.imageLabels) ? Object.fromEntries(Object.entries(s.imageLabels as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string")) : {};
  draft.verifications = s.verifications && typeof s.verifications === "object" && !Array.isArray(s.verifications) ? s.verifications as ListingDraft["verifications"] : {};
  draft.consent = s.consent === true;
  return draft as ListingDraft;
}

/**
 * いま扱っていない種類の下書き（売買の版で書きかけたものなど）を、扱っている種類にそろえる。
 * 売買価格を家賃として読まないよう、金額は消す。
 */
export function draftForScope(draft: ListingDraft): ListingDraft {
  if (!ONLY_GROUP || !draft.listingGroup || draft.listingGroup === ONLY_GROUP) return draft;
  return { ...draft, listingGroup: ONLY_GROUP as ListingDraft["listingGroup"], category: "", priceText: "", ownerContributionText: "" };
}

export const priceOf = (draft: ListingDraft) => parsePriceText(draft.priceText);
/** 賃貸・シェアハウス・短期賃貸・貸地/駐車場/倉庫の掲載か。 */
export const isRentDraft = (draft: Pick<ListingDraft, "listingGroup">) => Boolean(draft.listingGroup) && draft.listingGroup !== "sale";
/**
 * 賃貸の金額の入力を円に直す。「3万円」「30000」に加えて「1か月」「1ヶ月分」（家賃の何か月分）も読む。
 * 空欄は0円。読めなければ null。
 */
export function rentMoneyOf(text: string, rent: number | null): number | null {
  const value = String(text || "").normalize("NFKC").trim();
  if (!value || /^(なし|無し|無|0|ゼロ|不要)$/.test(value)) return 0;
  const months = value.match(/^(\d+(?:\.\d+)?)\s*(か月|ヶ月|ケ月|カ月|ヵ月|ヶ月分|か月分|ヵ月分)$/);
  if (months) return rent === null ? null : Math.round(Number(months[1]) * rent);
  return parsePriceText(value);
}
/** 売却価格が0円のときだけ引取り費用を入力できる。0円以外なら引取り費用はないものとして扱う（賃貸では入力しない）。 */
export const canEnterContribution = (draft: ListingDraft) => !isRentDraft(draft) && priceOf(draft) === 0;
export const contributionOf = (draft: ListingDraft) => canEnterContribution(draft) && draft.ownerContributionText.trim() ? parsePriceText(draft.ownerContributionText) : 0;
export const dealSuggestionOf = (draft: ListingDraft) => suggestDealCategory(priceOf(draft), contributionOf(draft));
/** 掲載者が選んだ区分、未選択なら補助判定の区分。賃貸系は選んだ種類がそのまま区分になる。 */
export const categoryOf = (draft: ListingDraft): Category | "" => isRentDraft(draft) ? draft.listingGroup as Category
  : (draft.category && SALE_ONLY.includes(draft.category) ? draft.category : "") || dealSuggestionOf(draft)?.category || "";

/** タイトル未入力なら「笠間市の戸建て」のように自動で付ける。 */
export const titleOf = (draft: ListingDraft) => draft.title.trim() || `${draft.municipality.trim() || draft.prefecture}の${draft.propertyType || "物件"}`;

type Requirement = { key: string; label: string };

function hasValue(draft: ListingDraft, key: string): boolean {
  if (key === "price") return priceOf(draft) !== null;
  if (key === "leaseType") return !needsLease(draft.listingGroup) || isLeaseType(draft.leaseType);
  if (key === "contractTerm") return !needsLease(draft.listingGroup) || draft.leaseType !== "fixed" || Boolean(draft.contractTerm.trim());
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
  if (!draft.prefecture.trim()) return "物件の都道府県を選んでください。";
  if (!draft.municipality.trim()) return "物件の市区町村を入力してください。";
  if (publicAreaProblem(draft.publicArea)) return publicAreaProblem(draft.publicArea);
  if (!draft.propertyType) return "物件種別を選んでください。";
  if (RENT_ONLY_MODE && isRentDraft(draft) && !RENT_HOME_TYPES.includes(draft.propertyType)) return `この掲示板で扱うのは一戸建ての空き家です（アパート・マンションの部屋は載せられません）。物件種別を${RENT_HOME_TYPES.join("・")}から選んでください。`;
  if (priceOf(draft) === null) return isRentDraft(draft) ? "家賃・賃料を「3万円」のように入力してください。" : "希望価格を「100万円」「0円」のように入力してください。";
  if (isRentDraft(draft)) {
    const rent = priceOf(draft);
    for (const [key, label] of [["managementFeeText", "共益費・管理費"], ["depositText", "敷金"], ["keyMoneyText", "礼金"], ["otherInitialCostText", "その他の初期費用"]] as const) {
      if (rentMoneyOf(draft[key], rent) === null) return `${label}は「3万円」「1か月」のように入力してください。`;
    }
    const lease = leaseProblem(draft.listingGroup, draft.leaseType, draft.contractTerm);
    if (lease) return lease;
  }
  if (canEnterContribution(draft) && draft.ownerContributionText.trim() && parsePriceText(draft.ownerContributionText) === null) return "引取り費用などは「50万円」のように入力してください。";
  if (draft.contactEmail.trim() && !isEmail(draft.contactEmail.trim())) return "メールアドレスの形式を確認してください。";
  if (!categoryOf(draft)) return "取引条件の区分を選んでください。";
  return "";
}

/** サーバーへ送る形（数値の価格・確定した区分・自動タイトル）に変換する。 */
export function toSubmission(draft: ListingDraft): Record<string, unknown> {
  const { posterType, priceText, ownerContributionText, consent, appeal, listingGroup, managementFeeText, depositText, keyMoneyText, otherInitialCostText, walkMinutesText, ...rest } = draft;
  void appeal; void listingGroup;
  const category = categoryOf(draft) || "paid-transfer";
  const price = ZERO_PRICE_CATEGORIES.includes(category) ? 0 : priceOf(draft) ?? 0;
  const rent = isRentDraft(draft);
  const money = (text: string) => rent ? rentMoneyOf(text, price) ?? 0 : 0;
  const walk = Number(String(walkMinutesText || "").normalize("NFKC").match(/\d{1,3}/)?.[0] || 0);
  return {
    ...rest,
    managementFee: money(managementFeeText), deposit: money(depositText), keyMoney: money(keyMoneyText), otherInitialCost: money(otherInitialCostText),
    walkMinutes: walk,
    features: draft.features.filter((id) => FEATURES.some((f) => f.id === id && f.for.includes(category))),
    title: titleOf(draft),
    category,
    price,
    ownerContribution: rent ? 0 : contributionOf(draft) ?? 0,
    entryMethod: draft.entryMethod || "form",
    images: draft.images.map((x) => x.trim()).filter(Boolean).slice(0, 20),
    imageLabels: Object.fromEntries(Object.entries(draft.imageLabels || {}).filter(([url, label]) => label && draft.images.includes(url))),
  };
}

const moneyRow = (d: ListingDraft, text: string) => { const v = rentMoneyOf(text, priceOf(d)); return v === null ? text : v === 0 ? "なし" : formatYen(v); };

const LISTING_ROLE_LABELS: Record<string, string> = { owner: "所有者本人", "authorized-agent": "所有者の許可を得た掲載代行", business: "不動産会社・法人" };
export const listingRoleLabel = (role: string) => LISTING_ROLE_LABELS[role] || role;

/** 内容確認に並べる項目（順番どおりに表示）。 */
export const CONFIRM_ROWS: { label: string; value: (draft: ListingDraft) => string }[] = [
  { label: "物件タイトル", value: (d) => titleOf(d) + (d.title.trim() ? "" : "（自動）") },
  { label: "所在地", value: (d) => `${d.prefecture}${d.municipality}` },
  { label: "物件種別", value: (d) => d.propertyType },
  { label: "載せるもの", value: (d) => isRentDraft(d) ? kindOf(d.listingGroup)?.label || "" : "売る・譲る" },
  { label: "希望価格", value: (d) => { if (isRentDraft(d)) return ""; const p = priceOf(d); return p === null ? d.priceText || "未入力" : formatYen(p); } },
  { label: "家賃・賃料", value: (d) => { if (!isRentDraft(d)) return ""; const p = priceOf(d); return p === null ? d.priceText || "未入力" : `${formatYen(p)}/${d.rentUnit || "月"}`; } },
  { label: "共益費・管理費", value: (d) => isRentDraft(d) ? moneyRow(d, d.managementFeeText) : "" },
  { label: "敷金", value: (d) => isRentDraft(d) ? moneyRow(d, d.depositText) : "" },
  { label: "礼金", value: (d) => isRentDraft(d) ? moneyRow(d, d.keyMoneyText) : "" },
  { label: "その他の初期費用", value: (d) => isRentDraft(d) ? moneyRow(d, d.otherInitialCostText) + (d.initialCostNote ? `（${d.initialCostNote}）` : "") : "" },
  { label: "入居可能時期", value: (d) => isRentDraft(d) ? d.availableFrom : "" },
  { label: "契約の種類", value: (d) => needsLease(d.listingGroup) ? leaseLabel(d.leaseType) || "未選択" : "" },
  { label: "契約期間", value: (d) => isRentDraft(d) ? d.contractTerm : "" },
  { label: "再契約の考え方", value: (d) => isRentDraft(d) && d.leaseType === "fixed" ? d.recontract : "" },
  { label: "修繕の分担", value: (d) => isRentDraft(d) ? d.repairTerms : "" },
  { label: "DIYの範囲・退去時の扱い", value: (d) => isRentDraft(d) ? d.diyNote : "" },
  { label: "こだわり条件", value: (d) => d.features.map(featureLabel).filter(Boolean).join("・") },
  { label: "引取り費用など（所有者負担）", value: (d) => { if (!canEnterContribution(d)) return ""; const c = contributionOf(d); return c ? formatYen(c) : "なし"; } },
  { label: "掲載者の立場", value: (d) => listingRoleLabel(d.listingRole) },
  { label: "物件説明", value: (d) => d.description },
  { label: "公開する地域", value: (d) => [d.prefecture, d.municipality, d.publicArea].filter(Boolean).join(" ") },
  { label: "詳しい住所（非公開）", value: (d) => [d.detailTown, d.detailChome, d.detailBanchi, d.detailBuilding].filter(Boolean).join(" ") || d.detailAddress },
  { label: "取り込み元（非公開）", value: (d) => d.importSource },
  { label: "建物の状態", value: (d) => d.buildingState },
  { label: "間取り", value: (d) => d.floorPlan }, { label: "構造", value: (d) => d.structure }, { label: "築年", value: (d) => d.builtYear },
  { label: "建物面積（㎡）", value: (d) => d.buildingArea }, { label: "土地面積（㎡）", value: (d) => d.landArea },
  { label: "建物・土地の状態", value: (d) => d.condition }, { label: "現況", value: (d) => d.occupancy },
  { label: "引渡し", value: (d) => isRentDraft(d) ? "" : d.handover }, { label: "用途地域", value: (d) => d.zoning },
  { label: "駐車場", value: (d) => d.parking }, { label: "設備・ライフライン", value: (d) => d.utilities }, { label: "交通・アクセス", value: (d) => d.access },
  { label: "修繕の目安", value: (d) => d.repairs }, { label: "権利に関する情報", value: (d) => d.rights }, { label: "告知事項", value: (d) => d.disclosure },
  { label: "ガス", value: (d) => d.gas }, { label: "境界確定", value: (d) => d.boundary }, { label: "残置物", value: (d) => d.leftovers },
  { label: "登記情報", value: (d) => d.registry }, { label: "雨漏り", value: (d) => d.roofLeak }, { label: "シロアリ被害", value: (d) => d.termite },
  { label: "再建築", value: (d) => d.rebuild }, { label: "相続登記", value: (d) => d.inheritanceRegistration },
  { label: "階数", value: (d) => d.floors }, { label: "床の傾き", value: (d) => d.floorTilt }, { label: "外壁の劣化", value: (d) => d.exteriorWall },
  { label: "屋根の劣化", value: (d) => d.roofCondition }, { label: "水回りの状態", value: (d) => d.plumbing }, { label: "修繕の必要性", value: (d) => d.repairNeed },
  { label: "接道状況", value: (d) => d.roadAccess }, { label: "残置物の撤去費用", value: (d) => d.removalCostNote }, { label: "その他の条件付き費用", value: (d) => d.otherCostNote },
  { label: "写真の撮影場所", value: (d) => Object.values(d.imageLabels || {}).filter(Boolean).join("・") },
  { label: "その他の条件", value: (d) => d.notes },
  { label: "条件で重視すること", value: (d) => SELECTION_PRIORITY_LABELS[d.selectionPriority as keyof typeof SELECTION_PRIORITY_LABELS] || "特に指定なし" },
  { label: "希望する活用方法", value: (d) => d.preferredUse },
  { label: "問題点・特徴タグ（掲載者申告・要確認）", value: (d) => specialNoteLabels(normalizeSpecialNoteTags([...d.specialNoteTags, ...answeredTags(d as unknown as Record<string, unknown>)])).join(" / ") },
  { label: "写真", value: (d) => d.images.length ? `${d.images.length}枚` : "なし（あとから追加できます）" },
  { label: "お名前・会社名", value: (d) => d.contactName }, { label: "電話番号", value: (d) => d.contactPhone }, { label: "メールアドレス", value: (d) => d.contactEmail },
];

/**
 * 掲載済みの物件から、新しい投稿の下書きを作る（同じ建物の別の部屋などを続けて載せるとき用）。
 * 写真・部屋ごとに違う番号（不動産ID）・非公開の詳しい住所は引き継がない。タイトルには「（コピー）」を付け、
 * そのままでは二重投稿として止まるので、部屋番号などを書き換えてから送ってもらう。
 */
export function draftFromProperty(p: Property, posterType: PosterType): ListingDraft {
  const yen = (value?: number) => value && value > 0 ? formatYen(value) : "なし";
  const rent = ["rent", "share", "short-term", "space"].includes(p.category);
  const text = (value: unknown) => typeof value === "string" ? value : "";
  return normalizeDraft({
    ...EMPTY_DRAFT,
    posterType, entryMethod: "form", listingRole: p.listingRole || (posterType === "company" ? "business" : "owner"),
    title: `${p.title}（コピー）`.slice(0, 80), prefecture: p.prefecture, municipality: p.municipality,
    listingGroup: rent ? p.category as ListingDraft["listingGroup"] : "sale", category: rent ? "" : p.category,
    priceText: formatYen(p.price || 0), ownerContributionText: !rent && p.ownerContribution > 0 ? formatYen(p.ownerContribution) : "",
    propertyType: p.propertyType, floorPlan: p.floorPlan, structure: p.structure, builtYear: p.builtYear, buildingArea: p.buildingArea, landArea: p.landArea,
    condition: p.condition, occupancy: p.occupancy, parking: p.parking, utilities: p.utilities, access: p.access, repairs: p.repairs, notes: p.notes,
    rights: p.rights, disclosure: p.disclosure, handover: p.handover, zoning: p.zoning, taxAmount: p.taxAmount,
    selectionPriority: p.selectionPriority, preferredUse: p.preferredUse, specialNoteTags: p.specialNoteTags || [], images: [],
    description: text(p.description), buildingState: text(p.buildingState), gas: text(p.gas), boundary: text(p.boundary), leftovers: text(p.leftovers),
    registry: text(p.registry), floors: text(p.floors), floorTilt: text(p.floorTilt), exteriorWall: text(p.exteriorWall), roofCondition: text(p.roofCondition), plumbing: text(p.plumbing), repairNeed: text(p.repairNeed), roadAccess: text(p.roadAccess), publicArea: text(p.publicArea), detailTown: text(p.detailTown), detailChome: text(p.detailChome), detailBanchi: text(p.detailBanchi), detailBuilding: text(p.detailBuilding), roadWidth: text(p.roadWidth), roadDirection: text(p.roadDirection), setback: text(p.setback), legalRestrictions: text(p.legalRestrictions), repairHistory: text(p.repairHistory), electricity: text(p.electricity), removalCostNote: text(p.removalCostNote), otherCostNote: text(p.otherCostNote), imageLabels: { ...(p.imageLabels || {}) }, verifications: { ...(p.verifications || {}) }, roofLeak: text(p.roofLeak), termite: text(p.termite), rebuild: text(p.rebuild), inheritanceRegistration: text(p.inheritanceRegistration),
    managementFeeText: rent ? yen(p.managementFee) : "", depositText: rent ? yen(p.deposit) : "", keyMoneyText: rent ? yen(p.keyMoney) : "", otherInitialCostText: rent ? yen(p.otherInitialCost) : "",
    initialCostNote: p.initialCostNote || "", availableFrom: p.availableFrom || "", contractTerm: p.contractTerm || "", leaseType: p.leaseType || "", recontract: p.recontract || "", repairTerms: p.repairTerms || "", diyNote: p.diyNote || "", rentUnit: p.rentUnit || "月",
    walkMinutesText: p.walkMinutes ? String(p.walkMinutes) : "", features: p.features || [],
  });
}

/** 公開用の地域に番地などの数字が入っていないか（入っていればエラー文）。 */
export const publicAreaProblem = (value: string) => /[0-9０-９]|丁目|番地|番|号/.test(value || "") ? "公開する地域は「森の里」のように町名・エリア名までにしてください。丁目・番地は下の「詳しい住所（非公開）」へ。" : "";

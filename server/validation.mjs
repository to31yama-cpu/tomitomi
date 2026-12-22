// 利用者から送られてきた値を、保存してよい形に整える・検査する処理。
import specialNoteDefinitions from "../src/domain/specialNoteTags.json" with { type: "json" };
import listingRequirements from "../src/domain/listingRequirements.json" with { type: "json" };
import { allowedAvailability, allowedCategories, allowedLeaseTypes, allowedListingRoles, allowedSelectionPriorities, featureIds, rentCategories, uploadedImagePattern, zeroPriceCategories } from "./config.mjs";
import { httpError } from "./http.mjs";

export const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

/**
 * 文字列以外は空文字にし、制御文字と文字の向きを入れ替える特殊文字（なりすまし表示に使われる）を除いて、
 * 前後の空白を削り、上限文字数で切る。
 */
export function cleanText(value, limit = 1000) {
  if (typeof value !== "string") return "";
  return value.normalize("NFC").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/g, "").trim().slice(0, limit);
}

/** 写真は最大6枚。自サーバーのアップロード画像か https のURLだけを残す。 */
/** 1物件の写真の上限（src/components/ImageUploadField.tsx の MAX_PHOTOS と合わせる） */
export const MAX_PHOTOS = 20;

export function cleanImages(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.slice(0, MAX_PHOTOS).map((image) => cleanText(image, 2000)).filter((image) => {
    // 同じ写真（同じURL）は1回だけ
    if (seen.has(image)) return false;
    seen.add(image);
    if (uploadedImagePattern.test(image)) return true;
    try { return new URL(image).protocol === "https:"; } catch { return false; }
  });
}

const specialNoteIds = specialNoteDefinitions.map((tag) => tag.id);
const specialNoteById = new Map(specialNoteDefinitions.map((tag) => [tag.id, tag]));
const specialNoteByText = new Map(specialNoteDefinitions.flatMap((tag) => [[tag.label, tag.id], ...tag.legacy.map((word) => [word, tag.id])]));

// Lenient: used for stored records written before tags existed (legacy "相続・私道" strings).
export function normalizeSpecialNoteTags(tags, legacyText) {
  const found = new Set();
  const take = (value) => {
    if (typeof value !== "string") return;
    const text = value.trim();
    const id = specialNoteById.has(text) ? text : specialNoteByText.get(text);
    if (id) found.add(id);
  };
  if (Array.isArray(tags)) tags.forEach(take);
  if (found.size === 0 && typeof legacyText === "string") legacyText.split(/[・、,，/／\s]+/).forEach(take);
  return specialNoteIds.filter((id) => found.has(id));
}

// Strict: used for new input from owners. Unknown values are rejected rather than silently dropped.
export function validateSpecialNoteTags(value) {
  if (!Array.isArray(value) || value.length > specialNoteIds.length || value.some((tag) => typeof tag !== "string" || !specialNoteById.has(tag))) {
    throw httpError("特記事項は一覧から選択してください。", 400);
  }
  return specialNoteIds.filter((id) => value.includes(id));
}

const specialNotesText = (ids) => ids.map((id) => specialNoteById.get(id).label).join("・");

/** 保存済みの物件を、古い形式（paid-takeover、引取り費用つきの bargain など）も含めて現在の形にそろえる。 */
export function withSpecialNotes(property) {
  const specialNoteTags = normalizeSpecialNoteTags(property.specialNoteTags, property.specialNotes);
  const legacyTakeover = property.category === "paid-takeover";
  const contributionValue = Number(property.ownerContribution);
  const ownerContribution = Number.isFinite(contributionValue) && contributionValue >= 0 && property.ownerContribution !== undefined
    ? contributionValue
    : legacyTakeover && Number.isFinite(Number(property.price)) && Number(property.price) >= 0 ? Number(property.price) : 0;
  const price = legacyTakeover ? 0 : property.price;
  // 区分を4つに分ける前は「0円＋所有者が費用負担」も bargain だった
  const category = legacyTakeover || (property.category === "bargain" && Number(price) === 0 && ownerContribution > 0) ? "owner-pays" : property.category;
  return { ...property, category, price, ownerContribution, specialNoteTags, specialNotes: specialNotesText(specialNoteTags) };
}

/** 掲載の入力方法（通常入力・会話形式・簡単掲載・将来の取り込み）。 */
const ENTRY_METHODS = new Set(["form", "chat", "quick", "import", "url", "csv"]);

/** 本公開までに必要な項目のうち、入っていないものの名前（src/domain/listingRequirements.json と共通）。 */
export function missingForPublic(property) {
  const has = (key) => key === "area" ? Boolean(property.landArea || property.buildingArea)
    : key === "descriptionOrImages" ? Boolean(String(property.description ?? "").trim()) || (Array.isArray(property.images) && property.images.length > 0)
    : Boolean(String(property[key] ?? "").trim());
  return listingRequirements.public.filter((item) => !has(item.key)).map((item) => item.label);
}

/** 物件の各テキスト項目と上限文字数。 */
const PROPERTY_TEXT_FIELDS = [
  ["title", 120], ["prefecture", 20], ["municipality", 80], ["propertyType", 60], ["floorPlan", 60],
  ["structure", 100], ["builtYear", 60], ["buildingArea", 40], ["landArea", 40], ["condition", 4000],
  ["occupancy", 50], ["parking", 500], ["utilities", 800], ["access", 800], ["repairs", 1500],
  ["notes", 3000], ["rights", 1000], ["disclosure", 1500], ["contactName", 120], ["contactEmail", 254],
  ["contactPhone", 60], ["handover", 100], ["zoning", 300], ["taxAmount", 100], ["preferredUse", 1000],
  // 仕様書 v0.2 の詳細情報
  ["description", 4000], ["gas", 300], ["boundary", 300], ["leftovers", 300], ["registry", 500],
  ["roofLeak", 100], ["termite", 100], ["rebuild", 100], ["inheritanceRegistration", 100], ["buildingState", 60],
  // 仕様書 v0.4 の状態・接道・階数と、価格とは別の費用（掲載者申告）
  ["floors", 60], ["floorTilt", 100], ["exteriorWall", 100], ["roofCondition", 100], ["plumbing", 100], ["repairNeed", 100], ["roadAccess", 200],
  ["removalCostNote", 300], ["otherCostNote", 500],
  ["roadWidth", 60], ["roadDirection", 60], ["setback", 100], ["legalRestrictions", 300], ["repairHistory", 500], ["electricity", 60],
  // 町名・番地などの詳細住所（非公開。掲載者・運営者だけが見られる）
  ["detailAddress", 200], ["detailTown", 60], ["detailChome", 20], ["detailBanchi", 40], ["detailBuilding", 80],
  // 公開用の地域（町名・エリア名まで。番地は入れない）
  ["publicArea", 40],
  // 取り込み元のURL（非公開。運営者が権利や重複を確認するため）
  ["importSource", 500],
  // 不動産ID（国土交通省のルール：不動産番号13桁-特定コード4桁）。重複掲載の確認に使う（非公開）
  ["realEstateId", 20],
  // 賃貸の条件
  ["rentUnit", 4], ["initialCostNote", 300], ["availableFrom", 60], ["contractTerm", 100],
  // 契約の種類と、再契約・修繕の分担・DIYの扱い（掲載者の予定）
  ["leaseType", 20], ["recontract", 200], ["repairTerms", 300], ["diyNote", 500],
];

/** 賃貸の金額の項目（円・0以上の整数）と、駅徒歩（分）。 */
const RENT_NUMBER_FIELDS = ["managementFee", "deposit", "keyMoney", "otherInitialCost", "walkMinutes"];
const wholeNumber = (value) => { const v = Math.round(Number(value)); return Number.isFinite(v) && v >= 0 && v < 1e10 ? v : 0; };

/** 一般公開しない項目（詳細住所・掲載者のアカウントや審査の記録）。 */
/** 一般公開しない項目 */
const PRIVATE_FIELDS = ["detailAddress", "detailTown", "detailChome", "detailBanchi", "detailBuilding", "importSource", "realEstateId", "liveEdit", "ownerUserId", "reviewHistory", "reminders", "likedBy", "editCodeHash", "editCodeSalt", "editCodeAlgorithm", "contactName", "contactEmail", "contactPhone"];

/** 掲載者が送った物件情報を検査し、保存用の値を作る。existing があれば未指定の項目はそれを引き継ぐ。 */
/** 確認状況の項目と状態。src/domain/verification.ts と合わせる。 */
export const VERIFY_KEYS = ["rebuild", "roadAccess", "water", "sewer", "roofLeak", "boundary"];
const VERIFY_STATUSES = new Set(["ok", "conditional", "ng", "unconfirmed", "investigating"]);
/** 「条件付きで可」（セットバックなど）を選べる項目 */
const CONDITIONAL_KEYS = new Set(["rebuild", "roadAccess"]);
const cleanVerifyEntry = (raw) => {
  if (!raw || typeof raw !== "object" || !VERIFY_STATUSES.has(raw.status)) return null;
  const date = typeof raw.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : "";
  return { status: raw.status, basis: cleanText(raw.basis, 200), date, by: cleanText(raw.by, 60), note: cleanText(raw.note, 300) };
};
const sameVerify = (a, b) => a && b && ["status", "basis", "date", "by", "note"].every((key) => (a[key] || "") === (b[key] || ""));
/**
 * 掲載者から届いた確認状況。掲載者は「専門家が確認」を付けられない（運営者だけ）。
 * 専門家の確認済みの項目は、掲載者が内容を変えたときだけ「掲載者の申告」に戻る。
 */
export function cleanVerifications(value, existing = {}) {
  const result = {};
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  for (const key of VERIFY_KEYS) {
    const entry = cleanVerifyEntry(source[key]);
    const before = existing?.[key];
    if (!entry || (entry.status === "conditional" && !CONDITIONAL_KEYS.has(key))) continue;
    if (entry.status === "unconfirmed" && !entry.basis && !entry.date && !entry.by && !entry.note) continue;
    result[key] = { ...entry, source: before?.source === "expert" && sameVerify(before, entry) && !SELF_ONLY_VERIFY_KEYS.includes(key) ? "expert" : "self" };
  }
  return result;
}
/** 回答の項目のうち、運営者が根拠を確認して「確認済み」にできるもの。回答が変わると確認済みは外れる。 */
export const ANSWER_VERIFY_KEYS = ["termite", "buildingState"];
/** 運営者の「確認済み」を付けない項目（再建築は掲載者の申告だけ） */
export const SELF_ONLY_VERIFY_KEYS = ["rebuild"];
/** 運営者が登録する専門家の確認。 */
export function expertVerification(raw) {
  const entry = cleanVerifyEntry(raw);
  return entry ? { ...entry, source: "expert" } : null;
}

export function propertyInput(input, existing = {}, { hasAccount = false } = {}) {
  const source = input && typeof input === "object" ? input : {};
  const rawCategory = cleanText(source.category ?? existing.category, 30);
  const legacyTakeover = rawCategory === "paid-takeover";
  const category = legacyTakeover ? "owner-pays" : rawCategory;
  const listingRole = cleanText(source.listingRole ?? existing.listingRole ?? "owner", 30);
  const price = zeroPriceCategories.has(category) ? 0 : Number(source.price ?? existing.price);
  // 引取り・撤去費用（所有者負担）は売買価格とは別の項目。売却価格が0円のときだけ持てる
  const requestedContribution = legacyTakeover
    ? Number(source.ownerContribution ?? source.price ?? existing.ownerContribution ?? existing.price)
    : Number(source.ownerContribution ?? existing.ownerContribution ?? 0);
  const ownerContribution = price === 0 && !rentCategories.has(category) ? requestedContribution : 0;
  const email = cleanText(source.contactEmail ?? existing.contactEmail, 254);
  if (!allowedCategories.has(category)) throw httpError("掲載区分を選択してください。", 400);
  if (!allowedListingRoles.has(listingRole)) throw httpError("掲載者の立場を選択してください。", 400);
  if (!Number.isFinite(price) || price < 0) throw httpError(rentCategories.has(category) ? "家賃を確認してください。" : "希望価格を確認してください。", 400);
  if (!Number.isFinite(ownerContribution) || ownerContribution < 0) throw httpError("所有者の費用負担額を確認してください。", 400);
  if (email && !isEmail(email)) throw httpError("メールアドレスの形式を確認してください。", 400);
  if (!cleanText(source.title ?? existing.title, 120)) throw httpError("物件タイトルを入力してください。", 400);
  if (!cleanText(source.prefecture ?? existing.prefecture, 20) || !cleanText(source.municipality ?? existing.municipality, 80)) throw httpError("所在地を入力してください。", 400);
  // 会員の掲載は、連絡先をアカウントから使うので入力は任意（旧方式の掲載は必須）
  if (!hasAccount && !existing.ownerUserId) {
    if (!cleanText(source.contactName ?? existing.contactName, 120)) throw httpError("掲載者のお名前・会社名を入力してください。", 400);
    if (!cleanText(source.contactPhone ?? existing.contactPhone, 60) && !email) throw httpError("掲載者の連絡先として電話番号かメールアドレスを入力してください。", 400);
  }
  const result = {};
  for (const [key, limit] of PROPERTY_TEXT_FIELDS) result[key] = cleanText(source[key] ?? existing[key] ?? "", limit);
  // 公開用の地域に番地・号などの数字を入れない（詳細住所は別の欄に入れる）
  if (/[0-9０-９]|丁目|番地|番|号/.test(result.publicArea)) throw httpError("公開する地域は「森の里」のように町名・エリア名までにしてください。丁目・番地は「詳しい住所（非公開）」に入れてください。", 400);
  result.category = category;
  result.listingRole = listingRole;
  result.price = Math.round(price);
  result.ownerContribution = ownerContribution;
  // 賃貸の条件は賃貸の種類のときだけ持つ。こだわり条件は一覧にあるものだけ
  const rent = rentCategories.has(category);
  for (const key of RENT_NUMBER_FIELDS) result[key] = key === "walkMinutes" || rent ? wholeNumber(source[key] ?? existing[key] ?? 0) : 0;
  if (result.walkMinutes > 600) result.walkMinutes = 0;
  if (!rent) { result.rentUnit = ""; result.initialCostNote = ""; result.contractTerm = ""; }
  else if (!["月", "週", "日", "年"].includes(result.rentUnit)) result.rentUnit = "月";
  // 家を貸す掲載は、定期借家か普通借家かを必ず選ぶ。定期借家は契約期間も必要（どちらの契約に当たるかの判断はしない）
  if (category === "rent") {
    if (!allowedLeaseTypes.has(result.leaseType)) throw httpError("契約の種類（定期借家・普通借家）を選んでください。", 400);
    if (result.leaseType === "fixed" && !result.contractTerm) throw httpError("定期借家のときは、契約期間を入力してください。", 400);
    if (result.leaseType !== "fixed") result.recontract = "";
  } else { result.leaseType = ""; result.recontract = ""; result.repairTerms = ""; result.diyNote = ""; }
  const features = Array.isArray(source.features ?? existing.features) ? (source.features ?? existing.features) : [];
  result.features = featureIds.filter((id) => features.includes(id));
  result.images = cleanImages(source.images ?? existing.images);
  result.verifications = source.verifications !== undefined ? cleanVerifications(source.verifications, existing.verifications) : Object.fromEntries(Object.entries(existing.verifications || {}).filter(([key]) => VERIFY_KEYS.includes(key)));
  // 運営者が確認した回答は、回答が同じあいだだけ残す（掲載者は付けられない）
  for (const key of ANSWER_VERIFY_KEYS) {
    const before = existing.verifications?.[key];
    if (before?.source === "expert" && before.answer === result[key]) result.verifications[key] = before;
  }
  // 写真ごとの撮影箇所（掲載されている写真のぶんだけ、短い言葉で）
  const labels = source.imageLabels ?? existing.imageLabels;
  result.imageLabels = labels && typeof labels === "object" && !Array.isArray(labels)
    ? Object.fromEntries(Object.entries(labels).filter(([url, label]) => result.images.includes(url) && typeof label === "string" && label.trim()).map(([url, label]) => [url, cleanText(label, 20)]))
    : {};
  result.availability = allowedAvailability.has(source.availability) ? source.availability : (existing.availability || "open");
  const selectionPriority = cleanText(source.selectionPriority ?? existing.selectionPriority ?? "any", 20);
  result.selectionPriority = allowedSelectionPriorities.has(selectionPriority) ? selectionPriority : "any";
  result.specialNoteTags = source.specialNoteTags !== undefined
    ? validateSpecialNoteTags(source.specialNoteTags)
    : normalizeSpecialNoteTags(existing.specialNoteTags, typeof source.specialNotes === "string" ? source.specialNotes : existing.specialNotes);
  result.specialNotes = specialNotesText(result.specialNoteTags);
  const entryMethod = cleanText(source.entryMethod ?? existing.entryMethod ?? "form", 20);
  result.entryMethod = ENTRY_METHODS.has(entryMethod) ? entryMethod : "form";
  result.listingStage = missingForPublic(result).length ? "provisional" : "full";
  return result;
}

/** 掲載期限を過ぎた「掲載中」は「掲載休止中」として扱う。 */
export function effectiveStatus(property, now = Date.now()) {
  if (property.status === "public" && property.expiresAt && Date.parse(property.expiresAt) <= now) return "expired";
  return property.status === "withdrawn" ? "closed" : property.status;
}

/** 一覧に出す状態（掲載中・掲載休止中・成約済み）。 */
export const LISTED_STATUSES = new Set(["public", "expired", "sold"]);

/**
 * 一般公開用。連絡先・詳細住所・審査の記録などを外す。
 * 掲載休止中・成約済みは一覧用の最小限の情報だけ（成約済みは写真も出さない）。
 */
export function publicProperty(property, badges = []) {
  const normalized = withSpecialNotes(property);
  const status = effectiveStatus(normalized);
  const likes = Array.isArray(property.likedBy) ? property.likedBy.length : 0;
  const base = Object.fromEntries(Object.entries(normalized).filter(([key]) => !PRIVATE_FIELDS.includes(key)));
  const view = { ...base, status, views: Number(base.views) || 0, likes, ownerBadges: badges, contactName: "", contactEmail: "", contactPhone: "", editCode: "" };
  if (status === "expired" || status === "sold") {
    const { id, title, prefecture, municipality, price, category, propertyType, createdAt, isSample, rentUnit, leaseType } = view;
    return { id, title, prefecture, municipality, price, rentUnit, leaseType, category, propertyType, createdAt, isSample: Boolean(isSample), status, views: view.views, likes, images: status === "sold" ? [] : view.images, ownerContribution: 0, ownerBadges: badges, summaryOnly: true };
  }
  return view;
}

/** 運営者・掲載者本人用：照合用の値だけ外す（詳細住所や審査の記録は含む）。 */
export function adminProperty(property) {
  const { editCodeHash, editCodeSalt, editCodeAlgorithm, likedBy, ...rest } = withSpecialNotes(property);
  return { ...rest, status: effectiveStatus(rest), views: Number(rest.views) || 0, likes: Array.isArray(likedBy) ? likedBy.length : 0, editCode: "" };
}

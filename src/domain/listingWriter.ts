// 会話で集めた情報から、物件のタイトルと紹介文の下書きを作る（AI紹介文の代わりのひな形）。
// 入力された事実だけを並べ、分からないこと（構造・設備・状態など）は書かない。掲載者が最後に直す前提。
import type { ListingDraft } from "./listingDraft";
import { formatYen, parsePriceText } from "./price";
import { specialNoteLabels } from "./specialNotes";
import { builtYearNumber } from "./listingParser";
import { FEATURES } from "./rent";
import { leaseLabel } from "./lease";

type Source = Pick<ListingDraft, "prefecture" | "municipality" | "propertyType" | "priceText" | "ownerContributionText" | "floorPlan" | "landArea" | "buildingArea" | "builtYear" | "structure" | "occupancy" | "leftovers" | "parking" | "access" | "gas" | "utilities" | "roofLeak" | "termite" | "rebuild" | "buildingState" | "preferredUse" | "specialNoteTags" | "notes"> & { appeal?: string } & Partial<Pick<ListingDraft, "listingGroup" | "rentUnit" | "managementFeeText" | "depositText" | "keyMoneyText" | "otherInitialCostText" | "features" | "availableFrom" | "leaseType" | "contractTerm" | "recontract" | "repairTerms" | "diyNote">>;

const LAND_TYPES = ["土地", "空き地"];

const RENT_GROUPS = ["rent", "share", "short-term", "space"];
const isRentSource = (draft: Source) => RENT_GROUPS.includes(draft.listingGroup || "");
const noMoney = (text?: string) => !text || /^(なし|0円?|不要)$/.test(text.trim());

function priceLabel(draft: Source): string {
  const price = parsePriceText(draft.priceText);
  if (isRentSource(draft)) {
    if (price === null) return "";
    const zero = draft.listingGroup !== "space" && noMoney(draft.depositText) && noMoney(draft.keyMoneyText) ? "・敷礼0" : "";
    return `${draft.listingGroup === "space" ? "月額" : "家賃"}${formatYen(price)}${zero}`;
  }
  const contribution = parsePriceText(draft.ownerContributionText);
  if (price === null) return "";
  if (price === 0 && contribution) return `0円＋費用負担${formatYen(contribution)}`;
  if (price === 0) return "0円でお譲りします";
  return `${formatYen(price)}`;
}

/** タイトル案（40字以内を目安）。例：「笠間市の戸建て（4DK）｜0円でお譲りします」 */
export function suggestTitle(draft: Source, thisYear = new Date().getFullYear()): string {
  const year = builtYearNumber(draft.builtYear);
  const age = year ? thisYear - year : null;
  const kind = isRentSource(draft) ? (draft.propertyType === "戸建て" ? "貸家" : draft.propertyType === "古民家" ? "古民家の貸家" : draft.propertyType || "お部屋") : draft.propertyType === "戸建て" && age !== null && age >= 40 ? "古家" : draft.propertyType || "物件";
  const plan = !LAND_TYPES.includes(draft.propertyType) && draft.floorPlan ? `（${draft.floorPlan}）` : "";
  const land = LAND_TYPES.includes(draft.propertyType) && draft.landArea ? `（${Math.round(Number(draft.landArea))}㎡）` : "";
  const price = priceLabel(draft);
  return `${draft.municipality || draft.prefecture}の${kind}${plan}${land}${price ? `｜${price}` : ""}`.slice(0, 60);
}

/** 紹介文の下書き。段落ごとに改行で区切る。 */
export function suggestDescription(draft: Source, thisYear = new Date().getFullYear()): string {
  const isLand = LAND_TYPES.includes(draft.propertyType);
  const parts: string[] = [];
  const place = `${draft.prefecture}${draft.municipality}`;
  const year = builtYearNumber(draft.builtYear);
  const facts = [
    !isLand && draft.floorPlan ? `間取りは${draft.floorPlan}` : "",
    draft.landArea ? `土地は約${Math.round(Number(draft.landArea))}㎡（約${Math.round(Number(draft.landArea) / 3.30579)}坪）` : "",
    !isLand && draft.buildingArea ? `建物は約${Math.round(Number(draft.buildingArea))}㎡` : "",
    !isLand && year ? `${year}年頃の建築（築約${thisYear - year}年）` : "",
    !isLand && draft.structure ? `${draft.structure}` : "",
  ].filter(Boolean);
  parts.push(`${place}にある${draft.propertyType || "物件"}です。${facts.length ? facts.join("、") + "です。" : ""}`);

  const price = parsePriceText(draft.priceText);
  const contribution = parsePriceText(draft.ownerContributionText);
  if (isRentSource(draft)) {
    const unit = draft.rentUnit || "月";
    const money = [price !== null ? `${draft.listingGroup === "space" ? "賃料" : "家賃"}は${formatYen(price)}/${unit}` : "",
      draft.managementFeeText && !noMoney(draft.managementFeeText) ? `共益費・管理費${draft.managementFeeText}` : "",
      draft.listingGroup !== "space" ? (noMoney(draft.depositText) && noMoney(draft.keyMoneyText) ? "敷金・礼金はありません" : [draft.depositText ? `敷金${noMoney(draft.depositText) ? "なし" : draft.depositText}` : "", draft.keyMoneyText ? `礼金${noMoney(draft.keyMoneyText) ? "なし" : draft.keyMoneyText}` : ""].filter(Boolean).join("、")) : "",
      draft.otherInitialCostText && !noMoney(draft.otherInitialCostText) ? `その他の初期費用${draft.otherInitialCostText}` : ""].filter(Boolean);
    if (money.length) parts.push(money.join("、") + "です。");
    const lease = leaseLabel(draft.leaseType);
    const terms = [lease ? `契約の種類：${lease}${draft.contractTerm ? `（期間 ${draft.contractTerm}）` : ""}` : draft.contractTerm ? `契約期間：${draft.contractTerm}` : "", draft.leaseType === "fixed" && draft.recontract ? `再契約：${draft.recontract}` : "", draft.repairTerms ? `修繕の分担：${draft.repairTerms}` : "", draft.diyNote ? `DIY：${draft.diyNote}` : ""].filter(Boolean);
    if (terms.length) parts.push(terms.join(" ／ "));
    if (draft.availableFrom) parts.push(`入居・利用できる時期：${draft.availableFrom}`);
    const feats = (draft.features || []).map((id) => FEATURES.find((f) => f.id === id)?.label).filter(Boolean);
    if (feats.length) parts.push(`${feats.join("・")}。`);
  } else if (price === 0 && contribution) parts.push(`売買価格は0円で、引取りや撤去にかかる費用として、所有者が${formatYen(contribution)}を負担する予定です。`);
  else if (price === 0) parts.push("0円でお譲りします。大切に使っていただける方を探しています。");
  else if (price !== null) parts.push(`希望価格は${formatYen(price)}です。条件はご相談ください。`);

  if (draft.appeal?.trim()) parts.push(draft.appeal.trim().replace(/([^。！!？?])$/, "$1。"));

  const living = [
    draft.access ? `交通：${draft.access}` : "",
    draft.parking ? `駐車場：${draft.parking}` : "",
    draft.gas ? `ガス：${draft.gas}` : "",
    draft.utilities ? `水まわり：${draft.utilities}` : "",
  ].filter(Boolean);
  if (living.length) parts.push(living.join(" ／ "));

  const cautions = [
    draft.occupancy === "空き家" && !isRentSource(draft) ? "現在は空き家です" : "",
    draft.notes?.includes("空き家になって") ? draft.notes : "",
    draft.leftovers && draft.leftovers !== "なし" ? `家具などの残置物：${draft.leftovers}` : draft.leftovers === "なし" ? "残置物はありません" : "",
    draft.roofLeak && draft.roofLeak !== "なし" ? `雨漏り：${draft.roofLeak}` : "",
    draft.termite && draft.termite !== "なし" ? `シロアリ：${draft.termite}` : "",
    draft.rebuild === "再建築不可" ? "再建築はできません" : "",
    ...specialNoteLabels(draft.specialNoteTags || []).filter((label) => label !== "残置物あり").map((label) => `${label}（掲載者の申告）`),
  ].filter(Boolean);
  if (cautions.length) parts.push(`【ご確認ください】${cautions.join("。")}。`);

  if (draft.preferredUse?.trim()) parts.push(`こんな方に使っていただけるとうれしいです：${draft.preferredUse.trim()}`);
  parts.push("見学や詳しい条件は、サイト内のトークでお気軽にお問い合わせください。");
  return parts.join("\n\n").replace(/。。/g, "。");
}

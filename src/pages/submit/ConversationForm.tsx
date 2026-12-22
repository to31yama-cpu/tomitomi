import { LuMic, LuSquare } from "react-icons/lu";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ImageUploadField } from "../../components/ImageUploadField";
import { PREFECTURES } from "../../domain/constants";
import { BUILDING_STATES } from "../../domain/filters";
import { EMPTY_DRAFT, categoryOf, dealSuggestionOf, isRentDraft, missingForProvisional, rentMoneyOf, type ListingDraft } from "../../domain/listingDraft";
import { FEATURES, kindOf } from "../../domain/rent";
import { RENT_ONLY_MODE, shownFeatures as featuresFor } from "../../domain/scope";
import { LEASE_NOTE, LEASE_TEXT, LEASE_TYPES, leaseLabel, needsLease, RECONTRACT_CHOICES, REPAIR_CHOICES, DIY_CHOICES } from "../../domain/lease";
import { builtYearNumber, parseArea, parseBuiltYear, parseFloorPlan, parseForScope, type Finding } from "../../domain/listingParser";
import { suggestDescription, suggestTitle } from "../../domain/listingWriter";
import { municipalitiesFor } from "../../domain/municipalities";
import { formatYen, parsePriceText } from "../../domain/price";
import { specialNoteLabels } from "../../domain/specialNotes";
import { DETAIL_CHOICES, UNKNOWN_CHOICE, ErrorBox, GROUP_CHOICES, OCCUPANCY_OPTIONS, PRICE_EXAMPLES, typesFor, type DraftProps } from "./shared";

/*
 * B：会話形式の掲載。
 * 1. まず物件のことを自由に話してもらい（文字でも声でも）、読み取れた項目を「こう受け取りました」と確認する。
 * 2. 足りない項目だけを、1問ずつ聞く。答えの中にほかの項目が書いてあれば、それも拾う。
 * 3. 最後に、答えからタイトルと紹介文の下書きを作り、掲載者が直して使う。
 * どの入力方式でも同じ下書きを読み書きするので、途中で通常入力に切り替えても内容は引き継がれる。
 */

type Stage = "基本" | "写真" | "建物" | "状態" | "権利" | "設備" | "アピール";
type Question = {
  id: string;
  stage: Stage;
  ask: (draft: ListingDraft) => string;
  kind: "choice" | "text" | "textarea" | "photos";
  /** 押すだけで答えられる候補 */
  chips?: (draft: ListingDraft) => string[];
  placeholder?: string;
  optional?: boolean;
  /** 聞く条件（省略時は常に聞く） */
  when?: (draft: ListingDraft) => boolean;
  /** すでに答えがあるか（別の方式で入力済み・文章から読み取り済み） */
  filled: (draft: ListingDraft) => boolean;
  /** 答えを下書きの変更に。エラーなら文字列を返す */
  apply: (value: string, draft: ListingDraft) => Partial<ListingDraft> | string;
  /** 回答として吹き出しに出す文字 */
  show: (draft: ListingDraft) => string;
  /** 「わからない」を押したときに入れる値（省略時は空のまま） */
  unknown?: string;
  /** 答えの文章からほかの項目も読み取るか */
  scan?: boolean;
};

const isLand = (d: ListingDraft) => ["土地", "空き地"].includes(d.propertyType);
const isSpace = (d: ListingDraft) => d.listingGroup === "space";
const hasBuilding = (d: ListingDraft) => !isLand(d) && !isSpace(d) && !["駐車場", "倉庫", "資材置き場", "畑・農地"].includes(d.propertyType);
const isSale = (d: ListingDraft) => d.listingGroup === "sale";
const RENT_MONEY_CHIPS = ["なし", "1か月", "2か月"];
const rentMoney = (key: "depositText" | "keyMoneyText" | "managementFeeText") => (v: string, d: ListingDraft) => {
  const value = /^(なし|ない|ありません|0円?|不要)$/.test(v.trim()) ? "なし" : v.trim();
  return rentMoneyOf(value, Math.max(0, parsePriceText(d.priceText) ?? 0)) === null ? "「なし」「1か月」「3万円」のように教えてください。" : { [key]: value } as Partial<ListingDraft>;
};
/** 貸す場合は聞かない（売買の判断に使う項目） */
// 空き家の一戸建てを貸すときは、建物の状態・雨漏りなどは借りる人の判断に大事なので聞く
const SALE_QUESTIONS = new Set(["roadAccess", "repairNeed", "occupancy", "inheritance", "inheritanceRegistration", "rebuild", "boundary", ...(RENT_ONLY_MODE ? [] : ["roofLeak", "termite", "landArea", "buildingState"])]);
const GROUP_BY_LABEL = Object.fromEntries(GROUP_CHOICES.map((c) => [c.label, c.value]));
const field = (key: keyof ListingDraft) => (d: ListingDraft) => String(d[key] ?? "").trim() !== "" && String(d[key] ?? "") !== String(EMPTY_DRAFT[key] ?? "");
const text = (key: keyof ListingDraft) => (d: ListingDraft) => String(d[key] ?? "");
const simple = (key: keyof ListingDraft) => (value: string) => ({ [key]: value.trim() }) as Partial<ListingDraft>;
const UNKNOWN = UNKNOWN_CHOICE;

const QUESTIONS: Question[] = [
  // 基本（仮掲載に必要）
  { id: "listingGroup", stage: "基本", kind: "choice", ask: () => "何を載せますか？", chips: () => GROUP_CHOICES.map((c) => c.label),
    filled: (d) => Boolean(d.listingGroup), apply: (v, d) => { const g = GROUP_BY_LABEL[v.trim()] as ListingDraft["listingGroup"] | undefined; if (!g) return "下の選択肢から選んでください。"; const types = typesFor({ ...d, listingGroup: g }); return { listingGroup: g, category: "", propertyType: types.includes(d.propertyType) ? d.propertyType : types[0] }; },
    show: (d) => GROUP_CHOICES.find((c) => c.value === d.listingGroup)?.label ?? "" },
  { id: "propertyType", stage: "基本", kind: "choice", ask: (d) => d.listingGroup === "space" ? "貸すのは何ですか？" : RENT_ONLY_MODE ? "どんな家ですか？" : "どんな建物・部屋ですか？", chips: (d) => typesFor(d),
    filled: (d) => d.propertyType !== EMPTY_DRAFT.propertyType && typesFor(d).includes(d.propertyType), apply: simple("propertyType"), show: text("propertyType") },
  { id: "prefecture", stage: "基本", kind: "choice", ask: () => "場所はどの都道府県ですか？", chips: (d) => [d.prefecture, "東京都", "大阪府", "神奈川県", "愛知県", "福岡県", "北海道"].filter((p, i, a) => p && a.indexOf(p) === i).slice(0, 6), placeholder: "都道府県を入力（例：栃木県）",
    filled: (d) => Boolean(d.prefecture), apply: (v) => PREFECTURES.includes(v.trim()) ? { prefecture: v.trim() } : "都道府県名を「栃木県」のように入力してください。", show: text("prefecture") },
  { id: "municipality", stage: "基本", kind: "text", ask: (d) => `${d.prefecture}のどの市区町村ですか？（番地などの詳しい住所は公開しません）`, placeholder: "例：笠間市",
    filled: field("municipality"), apply: (v) => v.trim() ? { municipality: v.trim() } : "市区町村を入力してください。", show: text("municipality") },
  { id: "leaseType", stage: "基本", kind: "choice", when: (d) => needsLease(d.listingGroup), ask: () => `どちらの契約で貸す予定ですか？\n\n${LEASE_TYPES.map((type) => `【${type.label}】${LEASE_TEXT[type.id].summary}${LEASE_TEXT[type.id].points[0]}`).join("\n\n")}\n\n${LEASE_NOTE}`, chips: () => LEASE_TYPES.map((type) => type.label),
    filled: field("leaseType"), apply: (v) => { const type = LEASE_TYPES.find((item) => item.label === v.trim()); return type ? { leaseType: type.id, ...(type.id === "fixed" ? {} : { recontract: "" }) } : "「定期借家」か「普通借家」を選んでください。"; }, show: (d) => leaseLabel(d.leaseType) },
  { id: "contractTerm", stage: "基本", kind: "text", when: (d) => needsLease(d.listingGroup) && d.leaseType === "fixed", ask: () => "契約期間はどのくらいですか？ 定期借家は期間を決めて貸す契約です。", chips: () => ["1年", "2年", "3年", "5年"], placeholder: "例：3年 / 2029年3月末まで",
    filled: field("contractTerm"), apply: (v) => v.trim() ? { contractTerm: v.trim() } : "期間を「3年」のように入力してください。", show: text("contractTerm") },
  { id: "recontract", stage: "基本", kind: "text", optional: true, when: (d) => needsLease(d.listingGroup) && d.leaseType === "fixed", ask: () => "期間が終わったあと、再契約の相談はできますか？", chips: () => RECONTRACT_CHOICES, placeholder: "例：再契約の相談ができる",
    filled: field("recontract"), apply: simple("recontract"), show: text("recontract") },
  { id: "rentPrice", stage: "基本", kind: "text", when: isRentDraft, ask: (d) => `${kindOf(d.listingGroup)?.priceLabel ?? "家賃"}は1${d.rentUnit || kindOf(d.listingGroup)?.unit || "月"}いくらですか？`, chips: (d) => d.listingGroup === "space" ? ["3千円", "5千円", "1万円"] : ["2万円", "3万円", "4万円", "5万円"], placeholder: "例：3万円", scan: true,
    filled: (d) => isRentDraft(d) && parsePriceText(d.priceText) !== null,
    apply: (v) => { const p = parsePriceText(v); return p === null ? "「3万円」のように金額で教えてください。" : { priceText: formatYen(p) }; },
    show: (d) => d.priceText },
  { id: "depositText", stage: "基本", kind: "choice", optional: true, when: (d) => isRentDraft(d) && !isSpace(d), ask: () => "敷金はいくらですか？「1か月」のような答え方で大丈夫です。", chips: () => RENT_MONEY_CHIPS, placeholder: "例：なし / 1か月 / 3万円",
    filled: field("depositText"), apply: rentMoney("depositText"), show: text("depositText") },
  { id: "keyMoneyText", stage: "基本", kind: "choice", optional: true, when: (d) => isRentDraft(d) && !isSpace(d), ask: () => "礼金は？", chips: () => RENT_MONEY_CHIPS, placeholder: "例：なし / 1か月",
    filled: field("keyMoneyText"), apply: rentMoney("keyMoneyText"), show: text("keyMoneyText") },
  { id: "managementFeeText", stage: "基本", kind: "choice", optional: true, when: isRentDraft, ask: () => "共益費・管理費など、毎月ほかにかかるお金はありますか？", chips: () => ["なし", "2千円", "3千円", "5千円"], placeholder: "例：なし / 3千円",
    filled: field("managementFeeText"), apply: rentMoney("managementFeeText"), show: text("managementFeeText") },
  { id: "priceText", stage: "基本", kind: "text", when: isSale, ask: () => "いくらで手放したいですか？ 0円で譲りたい場合は「0円」で大丈夫です。", chips: () => PRICE_EXAMPLES, placeholder: "例：100万円", scan: true,
    filled: (d) => parsePriceText(d.priceText) !== null,
    apply: (v) => { const p = parsePriceText(v); return p === null ? "「100万円」「0円」のように金額で教えてください。" : { priceText: formatYen(p), category: "", ...(p !== 0 ? { ownerContributionText: "" } : {}) }; },
    show: (d) => { const p = parsePriceText(d.priceText); return p === null ? d.priceText : formatYen(p); } },
  { id: "ownerContributionText", stage: "基本", kind: "text", optional: true, when: (d) => isSale(d) && parsePriceText(d.priceText) === 0,
    ask: () => "0円で譲る代わりに、片付けや解体などの費用を所有者側で負担する予定はありますか？ 負担があると、引き取り手が見つかりやすくなります。", chips: () => ["なし", "30万円", "50万円", "100万円"], placeholder: "例：50万円",
    filled: field("ownerContributionText"),
    apply: (v) => { if (/^(なし|ない|ありません|0円?)$/.test(v.trim())) return { ownerContributionText: "", category: "" }; const p = parsePriceText(v); return p === null ? "「50万円」のように金額で教えてください。" : { ownerContributionText: formatYen(p), category: "" }; },
    show: (d) => d.ownerContributionText || "なし" },
  // 写真
  { id: "images", stage: "写真", kind: "photos", optional: true, ask: () => "写真はありますか？ 1枚目は外観がおすすめです。スマホで撮ったものをそのまま選べます（自動で小さくします）。なくても掲載できます。",
    filled: (d) => d.images.length > 0, apply: () => ({}), show: (d) => d.images.length ? `写真${d.images.length}枚` : "写真なし" },
  // 建物
  { id: "floorPlan", stage: "建物", kind: "text", optional: true, when: hasBuilding, ask: () => "間取りはどのくらいですか？", chips: () => ["2DK", "3DK", "4DK", "4LDK", "5DK", "6DK"], placeholder: "例：4DK",
    filled: field("floorPlan"), apply: (v) => ({ floorPlan: parseFloorPlan(v) || v.trim() }), show: text("floorPlan") },
  { id: "buildingArea", stage: "建物", kind: "text", optional: true, when: hasBuilding, ask: () => "建物の広さ（延床面積）は分かりますか？ 坪でも㎡でも大丈夫です。", placeholder: "例：86㎡ / 26坪",
    filled: field("buildingArea"), apply: (v) => { const a = parseArea(v); return a ? { buildingArea: a } : "「86㎡」「26坪」のように数字で教えてください。"; }, show: (d) => `${d.buildingArea}㎡` },
  { id: "landArea", stage: "建物", kind: "text", optional: true, ask: (d) => isLand(d) ? "土地の広さは分かりますか？ 坪でも㎡でも大丈夫です。" : "土地（敷地）の広さは分かりますか？", placeholder: "例：320㎡ / 100坪",
    filled: field("landArea"), apply: (v) => { const a = parseArea(v); return a ? { landArea: a } : "「320㎡」「100坪」のように数字で教えてください。"; }, show: (d) => `${d.landArea}㎡` },
  { id: "builtYear", stage: "建物", kind: "text", optional: true, when: hasBuilding, ask: () => "建てられたのはいつ頃ですか？「築40年」「昭和55年」のような答え方で大丈夫です。", chips: () => ["築20年くらい", "築40年くらい", "築50年以上"], placeholder: "例：築40年 / 昭和55年",
    filled: field("builtYear"), apply: (v) => ({ builtYear: /以上/.test(v) ? parseBuiltYear(v.replace("以上", "")) + "以前" : parseBuiltYear(v.replace(/くらい|ぐらい|ほど/g, "")) }), show: text("builtYear") },
  { id: "structure", stage: "建物", kind: "choice", optional: true, when: hasBuilding, ask: () => "建物の構造は分かりますか？", chips: () => ["木造", "鉄骨造", "鉄筋コンクリート造"], unknown: UNKNOWN,
    filled: field("structure"), apply: simple("structure"), show: text("structure") },
  { id: "floors", stage: "建物", kind: "choice", optional: true, when: hasBuilding, ask: () => "何階建てですか？", chips: () => ["平屋", "2階建て", "3階建て以上"], unknown: UNKNOWN,
    filled: field("floors"), apply: simple("floors"), show: text("floors") },
  // 状態
  { id: "buildingState", stage: "状態", kind: "choice", optional: true, when: hasBuilding, ask: () => "今の建物の状態に近いのはどれですか？", chips: () => BUILDING_STATES.filter((s) => s !== "不明"), unknown: "不明",
    filled: field("buildingState"), apply: simple("buildingState"), show: (d) => d.buildingState === "不明" ? UNKNOWN : d.buildingState },
  { id: "occupancy", stage: "状態", kind: "choice", optional: true, ask: () => "今、誰か住んでいますか？", chips: () => OCCUPANCY_OPTIONS.filter((c) => c !== UNKNOWN), unknown: UNKNOWN,
    filled: (d) => d.occupancy !== EMPTY_DRAFT.occupancy, apply: simple("occupancy"), show: text("occupancy") },
  { id: "leftovers", stage: "状態", kind: "choice", optional: true, ask: () => "家具や荷物など、残っているもの（残置物）はありますか？", chips: () => DETAIL_CHOICES.leftovers.filter((c) => c !== UNKNOWN), unknown: UNKNOWN,
    filled: field("leftovers"), apply: (v) => ({ leftovers: v.trim() }), show: text("leftovers") },
  { id: "roofLeak", stage: "状態", kind: "choice", optional: true, when: hasBuilding, ask: () => "雨漏りはありますか？", chips: () => DETAIL_CHOICES.roofLeak.filter((c) => c !== UNKNOWN), unknown: UNKNOWN,
    filled: field("roofLeak"), apply: simple("roofLeak"), show: text("roofLeak") },
  { id: "termite", stage: "状態", kind: "choice", optional: true, when: (d) => hasBuilding(d) && (builtYearNumber(d.builtYear) ?? 0) < 2000, ask: () => "シロアリの被害はありますか？", chips: () => DETAIL_CHOICES.termite.filter((c) => c !== UNKNOWN), unknown: UNKNOWN,
    filled: field("termite"), apply: simple("termite"), show: text("termite") },
  { id: "condition", stage: "状態", kind: "textarea", optional: true, scan: true, ask: () => "ほかに、建物や土地で気になるところはありますか？ 正直に書いておくと、あとのトラブルを防げます。", placeholder: "例：水回りは要修理。北側の外壁にひびがあります。",
    filled: field("condition"), apply: simple("condition"), show: text("condition") },
  { id: "floorTilt", stage: "状態", kind: "choice", optional: true, when: hasBuilding, ask: () => "床が傾いている所はありますか？ ビー玉が転がるくらいなら「あり」です。", chips: () => ["なし", "一部あり", "あり"], unknown: UNKNOWN,
    filled: field("floorTilt"), apply: simple("floorTilt"), show: text("floorTilt") },
  { id: "plumbing", stage: "状態", kind: "choice", optional: true, when: hasBuilding, ask: () => "キッチン・お風呂・トイレなどの水回りは使えますか？", chips: () => ["使える", "一部修理が必要", "使えない・交換が必要"], unknown: UNKNOWN,
    filled: field("plumbing"), apply: simple("plumbing"), show: text("plumbing") },
  { id: "repairNeed", stage: "状態", kind: "choice", optional: true, when: hasBuilding, ask: () => "住むには修繕が必要だと思いますか？", chips: () => ["不要", "一部必要", "大規模に必要"], unknown: UNKNOWN,
    filled: field("repairNeed"), apply: simple("repairNeed"), show: text("repairNeed") },
  { id: "repairTerms", stage: "状態", kind: "text", optional: true, when: (d) => needsLease(d.listingGroup), ask: () => "住み始めてからこわれた所は、だれが直して費用を持ちますか？", chips: () => REPAIR_CHOICES, placeholder: "例：屋根・外壁は貸主、室内は借主",
    filled: field("repairTerms"), apply: simple("repairTerms"), show: text("repairTerms") },
  { id: "diyNote", stage: "状態", kind: "text", optional: true, when: (d) => needsLease(d.listingGroup), ask: () => "借りる人が自分で直したり、変えたりしてもよい所はありますか？ 退去するときに元に戻す必要があるかも教えてください。", chips: () => DIY_CHOICES, placeholder: "例：内装は自由。元に戻さなくてよい",
    filled: field("diyNote"), apply: simple("diyNote"), show: text("diyNote") },
  // 権利
  { id: "inheritance", stage: "権利", kind: "choice", optional: true, ask: () => "相続した物件ですか？", chips: () => ["はい", "いいえ"], unknown: UNKNOWN,
    filled: (d) => d.specialNoteTags.includes("inheritance") || d.inheritanceRegistration !== "",
    apply: (v, d) => v === UNKNOWN ? { inheritanceRegistration: UNKNOWN } : v === "はい" ? { specialNoteTags: [...new Set([...d.specialNoteTags, "inheritance"])] } : { specialNoteTags: d.specialNoteTags.filter((t) => t !== "inheritance"), inheritanceRegistration: "相続ではない" },
    show: (d) => d.specialNoteTags.includes("inheritance") ? "はい" : d.inheritanceRegistration === UNKNOWN ? UNKNOWN : "いいえ" },
  { id: "inheritanceRegistration", stage: "権利", kind: "choice", optional: true, when: (d) => d.specialNoteTags.includes("inheritance"),
    ask: () => "名義はもう相続した方に変わっていますか（相続登記）？ 相続登記は2024年4月から義務になっていて、まだの場合は売る前に済ませる必要があります。", chips: () => ["相続登記済み", "相続登記未了"], unknown: UNKNOWN,
    filled: (d) => d.inheritanceRegistration !== "" && d.inheritanceRegistration !== "相続ではない", apply: simple("inheritanceRegistration"), show: text("inheritanceRegistration") },
  { id: "rebuild", stage: "権利", kind: "choice", optional: true, when: hasBuilding, ask: () => "建て替え（再建築）はできる土地ですか？ 道路に2m以上接していないと、建て替えできないことがあります。", chips: () => ["再建築可", "再建築不可"], unknown: UNKNOWN,
    filled: field("rebuild"), apply: (v, d) => ({ rebuild: v, ...(v === "再建築不可" ? { specialNoteTags: [...new Set([...d.specialNoteTags, "no-rebuild"])] } : {}) }), show: text("rebuild") },
  { id: "boundary", stage: "権利", kind: "choice", optional: true, ask: () => "隣の土地との境界は決まっていますか？", chips: () => ["確定済み", "未確定", "一部確定"], unknown: UNKNOWN,
    filled: field("boundary"), apply: (v, d) => ({ boundary: v, ...(v === "未確定" ? { specialNoteTags: [...new Set([...d.specialNoteTags, "boundary-unconfirmed"])] } : {}) }), show: text("boundary") },
  // 接道は 2026-12 に画面から外した
  /* { id: "roadAccess", stage: "権利", kind: "choice", optional: true, ask: () => "敷地は道路に接していますか？（公道か私道か）", chips: () => ["公道に接している", "私道に接している", "接道に問題あり"], unknown: UNKNOWN,
    filled: field("roadAccess"), apply: simple("roadAccess"), show: text("roadAccess") }, */
  // 設備
  { id: "utilities", stage: "設備", kind: "text", optional: true, when: hasBuilding, ask: () => "水まわりは何ですか？", chips: () => ["上下水道", "浄化槽", "井戸", "汲み取り式トイレ"], placeholder: "例：上下水道",
    filled: field("utilities"), apply: simple("utilities"), show: text("utilities") },
  { id: "gas", stage: "設備", kind: "choice", optional: true, when: hasBuilding, ask: () => "ガスは？", chips: () => DETAIL_CHOICES.gas.filter((c) => c !== UNKNOWN), unknown: UNKNOWN,
    filled: field("gas"), apply: simple("gas"), show: text("gas") },
  { id: "parking", stage: "設備", kind: "text", optional: true, ask: () => "車は停められますか？", chips: () => ["あり（1台）", "あり（2台）", "あり（3台以上）", "なし"], placeholder: "例：あり（2台）",
    filled: field("parking"), apply: simple("parking"), show: text("parking") },
  { id: "access", stage: "設備", kind: "text", optional: true, ask: () => "最寄り駅やバス停、インターなどからはどのくらいですか？", placeholder: "例：水戸駅から車で15分",
    filled: field("access"), apply: simple("access"), show: text("access") },
  // アピール
  { id: "features", stage: "アピール", kind: "text", optional: true, when: (d) => featuresFor(d.listingGroup === "sale" ? "free" : d.listingGroup).length > 0, ask: (d) => `当てはまる条件はありますか？（いくつでも。例：${featuresFor(d.listingGroup === "sale" ? "free" : d.listingGroup).slice(0, 3).map((f) => f.label).join("、")}）`,
    chips: (d) => featuresFor(d.listingGroup === "sale" ? "free" : d.listingGroup).slice(0, 6).map((f) => f.label), placeholder: "例：ペット相談可、保証人不要",
    filled: (d) => d.features.length > 0,
    apply: (v, d) => { const allowed = featuresFor(d.listingGroup === "sale" ? "free" : d.listingGroup); const picked = allowed.filter((f) => v.includes(f.label) || v.includes(f.label.replace(/可$|OK$/, ""))).map((f) => f.id); return picked.length ? { features: [...new Set([...d.features, ...picked])] } : /^(なし|ない|特にない)$/.test(v.trim()) ? {} : "候補の言葉で教えてください（例：ペット相談可）。"; },
    show: (d) => d.features.map((id) => FEATURES.find((f) => f.id === id)?.label ?? id).join("・") || "なし" },
  { id: "appeal", stage: "アピール", kind: "textarea", optional: true, ask: () => "この物件のいいところや、思い出を教えてください。紹介文に使います。", placeholder: "例：南向きで日当たりがよく、庭で家庭菜園ができます。",
    filled: field("appeal"), apply: simple("appeal"), show: text("appeal") },
  { id: "preferredUse", stage: "アピール", kind: "text", optional: true, ask: () => "どんな人・どんな使い方をしてほしいですか？", chips: () => ["住まいとして", "週末だけ・二拠点暮らし", "お店やアトリエ", "倉庫や作業場", "家庭菜園"], placeholder: "例：子育て世帯に住んでほしい",
    filled: field("preferredUse"), apply: simple("preferredUse"), show: text("preferredUse") },
];
const STAGES: Stage[] = ["基本", "写真", "建物", "状態", "権利", "設備", "アピール"];

const EXAMPLES = RENT_ONLY_MODE ? [
  "笠間市にある実家の平屋を貸したいです。築40年くらいで4DK、家賃3万円、敷金1か月、礼金なし。定期借家で3年を考えています。DIY可、駐車場は2台、雨漏りはありません。",
  "水戸市の古民家を貸します。家賃4万円、普通借家。建物は86㎡、昭和55年築。ペット相談可で、庭で家庭菜園ができます。プロパンガスで浄化槽。水戸駅から車で15分。",
] : [
  "笠間市にある実家です。築40年くらいの平屋で4DK、土地は120坪くらい。0円でいいので手放したいです。家具が残っていて、駐車場は2台。10年ほど空き家です。",
  "水戸市の古民家を300万円で売りたいです。建物は86㎡、昭和55年築。雨漏りはありません。プロパンガスで浄化槽。水戸駅から車で15分。",
];

/** ブラウザーの音声入力（対応していれば）。 */
type Recognition = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
function useSpeech(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const ref = useRef<Recognition | null>(null);
  const Ctor = typeof window !== "undefined" ? ((window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => Recognition) | undefined : undefined;
  const toggle = () => {
    if (!Ctor) return;
    if (listening) { ref.current?.stop(); return; }
    const recognition = new Ctor();
    recognition.lang = "ja-JP"; recognition.interimResults = false; recognition.continuous = true;
    recognition.onresult = (event) => { const parts = Array.from(event.results).map((result) => result[0]?.transcript || ""); onText(parts.join("")); };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    ref.current = recognition; recognition.start(); setListening(true);
  };
  useEffect(() => () => ref.current?.stop(), []);
  return { supported: Boolean(Ctor), listening, toggle };
}

/** 読み取った変更を下書きに重ねる（特記事項は足し合わせ、その他の項目は追記）。 */
function mergePatch(draft: ListingDraft, patch: Partial<ListingDraft>): Partial<ListingDraft> {
  const merged: Partial<ListingDraft> = { ...patch };
  if (patch.specialNoteTags) merged.specialNoteTags = [...new Set([...draft.specialNoteTags, ...patch.specialNoteTags])];
  if (patch.notes && draft.notes && !draft.notes.includes(patch.notes)) merged.notes = `${draft.notes}。${patch.notes}`;
  if (patch.priceText !== undefined || patch.ownerContributionText !== undefined) merged.category = "";
  return merged;
}

type Log = { id: string; kind: "intro" | "summary" | "answer"; question?: string; answer?: string; findings?: Finding[]; extra?: string[]; qid?: string };

export function ConversationForm({ draft, update, onUploadImage, onNext }: DraftProps & { onUploadImage: (file: File) => Promise<string>; onNext: () => void }) {
  const startedEmpty = useMemo(() => !QUESTIONS.some((q) => q.id !== "propertyType" && q.id !== "prefecture" && !(q.id === "listingGroup" && GROUP_CHOICES.length < 2) && q.filled(draft)), []); // eslint-disable-line react-hooks/exhaustive-deps -- 種類が1つだけなら最初から選ばれているので数えない
  const [freeDone, setFreeDone] = useState(!startedEmpty);
  const [log, setLog] = useState<Log[]>([]);
  const [done, setDone] = useState<Set<string>>(() => new Set(QUESTIONS.filter((q) => q.filled(draft)).map((q) => q.id)));
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [typing, setTyping] = useState(false);
  const [writing, setWriting] = useState<{ title: string; description: string } | null>(null);
  const [wrote, setWrote] = useState(Boolean(draft.description.trim()));
  const listRef = useRef<HTMLOListElement | null>(null);
  const speech = useSpeech((heard) => setValue((current) => (current ? current + " " : "") + heard));

  const asked = QUESTIONS.filter((q) => (!q.when || q.when(draft)) && (!SALE_QUESTIONS.has(q.id) || !isRentDraft(draft)));
  const current = !freeDone ? null : editing ? asked.find((q) => q.id === editing) ?? null : asked.find((q) => !done.has(q.id)) ?? null;
  const requiredReady = missingForProvisional(draft).length === 0 && Boolean(categoryOf(draft));
  const answeredCount = asked.filter((q) => done.has(q.id)).length;
  const stageNow = current?.stage ?? (wrote ? null : "アピール");
  const markDone = (ids: string[]) => setDone((all) => { const next = new Set(all); ids.forEach((id) => next.add(id)); return next; });

  // 質問が変わったら、少し「入力中…」を見せてから出す（動きを減らす設定では出さない）
  useEffect(() => {
    setValue(current && current.kind !== "photos" && current.kind !== "choice" && current.filled(draft) ? current.show(draft) : "");
    setError("");
    if (!current) return;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    setTyping(true);
    const timer = window.setTimeout(() => setTyping(false), 450);
    return () => window.clearTimeout(timer);
  }, [current?.id, freeDone]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const list = listRef.current; if (list) list.scrollTop = list.scrollHeight; }, [log.length, current?.id, typing, writing, freeDone]);

  /** 最初の自由入力を読み取る */
  const readFreeText = (raw: string) => {
    const input = raw.trim();
    if (!input) { setError("物件のことを少し書いてみてください。書きにくければ「質問に答えていく」を押してください。"); return; }
    const { patch, findings } = parseForScope(input, draft);
    if (findings.length) update(mergePatch(draft, patch));
    const next = { ...draft, ...mergePatch(draft, patch) } as ListingDraft;
    const filledIds = [...QUESTIONS.filter((q) => q.filled(next)).map((q) => q.id), ...findings.map((f) => String(f.key)).filter((key) => QUESTIONS.some((q) => q.id === key))];
    if (patch.municipality) filledIds.push("prefecture");
    if (patch.specialNoteTags?.includes("inheritance")) filledIds.push("inheritance");
    markDone(filledIds);
    setLog((all) => [...all, { id: "intro", kind: "intro", answer: input }, { id: "summary", kind: "summary", findings }]);
    setValue(""); setError(""); setFreeDone(true);
  };

  /** 1問に答える */
  const answer = (raw: string, viaChip = false) => {
    if (!current) return;
    const input = raw.trim();
    if (current.kind !== "photos" && !input) {
      if (current.optional) { skip(); return; }
      setError("回答を入力してください。"); return;
    }
    const result = current.apply(input, draft);
    if (typeof result === "string") { setError(result); return; }
    let patch = result;
    const extra: string[] = [];
    // 答えの中に、ほかの項目のことも書いてあれば拾う（まだ答えていない項目だけ）
    if (current.scan && !viaChip) {
      const scanned = parseForScope(input, draft).findings.filter((f) => f.key !== current.id && !(f.key in patch) && !asked.some((q) => q.id === f.key && done.has(q.id)));
      const bonus = Object.fromEntries(scanned.map((f) => [f.key, parseForScope(input, draft).patch[f.key]])) as Partial<ListingDraft>;
      if (scanned.length) { patch = { ...mergePatch(draft, bonus), ...patch }; extra.push(...scanned.map((f) => `${f.label}：${f.value}`)); }
    }
    update(patch);
    const next = { ...draft, ...patch } as ListingDraft;
    setLog((all) => [...all.filter((entry) => entry.qid !== current.id), { id: `${current.id}-${Date.now()}`, kind: "answer", qid: current.id, question: current.ask(draft), answer: current.show(next) || "スキップ", extra }]);
    markDone([current.id, ...QUESTIONS.filter((q) => q.id !== current.id && !done.has(q.id) && q.filled(next) && !q.filled(draft)).map((q) => q.id)]);
    setEditing(null); setValue(""); setError("");
  };
  const skip = () => {
    if (!current) return;
    setLog((all) => [...all.filter((entry) => entry.qid !== current.id), { id: `${current.id}-${Date.now()}`, kind: "answer", qid: current.id, question: current.ask(draft), answer: current.kind === "photos" ? current.show(draft) : "スキップ" }]);
    markDone([current.id]); setEditing(null); setValue(""); setError("");
  };
  const dontKnow = () => {
    if (!current) return;
    if (current.unknown) { answer(current.unknown, true); return; }
    setLog((all) => [...all.filter((entry) => entry.qid !== current.id), { id: `${current.id}-${Date.now()}`, kind: "answer", qid: current.id, question: current.ask(draft), answer: UNKNOWN }]);
    markDone([current.id]); setEditing(null); setValue(""); setError("");
  };
  /** 残りの質問を飛ばして紹介文づくりへ */
  const skipRest = () => markDone(asked.map((q) => q.id));
  const startWriting = () => setWriting({ title: draft.title.trim() || suggestTitle(draft), description: draft.description.trim() || suggestDescription(draft) });
  const useWriting = () => { if (!writing) return; update({ title: writing.title.trim(), description: writing.description.trim() }); setWriting(null); setWrote(true); };

  const suggestion = dealSuggestionOf(draft);
  const showFindings = (findings: Finding[]) => findings.length === 0
    ? <p>ごめんなさい、うまく読み取れませんでした。ここからは1つずつ質問しますね。</p>
    : <><p>ありがとうございます！ こう受け取りました。違うところは、あとの質問や「直す」で直せます。</p>
      <ul className="convo-findings">{findings.map((f) => <li key={f.key}><span>{f.label}</span><b>{f.value || "—"}</b>{asked.some((q) => q.id === f.key) && <button type="button" className="text-link" onClick={() => setEditing(f.key)}>直す</button>}</li>)}</ul></>;

  return <div className="form-card convo-form">
    <div className="convo-progress" aria-label="進み具合">
      <ol>{STAGES.map((stage) => { const qs = asked.filter((q) => q.stage === stage); if (!qs.length) return null; const complete = qs.every((q) => done.has(q.id)); return <li key={stage} className={stage === stageNow ? "is-current" : complete ? "is-done" : ""}>{complete ? "✓ " : ""}{stage}</li>; })}<li className={!current && freeDone ? (wrote ? "is-done" : "is-current") : ""}>{wrote ? "✓ " : ""}紹介文</li></ol>
      <small>{freeDone ? `${answeredCount}/${asked.length}問` : "はじめに"}{requiredReady ? "・掲載に必要な情報はそろいました" : ""}</small>
    </div>

    <ol className="chat-messages convo-messages" ref={listRef} aria-live="polite">
      <li className="chat-message is-theirs convo-bot"><p>こんにちは！ おうち掲示板の掲載アシスタントです。物件のことを、思いつくままに話してください。場所・どんな家か・{RENT_ONLY_MODE ? "家賃や契約の期間" : "いくらで手放したいか"}・今の状態など、分かる範囲で大丈夫です。読み取れたところは自動で入力し、足りないところだけ質問します。</p></li>
      {log.map((entry) => <Fragment key={entry.id}>
        {entry.kind === "intro" && <li className="chat-message is-mine"><p>{entry.answer}</p></li>}
        {entry.kind === "summary" && <li className="chat-message is-theirs convo-bot">{showFindings(entry.findings || [])}</li>}
        {entry.kind === "answer" && <li className="convo-pair">
          <div className="chat-message is-theirs convo-bot"><p>{entry.question}</p></div>
          <div className="chat-message is-mine"><p>{entry.answer}</p>{entry.extra?.length ? <small className="convo-extra">＋ {entry.extra.join("、")} も入力しました</small> : null}<button type="button" className="text-link convo-edit" onClick={() => setEditing(entry.qid!)}>修正</button></div>
        </li>}
      </Fragment>)}
      {freeDone && current && (typing
        ? <li className="chat-message is-theirs convo-bot convo-typing" aria-label="入力中"><p><i/><i/><i/></p></li>
        : <li className="chat-message is-theirs convo-bot"><p>{current.ask(draft)}</p>
          {(current.id === "ownerContributionText" || current.id === "images") && !isRentDraft(draft) && suggestion ? <small className="convo-tip">今の条件だと「{suggestion.kind}」として掲載します。</small> : null}</li>)}
      {freeDone && !current && !writing && !wrote && <li className="chat-message is-theirs convo-bot"><p>ありがとうございました！ ここまでの答えから、タイトルと紹介文の下書きを作れます。</p></li>}
      {freeDone && !current && wrote && <li className="chat-message is-theirs convo-bot"><p>準備ができました！ 最後に内容を確認して送信しましょう。送信後、運営者の確認を経て公開されます。</p></li>}
    </ol>
    <ErrorBox message={error}/>

    {!freeDone ? <div className="convo-answer convo-free">
      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); readFreeText(value); }}>
        <textarea rows={4} value={value} placeholder={RENT_ONLY_MODE ? "例：笠間市にある実家です。築40年くらいの平屋を、家賃3万円で貸したいです…" : "例：笠間市にある実家です。築40年くらいの平屋で、0円でいいので手放したいです…"} onChange={(e) => setValue(e.target.value)} aria-label="物件について自由に入力"/>
        <div className="convo-free-actions">
          {speech.supported && <button type="button" className={"button button-outline convo-mic" + (speech.listening ? " is-listening" : "")} onClick={speech.toggle} aria-pressed={speech.listening}>{speech.listening ? <><LuSquare className="icon" aria-hidden="true"/>止める</> : <><LuMic className="icon" aria-hidden="true"/>話して入力</>}</button>}
          <button className="button button-dark">読み取ってもらう</button>
        </div>
      </form>
      <div className="convo-examples"><small>書き方の例（押すと入ります）：</small>{EXAMPLES.map((example, i) => <button type="button" key={i} className="text-link" onClick={() => setValue(example)}>例{i + 1}</button>)}</div>
      <button type="button" className="text-link convo-skip" onClick={() => { setFreeDone(true); setValue(""); setError(""); }}>自由に書かずに、質問に答えていく</button>
    </div>

    : current ? <div className="convo-answer">
      {!typing && current.chips && <div className="choice-chips">{current.chips(draft).map((choice) => <button type="button" key={choice} onClick={() => answer(choice, true)}>{choice}</button>)}{current.kind === "choice" && current.unknown && <button type="button" className="is-unknown" onClick={dontKnow}>{UNKNOWN}</button>}</div>}
      {current.kind === "photos"
        ? <><ImageUploadField images={draft.images} onChange={(images) => update({ images })} onUpload={onUploadImage} labels={draft.imageLabels} onLabelsChange={(imageLabels) => update({ imageLabels })} hasBuilding={!["土地", "空き地", "駐車場", "倉庫", "資材置き場", "畑・農地"].includes(draft.propertyType)}/>
          <div className="convo-actions"><button type="button" className="button button-dark" onClick={() => answer("")}>{draft.images.length ? "この写真で次へ" : "写真なしで次へ"}</button></div></>
        : (current.kind !== "choice" || current.placeholder) && <form className="chat-form" onSubmit={(e) => { e.preventDefault(); answer(value); }}>
          {current.kind === "textarea"
            ? <textarea rows={3} value={value} placeholder={current.placeholder} onChange={(e) => setValue(e.target.value)} aria-label="回答"/>
            : <input value={value} placeholder={current.placeholder} onChange={(e) => setValue(e.target.value)} aria-label="回答" list={current.id === "municipality" ? "convo-municipalities" : undefined}/>}
          {current.id === "municipality" && <datalist id="convo-municipalities">{municipalitiesFor(draft.prefecture).map((name) => <option key={name} value={name}/>)}</datalist>}
          {speech.supported && current.kind === "textarea" && <button type="button" className={"button button-outline convo-mic" + (speech.listening ? " is-listening" : "")} onClick={speech.toggle} aria-label="話して入力">{speech.listening ? <LuSquare className="icon" aria-hidden="true"/> : <LuMic className="icon" aria-hidden="true"/>}</button>}
          <button className="button button-dark">答える</button>
        </form>}
      <div className="convo-skip-row">
        {current.optional && current.kind !== "photos" && !(current.kind === "choice" && current.unknown) && <button type="button" className="text-link" onClick={dontKnow}>{UNKNOWN}</button>}
        {current.optional && current.kind !== "photos" && <button type="button" className="text-link" onClick={skip}>スキップ</button>}
        {editing && <button type="button" className="text-link" onClick={() => setEditing(null)}>修正をやめる</button>}
        {requiredReady && !editing && <button type="button" className="text-link convo-skip-rest" onClick={skipRest}>残りの質問は飛ばす</button>}
      </div>
      {draft.specialNoteTags.length > 0 && current.stage === "権利" && <small className="convo-tip">特記事項：{specialNoteLabels(draft.specialNoteTags).join("・")}（掲載者の申告として表示します）</small>}
    </div>

    : writing ? <div className="convo-answer convo-writing">
      <label><span>タイトル</span><input value={writing.title} maxLength={60} onChange={(e) => setWriting({ ...writing, title: e.target.value })}/></label>
      <label><span>紹介文（自由に直せます）</span><textarea rows={10} value={writing.description} onChange={(e) => setWriting({ ...writing, description: e.target.value })}/></label>
      <small className="convo-tip">答えた内容だけから作った下書きです。事実と違うところや、写真や書類で確かめていないことは直してください。</small>
      <div className="convo-actions"><button type="button" className="button button-outline" onClick={() => setWriting({ title: suggestTitle(draft), description: suggestDescription(draft) })}>作り直す</button><button type="button" className="button button-dark" onClick={useWriting}>この内容で使う</button></div>
    </div>

    : <div className="wizard-nav convo-finish">
      {!wrote && <button type="button" className="button button-dark" onClick={startWriting}>タイトルと紹介文を作る</button>}
      {wrote && <button type="button" className="button button-outline" onClick={startWriting}>紹介文を見直す</button>}
      <button className={"button " + (wrote ? "button-dark" : "button-outline")} onClick={onNext}>内容確認へ</button>
    </div>}
  </div>;
}

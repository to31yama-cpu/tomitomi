// 会話形式の掲載で、自由に書かれた文章から物件情報を読み取る。
// 例：「笠間市の実家。築40年くらいの平屋で4DK、0円で譲りたい。家具が残っていて、駐車場は2台」
// AI ではなくルールで読み取る（読めたものだけを返し、分からないものは会話で質問する）。
// 読み取った内容は必ず掲載者に確認してもらう前提。写真や文章から確認できない構造・設備は断定しない。
import { PREFECTURES } from "./constants";
import type { ListingDraft } from "./listingDraft";
import { ONLY_GROUP } from "./scope";
import { IBARAKI_MUNICIPALITIES } from "./municipalities";
import { formatYen, parsePriceText } from "./price";
import { specialNoteLabels } from "./specialNotes";
import { featureLabel } from "./rent";

export type Finding = { key: keyof ListingDraft; label: string; value: string };
export type ParseResult = { patch: Partial<ListingDraft>; findings: Finding[] };

const TSUBO = 3.30579;
const n = (text: string) => text.normalize("NFKC");
const round1 = (value: number) => String(Math.round(value * 10) / 10);

/** 「約120坪」「320㎡」「85.5平米」「86m2」→ ㎡（数値の文字列）。単位がなければ ㎡ とみなす。 */
export function parseArea(input: string): string {
  const text = n(input).replace(/[,，]/g, "");
  const match = text.match(/(\d+(?:\.\d+)?)\s*(坪|㎡|m2|m²|平米|平方メートル|平方m)?/i);
  if (!match) return "";
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return "";
  return match[2] === "坪" ? round1(value * TSUBO) : round1(value);
}

/** 「築40年」「昭和55年」「平成3年」「1980年」→「1980年頃」など。読めなければ元の文字を返す。 */
export function parseBuiltYear(input: string, thisYear = new Date().getFullYear()): string {
  const text = n(input).replace(/\s/g, "");
  let match = text.match(/築(\d{1,3})年/);
  if (match) return `${thisYear - Number(match[1])}年頃`;
  match = text.match(/昭和(\d{1,2}|元)年/);
  if (match) return `${1925 + (match[1] === "元" ? 1 : Number(match[1]))}年頃（昭和${match[1]}年）`;
  match = text.match(/平成(\d{1,2}|元)年/);
  if (match) return `${1988 + (match[1] === "元" ? 1 : Number(match[1]))}年頃（平成${match[1]}年）`;
  match = text.match(/令和(\d{1,2}|元)年/);
  if (match) return `${2018 + (match[1] === "元" ? 1 : Number(match[1]))}年頃（令和${match[1]}年）`;
  match = text.match(/(19[0-9]{2}|20[0-9]{2})年/);
  if (match) return `${match[1]}年頃`;
  match = text.match(/^(19[0-9]{2}|20[0-9]{2})$/);
  if (match) return `${match[1]}年頃`;
  return input.trim();
}

/** 年の数値（「1980年頃」→1980）。分からなければ null。 */
export const builtYearNumber = (text: string) => { const m = n(text || "").match(/(1[89]\d{2}|20\d{2})/); return m ? Number(m[1]) : null; };

const FLOOR_PLAN = /([1-9])\s*(S?LDK|SDK|DK|LK|K|R)(?![a-z])/i;
export const parseFloorPlan = (input: string) => { const m = n(input).match(FLOOR_PLAN); return m ? `${m[1]}${m[2].toUpperCase()}` : ""; };

/** 金額の表現（「0円」「100万円」「1.2億」「タダ」）を、文章の中の位置つきで取り出す。 */
function moneyMentions(text: string): { yen: number; index: number; raw: string }[] {
  const out: { yen: number; index: number; raw: string }[] = [];
  const pattern = /(\d+(?:\.\d+)?\s*億(?:\s*\d+(?:\.\d+)?\s*万)?|\d+(?:\.\d+)?\s*万|\d{1,3}(?:,\d{3})+|\d+)\s*円?|0円|無料|無償|タダ|ただで|ゼロ円/g;
  for (const match of text.matchAll(pattern)) {
    const raw = match[0];
    // 面積・年・間取り・台数・分などの数字は金額ではない
    const after = text.slice((match.index ?? 0) + raw.length, (match.index ?? 0) + raw.length + 4);
    if (!/[万億円]|無料|無償|タダ|ただ|ゼロ/.test(raw) && !/^\s*円/.test(after)) continue;
    const yen = /無料|無償|タダ|ただ|ゼロ/.test(raw) ? 0 : parsePriceText(raw);
    if (yen !== null) out.push({ yen, index: match.index ?? 0, raw });
  }
  return out;
}

const has = (text: string, pattern: RegExp) => pattern.test(text);

/** 自由な文章からの読み取り（話し言葉向け）。 */
function parseFreeText(input: string, draft: Pick<ListingDraft, "prefecture" | "propertyType" | "specialNoteTags">, thisYear = new Date().getFullYear()): ParseResult {
  // 「1,500万円」の桁区切りは先に外す（金額・面積の読み取りを簡単にする）
  const text = n(input).replace(/\r/g, "").replace(/(\d),(?=\d{3})/g, "$1");
  const patch: Partial<ListingDraft> = {};
  const findings: Finding[] = [];
  const set = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K], label: string, shown = String(value)) => {
    patch[key] = value;
    findings.push({ key, label, value: shown });
  };
  if (!text.trim()) return { patch, findings };

  // 所在地
  const prefecture = PREFECTURES.find((name) => text.includes(name));
  if (prefecture) set("prefecture", prefecture, "都道府県");
  const prefectureNow = prefecture || draft.prefecture;
  const knownCity = [...IBARAKI_MUNICIPALITIES].sort((a, b) => b.length - a.length).find((name) => text.includes(name));
  if (knownCity && (!prefecture || prefecture === "茨城県")) {
    set("municipality", knownCity, "市区町村");
    if (!prefecture && prefectureNow !== "茨城県") set("prefecture", "茨城県", "都道府県");
  } else if (prefecture) {
    const after = text.slice(text.indexOf(prefecture) + prefecture.length).match(/^([^\s、。,]{1,8}?[市町村区])/);
    if (after) set("municipality", after[1], "市区町村");
  }

  // 何を載せるか（貸す・売る・シェアハウス・短期・駐車場など）
  const group = has(text, /シェアハウス/) ? "share"
    : has(text, /マンスリー|ウィークリー|短期(で|の)?(貸|賃貸)/) ? "short-term"
    : has(text, /月極|駐車場を貸|貸し?駐車場|貸地|貸し倉庫|倉庫を貸|畑を貸|土地を貸|資材置き場/) ? "space"
    : has(text, /貸します|貸したい|賃貸|家賃|入居者(を)?募集|借りてくれる|借り手/) ? "rent"
    : has(text, /売りたい|売ります|売却|譲ります|譲りたい|手放|差し上げ|無償/) ? "sale" : "";
  if (group) set("listingGroup", group as ListingDraft["listingGroup"], "載せるもの", { rent: "部屋・家を貸す", share: "シェアハウス", "short-term": "短期で貸す", space: "土地・駐車場・倉庫を貸す", sale: "売る・譲る" }[group]);
  // 物件種別
  const type = has(text, /シェアハウス/) ? "シェアハウス"
    : has(text, /マンスリー/) ? "マンスリー" : has(text, /ウィークリー/) ? "ウィークリー"
    : has(text, /駐車場/) && group === "space" ? "駐車場" : has(text, /倉庫/) && group === "space" ? "倉庫" : has(text, /畑|農地/) && group === "space" ? "畑・農地"
    : has(text, /アパート/) ? "アパート"
    : has(text, /古民家/) ? "古民家"
    : has(text, /マンション/) ? "マンション"
    : has(text, /店舗|お店|商店/) ? "店舗"
    : has(text, /倉庫|納屋/) && !has(text, /家|住宅/) ? "倉庫"
    : has(text, /更地|空き地|空地/) ? "空き地"
    : has(text, /土地(だけ|のみ)|土地を/) && !has(text, /家|建物|平屋/) ? "土地"
    : has(text, /一戸建て|戸建て|平屋|二階建て|2階建て|一軒家|実家|住宅|家/) ? "戸建て" : "";
  if (type) set("propertyType", type, "物件種別");

  const rentish = group && group !== "sale";
  if (rentish) {
    const rent = text.match(/(?:家賃|賃料|月額|月)\s*[:：]?\s*(?:約)?\s*(\d+(?:\.\d+)?\s*万(?:\s*\d+\s*千)?\s*円?|\d+(?:\.\d+)?\s*千\s*円|\d{4,7}\s*円)/);
    if (rent) { const yen = parsePriceText(rent[1]); if (yen !== null) set("priceText", formatYen(yen), "家賃・賃料"); }
    const money = (label: RegExp) => text.match(new RegExp(`(?:${label.source})\\s*[:：は]?\\s*(なし|無し|ゼロ|0円|不要|\\d+(?:\\.\\d+)?\\s*(?:か月|ヶ月|ケ月|カ月|ヵ月)|\\d+(?:\\.\\d+)?\\s*万(?:\\s*\\d+\\s*千)?\\s*円?|\\d+(?:\\.\\d+)?\\s*千\\s*円|\\d{3,7}\\s*円)`))?.[1];
    const fee = money(/管理費|共益費/); if (fee) set("managementFeeText", fee.replace(/\s/g, ""), "共益費・管理費");
    const both = text.match(/敷金(?:・|\/|と)?礼金\s*[:：は]?\s*(なし|無し|ゼロ|0円?)/);
    if (both) { set("depositText", "なし", "敷金"); set("keyMoneyText", "なし", "礼金"); }
    else {
      const deposit = money(/敷金/); if (deposit) set("depositText", deposit.replace(/\s/g, ""), "敷金");
      const key = money(/礼金/); if (key) set("keyMoneyText", key.replace(/\s/g, ""), "礼金");
    }
    if (has(text, /初期費用\s*(なし|0円|ゼロ)/)) { if (!("depositText" in patch)) set("depositText", "なし", "敷金"); if (!("keyMoneyText" in patch)) set("keyMoneyText", "なし", "礼金"); set("otherInitialCostText", "なし", "その他の初期費用"); }
    if (has(text, /定期(建物)?(借家|賃貸借)/)) set("leaseType", "fixed", "契約の種類", "定期借家");
    else if (has(text, /普通(建物)?(借家|賃貸借)/)) set("leaseType", "ordinary", "契約の種類", "普通借家");
    const term = text.match(/(?:契約(?:期間)?|定期借家|期間)\s*[:：はで]?\s*(\d{1,2}\s*(?:年間?|か月|ヶ月|ケ月|カ月|ヵ月))/); if (term) set("contractTerm", term[1].replace(/\s/g, ""), "契約期間");
    if (has(text, /即入居/)) set("availableFrom", "即入居可", "入居時期");
  }
  const FEATURE_WORDS: [RegExp, string][] = [[/ペット(可|OK|相談|飼育可)/i, "pet-ok"], [/DIY(可|OK|自由)/i, "diy-ok"], [/保証人(不要|なし|無し)/, "no-guarantor"], [/即入居/, "immediate"], [/家具(家電)?付き?|家電付き?/, "furnished"], [/フリーレント/, "free-rent"], [/(ネット|インターネット|Wi-?Fi)\s*無料/i, "wifi"], [/外国(人|籍)/, "foreigner-ok"], [/高齢(者|の方)/, "senior-ok"], [/生活保護/, "welfare-ok"], [/ルームシェア/, "roomshare-ok"], [/楽器/, "instrument-ok"], [/女性専用/, "women-only"], [/(事務所|店舗)(利用)?(可|OK)/i, "office-ok"], [/大型車/, "large-vehicle"], [/24時間/, "anytime-access"], [/家庭菜園|畑として/, "farming-ok"]];
  const features = FEATURE_WORDS.filter(([pattern]) => pattern.test(text)).map(([, id]) => id).filter((id) => !rentish ? ["diy-ok", "farming-ok"].includes(id) : true);
  if (features.length) set("features", features, "こだわり条件", features.map(featureLabel).join("・"));

  // 価格と、所有者が負担する費用
  const mentions = rentish ? [] : moneyMentions(text);
  for (const mention of mentions) {
    const before = text.slice(Math.max(0, mention.index - 12), mention.index).split(/[。\n]/).pop() || "";
    const after = text.slice(mention.index + mention.raw.length, mention.index + mention.raw.length + 10).split(/[。\n]/)[0];
    const isSalePrice = /^(円)?(で|なら|でも)(譲|売|手放|お譲|いい|良い|かまわ|OK)/.test(after);
    if (!isSalePrice && /負担|費用|撤去|解体|片付け|お付け|付けます|出します|支払/.test(before + after)) {
      if (!("ownerContributionText" in patch) && mention.yen > 0) set("ownerContributionText", formatYen(mention.yen), "所有者の費用負担", formatYen(mention.yen));
    } else if (!("priceText" in patch)) {
      set("priceText", formatYen(mention.yen), "希望価格", formatYen(mention.yen));
    }
  }
  if (!rentish && !("priceText" in patch) && has(text, /無償で|タダで|ただで|無料で|差し上げ|あげます|譲ります|もらって(ほしい|ください)/)) set("priceText", "0円", "希望価格");

  // 間取り・面積・築年・構造
  const plan = parseFloorPlan(text);
  if (plan) set("floorPlan", plan, "間取り");
  for (const match of text.matchAll(/(土地|敷地|宅地|建物|延床|延べ床|延べ|床面積|家)?[^\d。、\n]{0,6}?(\d+(?:\.\d+)?)\s*(坪|㎡|m2|m²|平米|平方メートル)/gi)) {
    const area = parseArea(`${match[2]}${match[3]}`);
    const word = match[1] || "";
    const key: keyof ListingDraft | null = /建物|延|床|家/.test(word) ? "buildingArea" : /土地|敷地|宅地/.test(word) ? "landArea" : null;
    const target = key ?? (!("landArea" in patch) ? "landArea" : !("buildingArea" in patch) ? "buildingArea" : null);
    if (target && !(target in patch)) set(target, area, target === "landArea" ? "土地面積（㎡）" : "建物面積（㎡）", `${area}㎡${match[3] === "坪" ? `（${match[2]}坪）` : ""}`);
  }
  if (has(text, /築\d+年|昭和\d+年|平成\d+年|令和\d+年|(19|20)\d{2}年(頃|ごろ)?(に)?(建|築)/)) {
    const source = text.match(/築\d+年|昭和(\d+|元)年|平成(\d+|元)年|令和(\d+|元)年|(19|20)\d{2}年/)?.[0] || "";
    const year = parseBuiltYear(source, thisYear);
    if (year) set("builtYear", year, "築年");
  }
  if (has(text, /鉄筋|RC造|コンクリート造/i)) set("structure", "鉄筋コンクリート造", "構造");
  else if (has(text, /鉄骨/)) set("structure", "鉄骨造", "構造");
  else if (has(text, /木造/)) set("structure", "木造", "構造");
  if (has(text, /すぐ(に)?住める|リフォーム済|改装済|リノベ(ーション)?済/)) set("buildingState", "すぐ住める", "建物の状態");
  else if (has(text, /解体前提|取り壊し|古家付き土地|建物は(使えない|ボロボロ)/)) set("buildingState", "解体前提・古家付き土地", "建物の状態");

  // 今の状態
  if (has(text, /誰も住んで(い)?ない|空き家|空いて(い)?る/)) set("occupancy", "空き家", "現況");
  else if (has(text, /住んで(い)?ます|居住中|住んでいる/)) set("occupancy", "居住中", "現況");
  const vacant = text.match(/(\d+)\s*年(くらい|ほど|ぐらい|以上)?\s*(前から)?(空き家|空いて|誰も住んで|放置)/);
  const notes: string[] = [];
  if (vacant) notes.push(`空き家になって約${vacant[1]}年`);
  if (has(text, /家具|家財|荷物|残置物|物が残|ものが残|仏壇/)) {
    const leftovers = has(text, /(家具|家財|荷物|残置物)[^。]{0,6}(なし|ない|ありません|片付け済|撤去済)|空っぽ|何も(残って)?ない/) ? "なし"
      : has(text, /処分(します|予定|して)|片付けます|撤去します/) ? "あり（処分予定）"
      : has(text, /そのまま/) ? "あり（そのまま引き渡し）" : "あり";
    set("leftovers", leftovers, "残置物");
  }
  if (has(text, /雨漏り/)) set("roofLeak", has(text, /雨漏り[^。]{0,4}(なし|ない|ありません|しない)/) ? "なし" : has(text, /雨漏り[^。]{0,8}(直し|修理|修繕)(た|済)/) ? "過去にあり（修繕済み）" : "あり", "雨漏り");
  if (has(text, /シロアリ|白蟻/)) set("termite", has(text, /(シロアリ|白蟻)[^。]{0,4}(なし|ない|ありません)/) ? "なし" : has(text, /(駆除済|駆除した)/) ? "過去にあり（駆除済み）" : "あり", "シロアリ被害");
  if (has(text, /再建築不可|再建築できない/)) set("rebuild", "再建築不可", "再建築");
  if (has(text, /都市ガス/)) set("gas", "都市ガス", "ガス"); else if (has(text, /プロパン|LPガス/i)) set("gas", "プロパンガス", "ガス"); else if (has(text, /オール電化/)) set("gas", "オール電化", "ガス");
  const utilities: string[] = [];
  if (has(text, /上下水道|公共下水|下水道/)) utilities.push("上下水道");
  if (has(text, /浄化槽/)) utilities.push("浄化槽");
  if (has(text, /井戸/)) utilities.push("井戸");
  if (has(text, /汲み取り|くみ取り/)) utilities.push("汲み取り式トイレ");
  if (utilities.length) set("utilities", utilities.join("・"), "水まわり");
  const cars = text.match(/(車|駐車)[^。]{0,8}?(\d+)\s*台/) || text.match(/(\d+)\s*台(分)?(停め|とめ|駐車)/);
  if (cars) set("parking", `あり（${cars[2] ?? cars[1]}台）`, "駐車場");
  else if (has(text, /駐車場(なし|はない|はありません)/)) set("parking", "なし", "駐車場");
  else if (has(text, /駐車場(あり|がある|もある)|車を?停め/)) set("parking", "あり", "駐車場");
  const station = text.match(/([^\s、。]{1,10}駅)[^。]{0,4}(徒歩|歩いて|車で|車)\s*(\d+)\s*分/);
  if (station) set("access", `${station[1]}から${/徒歩|歩/.test(station[2]) ? "徒歩" : "車で"}約${station[3]}分`, "交通");

  // 相続など（特記事項）
  const tags = new Set(draft.specialNoteTags || []);
  const before = tags.size;
  if (has(text, /相続|親から|父から|母から|祖父|祖母|亡くなった|実家/)) {
    tags.add("inheritance");
    if (has(text, /相続登記(は)?(済|終わ|して(あ|い)ます)|名義(は)?(変更済|私に)/)) set("inheritanceRegistration", "相続登記済み", "相続登記");
    else if (has(text, /相続登記(が|は)?(まだ|していない|未)|名義(が|は)?(まだ|親の|父の|母の|祖)/)) set("inheritanceRegistration", "相続登記未了", "相続登記");
  }
  if (has(text, /私道/)) tags.add("private-road");
  if (has(text, /境界(が|は)?(未確定|決まって(い)?ない|はっきりしない)/)) { tags.add("boundary-unconfirmed"); set("boundary", "未確定", "境界"); }
  if (has(text, /市街化調整区域|調整区域/)) tags.add("urbanization-control");
  if (has(text, /農地|畑|田んぼ/)) tags.add("farmland");
  if (has(text, /傾斜|坂の上|斜面/)) tags.add("slope");
  if (has(text, /抵当権/)) tags.add("mortgage");
  if (patch.leftovers && patch.leftovers !== "なし") tags.add("leftover-items");
  if (patch.rebuild === "再建築不可") tags.add("no-rebuild");
  if (tags.size !== before) set("specialNoteTags", [...tags], "特記事項", specialNoteLabels([...tags]).join("・"));
  if (notes.length) set("notes", notes.join("。"), "その他", notes.join("。"));

  return { patch, findings };
}

/*
 * 物件ページや販売図面の「項目：値」形式（例：「価格：980万円」「所在地 茨城県笠間市平町123」）の読み取り。
 * 不動産サイトの表をコピーして貼り付けたときや、自社サイトから取り込んだときに使う。
 */
const LABELS: { pattern: RegExp; key: keyof ListingDraft | "address" | "note" | "lease" | "rentPrice" | "depositKey"; label: string }[] = [
  { pattern: /^(販売価格|売買価格|価格|売出価格|希望価格)/, key: "priceText", label: "希望価格" },
  { pattern: /^(賃料|家賃|月額賃料)/, key: "rentPrice", label: "家賃・賃料" },
  { pattern: /^(管理費|共益費|管理費・共益費|管理費等)/, key: "managementFeeText", label: "共益費・管理費" },
  { pattern: /^敷金[・\/／]礼金/, key: "depositKey", label: "敷金・礼金" },
  { pattern: /^(敷金|保証金)/, key: "depositText", label: "敷金" },
  { pattern: /^礼金/, key: "keyMoneyText", label: "礼金" },
  { pattern: /^(入居可能時期|入居時期|入居可能日)/, key: "availableFrom", label: "入居時期" },
  { pattern: /^(契約の種類|契約形態|契約種別|借家契約|賃貸借契約)/, key: "lease", label: "契約の種類" },
  { pattern: /^(契約期間)/, key: "contractTerm", label: "契約期間" },
  { pattern: /^(物件所在地|所在地|住所|所在)/, key: "address", label: "所在地" },
  { pattern: /^(物件種目|物件種別|種目|種別|物件の種類)/, key: "propertyType", label: "物件種別" },
  { pattern: /^間取り?/, key: "floorPlan", label: "間取り" },
  { pattern: /^(建物面積|延床面積|延べ床面積|延面積|専有面積|床面積)/, key: "buildingArea", label: "建物面積（㎡）" },
  { pattern: /^(土地面積|敷地面積|地積)/, key: "landArea", label: "土地面積（㎡）" },
  { pattern: /^(築年月|建築年月|築年数|完成時期|竣工|建築時期|築年)/, key: "builtYear", label: "築年" },
  { pattern: /^(建物構造|構造)/, key: "structure", label: "構造" },
  { pattern: /^駐車場/, key: "parking", label: "駐車場" },
  { pattern: /^現況/, key: "occupancy", label: "現況" },
  { pattern: /^(引渡し?時期|引き?渡し|入居時期)/, key: "handover", label: "引渡し" },
  { pattern: /^用途地域/, key: "zoning", label: "用途地域" },
  { pattern: /^(設備|設備・条件|ライフライン)/, key: "utilities", label: "設備" },
  { pattern: /^(交通|アクセス|最寄り?駅)/, key: "access", label: "交通" },
  { pattern: /^(土地権利|権利)/, key: "rights", label: "権利" },
  { pattern: /^(固定資産税|税額)/, key: "taxAmount", label: "税額" },
  { pattern: /^(セールスポイント|物件の特徴|おすすめポイント|アピールポイント|物件紹介|コメント|担当者コメント)/, key: "description", label: "物件説明" },
  { pattern: /^(接道状況|接道|地目|都市計画|私道負担|備考|特記事項|その他)/, key: "note", label: "その他" },
];
const TYPE_MAP: [RegExp, string][] = [[/マンション/, "マンション"], [/古民家/, "古民家"], [/(売?土地|更地)/, "土地"], [/(一戸建|戸建|住宅|平屋)/, "戸建て"], [/店舗|事務所/, "店舗"], [/倉庫|工場/, "倉庫"]];

export function parseLabeledText(input: string, thisYear = new Date().getFullYear()): ParseResult {
  const patch: Partial<ListingDraft> = {};
  const findings: Finding[] = [];
  const notes: string[] = [];
  const set = (key: keyof ListingDraft, value: string, label: string, shown = value) => { if (!value || key in patch) return; (patch as Record<string, unknown>)[key] = value; findings.push({ key, label, value: shown }); };
  const TYPE_RENT: [RegExp, string][] = [[/アパート/, "アパート"], [/マンション/, "マンション"], [/古民家/, "古民家"], [/(一戸建|戸建|貸家)/, "戸建て"]];
  const lines = n(input).replace(/(\d),(?=\d{3})/g, "$1").split(/\n+/).map((line) => line.trim()).filter(Boolean);
  for (let i = 0; i < lines.length; i += 1) {
    // 「項目：値」「項目 値」「項目<タブ>値」、または次の行が値
    const match = lines[i].match(/^([^：:\t ]{2,12})\s*[：:\t ]\s*(.+)$/) || (LABELS.some((l) => l.pattern.test(lines[i])) && lines[i].length <= 12 && lines[i + 1] ? [lines[i], lines[i], lines[i + 1]] : null);
    if (!match) continue;
    const [, name, rawValue] = match;
    const rule = LABELS.find((l) => l.pattern.test(name));
    if (!rule) continue;
    if (match[0] === lines[i] && rawValue === lines[i + 1]) i += 1;
    const value = rawValue.replace(/\s*(※.*)?$/, "").trim().slice(0, 300);
    if (!value || /^[-－―ー]$/.test(value)) continue;
    switch (rule.key) {
      case "priceText": { const yen = parsePriceText(value.split(/[（(（]/)[0]); if (yen !== null) set("priceText", formatYen(yen), rule.label); break; }
      case "rentPrice": { const yen = parsePriceText(value.split(/[（(（/／]/)[0]); if (yen !== null) { set("priceText", formatYen(yen), rule.label); set("listingGroup", "rent", "載せるもの", "部屋・家を貸す"); } break; }
      case "lease": { const lease = /定期/.test(value) ? "fixed" : /普通/.test(value) ? "ordinary" : ""; if (lease) set("leaseType", lease, rule.label, lease === "fixed" ? "定期借家" : "普通借家"); break; }
      case "depositKey": { const [d, k] = value.split(/[\/／・]/); if (d) set("depositText", d.trim().replace(/^-$/, "なし"), "敷金"); if (k) set("keyMoneyText", k.trim().replace(/^-$/, "なし"), "礼金"); break; }
      case "address": {
        const prefecture = PREFECTURES.find((name) => value.startsWith(name)) || "";
        const rest = value.slice(prefecture.length);
        const city = rest.match(/^(.{1,6}?郡.{1,6}?[町村]|.{1,8}?市.{1,6}?区|.{1,8}?[市区町村])/)?.[1] || "";
        if (prefecture) set("prefecture", prefecture, "都道府県");
        if (city) { set("municipality", city, "市区町村"); const detail = rest.slice(city.length).trim(); if (detail) set("detailAddress", detail, "詳しい住所（非公開）"); }
        break;
      }
      case "propertyType": { const type = (/賃貸|貸家|アパート/.test(value) ? TYPE_RENT : TYPE_MAP).find(([pattern]) => pattern.test(value))?.[1]; if (type) set("propertyType", type, rule.label); if (/賃貸|貸家|アパート/.test(value)) set("listingGroup", "rent", "載せるもの", "部屋・家を貸す"); break; }
      case "floorPlan": set("floorPlan", parseFloorPlan(value) || value.slice(0, 20), rule.label); break;
      case "buildingArea": case "landArea": { const area = parseArea(value); if (area) set(rule.key, area, rule.label, `${area}㎡`); break; }
      case "builtYear": set("builtYear", parseBuiltYear(value, thisYear), rule.label); break;
      case "structure": set("structure", value.slice(0, 40), rule.label); break;
      case "parking": set("parking", /^(有|あり|空有|有り)/.test(value) ? "あり" + (value.match(/(\d+)\s*台/) ? `（${value.match(/(\d+)\s*台/)![1]}台）` : "") : /^(無|なし|無し)/.test(value) ? "なし" : value.slice(0, 60), rule.label); break;
      case "occupancy": set("occupancy", /空/.test(value) ? "空き家" : /居住/.test(value) ? "居住中" : /賃貸/.test(value) ? "賃貸中" : "その他", rule.label); break;
      case "note": notes.push(`${name}：${value}`); break;
      default: set(rule.key as keyof ListingDraft, value, rule.label);
    }
  }
  if (notes.length) { patch.notes = notes.join("。"); findings.push({ key: "notes", label: "その他", value: notes.join("。") }); }
  return { patch, findings };
}

/** 文章から読み取れた項目だけを返す。「項目：値」形式の行を優先し、残りは自由な文章として読む。 */
export function parseListingText(input: string, draft: Pick<ListingDraft, "prefecture" | "propertyType" | "specialNoteTags">, thisYear = new Date().getFullYear()): ParseResult {
  const labeled = parseLabeledText(input, thisYear);
  const free = parseFreeText(input, draft, thisYear);
  const patch: Partial<ListingDraft> = { ...free.patch, ...labeled.patch };
  if (labeled.patch.notes && free.patch.notes) patch.notes = `${labeled.patch.notes}。${free.patch.notes}`;
  const findings = [...labeled.findings, ...free.findings.filter((f) => !(f.key in labeled.patch))];
  return { patch, findings };
}

/**
 * 掲載フォーム用：読み取った結果を、いま扱っている種類にそろえる。
 * 賃貸だけのときに「譲りたい」などと書かれていても種類は変えず、売買の金額・費用負担は使わない。
 */
export function parseForScope(input: string, draft: Parameters<typeof parseListingText>[1]): ParseResult {
  let result = parseListingText(input, draft);
  if (!ONLY_GROUP) return result;
  // 「貸す」「家賃」などの言葉がない文章も、賃貸の話として読み直す
  if (ONLY_GROUP === "rent" && !result.patch.listingGroup) result = parseListingText(`${input}\n賃貸`, draft);
  const drop = new Set<string>(["listingGroup"]);
  if (ONLY_GROUP !== "sale") {
    drop.add("ownerContributionText");
    if (result.findings.some((f) => f.key === "priceText" && f.label === "希望価格")) drop.add("priceText");
  }
  return { patch: Object.fromEntries(Object.entries(result.patch).filter(([key]) => !drop.has(key))) as Partial<ListingDraft>, findings: result.findings.filter((f) => !drop.has(String(f.key))) };
}

// 会話形式の掲載で、自由に書かれた文章から物件情報を読み取る。
// 例：「笠間市の実家。築40年くらいの平屋で4DK、0円で譲りたい。家具が残っていて、駐車場は2台」
// AI ではなくルールで読み取る（読めたものだけを返し、分からないものは会話で質問する）。
// 読み取った内容は必ず掲載者に確認してもらう前提。写真や文章から確認できない構造・設備は断定しない。
import { PREFECTURES } from "./constants";
import type { ListingDraft } from "./listingDraft";
import { IBARAKI_MUNICIPALITIES } from "./municipalities";
import { formatYen, parsePriceText } from "./price";
import { specialNoteLabels } from "./specialNotes";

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

/** 文章から読み取れた項目だけを返す。draft は今の下書き（都道府県の推定などに使う）。 */
export function parseListingText(input: string, draft: Pick<ListingDraft, "prefecture" | "propertyType" | "specialNoteTags">, thisYear = new Date().getFullYear()): ParseResult {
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

  // 物件種別
  const type = has(text, /古民家/) ? "古民家"
    : has(text, /マンション/) ? "マンション"
    : has(text, /店舗|お店|商店/) ? "店舗"
    : has(text, /倉庫|納屋/) && !has(text, /家|住宅/) ? "倉庫"
    : has(text, /更地|空き地|空地/) ? "空き地"
    : has(text, /土地(だけ|のみ)|土地を/) && !has(text, /家|建物|平屋/) ? "土地"
    : has(text, /一戸建て|戸建て|平屋|二階建て|2階建て|一軒家|実家|住宅|家/) ? "戸建て" : "";
  if (type) set("propertyType", type, "物件種別");

  // 価格と、所有者が負担する費用
  const mentions = moneyMentions(text);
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
  if (!("priceText" in patch) && has(text, /無償で|タダで|ただで|無料で|差し上げ|あげます|譲ります|もらって(ほしい|ください)/)) set("priceText", "0円", "希望価格");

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

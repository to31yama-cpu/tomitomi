// CSV（表計算ソフトや不動産業務システムから書き出したもの）からの一括登録。
// ポータル各社の入稿形式は加盟店向けで公開されていないため、決まった形式は求めず、
// 見出し（列名）を自動で対応づける。対応できない列は画面で選び直せる。
import { EMPTY_DRAFT, toSubmission, type ListingDraft } from "./listingDraft";
import { parseArea, parseBuiltYear, parseFloorPlan, parseLabeledText } from "./listingParser";
import { suggestDescription, suggestTitle } from "./listingWriter";
import { formatYen, parsePriceText } from "./price";

/** 文字コードを見分けて文字列にする（UTF-8 を試し、だめなら Shift_JIS。Excel の CSV は Shift_JIS が多い）。 */
export function decodeCsv(bytes: ArrayBuffer): string {
  const data = new Uint8Array(bytes);
  const start = data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf ? 3 : 0;
  try { return new TextDecoder("utf-8", { fatal: true }).decode(data.subarray(start)); }
  catch { return new TextDecoder("shift_jis").decode(data); }
}

/** CSV を行と列に分ける（ダブルクォート・改行を含む値・タブ区切りに対応）。 */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^﻿/, "");
  const firstLine = source.split(/\r?\n/, 1)[0] || "";
  const delimiter = (firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length ? "\t" : ",";
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) {
      if (ch === "\"" && source[i + 1] === "\"") { cell += "\""; i += 1; }
      else if (ch === "\"") quoted = false;
      else cell += ch;
    } else if (ch === "\"" && cell === "") quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && source[i + 1] === "\n") i += 1; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ""));
}

/** 取り込み先の項目。 */
export type Target = "skip" | "title" | "propertyType" | "priceText" | "ownerContributionText" | "address" | "prefecture" | "municipality" | "detailAddress"
  | "floorPlan" | "buildingArea" | "landArea" | "builtYear" | "structure" | "parking" | "occupancy" | "handover" | "zoning" | "utilities" | "access"
  | "rights" | "taxAmount" | "description" | "condition" | "notes" | "images" | "realEstateId" | "gas" | "leftovers" | "boundary" | "rebuild";

export const TARGET_LABELS: Record<Target, string> = {
  skip: "（使わない）", title: "物件名・タイトル", propertyType: "物件種別", priceText: "価格", ownerContributionText: "所有者の費用負担",
  address: "所在地（住所まるごと）", prefecture: "都道府県", municipality: "市区町村", detailAddress: "町名・番地（非公開）",
  floorPlan: "間取り", buildingArea: "建物面積", landArea: "土地面積", builtYear: "築年月", structure: "構造", parking: "駐車場", occupancy: "現況",
  handover: "引渡し", zoning: "用途地域", utilities: "設備", access: "交通", rights: "土地の権利", taxAmount: "税額", description: "物件説明・セールスポイント",
  condition: "建物の状態", notes: "備考", images: "写真のURL", realEstateId: "不動産ID", gas: "ガス", leftovers: "残置物", boundary: "境界", rebuild: "再建築",
};

const HEADER_RULES: [RegExp, Target][] = [
  [/^(物件名|物件タイトル|タイトル|建物名|名称)$/, "title"],
  [/(物件種目|物件種別|種目|種別|物件の種類)/, "propertyType"],
  [/(引取|撤去|費用負担|負担額)/, "ownerContributionText"],
  [/(販売価格|売買価格|売出価格|希望価格|^価格)/, "priceText"],
  [/^(都道府県|県)$/, "prefecture"],
  [/^(市区町村|市町村|市区郡町村)(名)?$/, "municipality"],
  [/(町名|番地|丁目|所在地[２2]|住所[２2])/, "detailAddress"],
  [/(物件所在地|所在地|住所|所在)/, "address"],
  [/間取/, "floorPlan"],
  [/(建物面積|延床|延べ床|延面積|専有面積|床面積)/, "buildingArea"],
  [/(土地面積|敷地面積|地積)/, "landArea"],
  [/(築年|建築年|完成|竣工)/, "builtYear"],
  [/構造/, "structure"],
  [/駐車/, "parking"],
  [/現況/, "occupancy"],
  [/(引渡|入居時期)/, "handover"],
  [/用途地域/, "zoning"],
  [/(設備|ライフライン)/, "utilities"],
  [/(交通|アクセス|最寄|沿線|駅)/, "access"],
  [/(土地権利|権利)/, "rights"],
  [/(固定資産税|税額)/, "taxAmount"],
  [/(セールスポイント|物件の特徴|おすすめ|アピール|コメント|紹介文|物件説明|説明)/, "description"],
  [/(建物の状態|状態)/, "condition"],
  [/(画像|写真|image|photo)/i, "images"],
  [/(不動産ID|不動産番号)/i, "realEstateId"],
  [/ガス/, "gas"],
  [/残置/, "leftovers"],
  [/境界/, "boundary"],
  [/再建築/, "rebuild"],
  [/(備考|特記|その他|接道|地目|都市計画)/, "notes"],
];

/** 見出しから取り込み先を推定する。 */
export function guessTarget(header: string): Target {
  const h = header.normalize("NFKC").replace(/[\s　（）()【】\[\]]/g, "");
  return HEADER_RULES.find(([pattern]) => pattern.test(h))?.[1] ?? "skip";
}

const TYPE_MAP: [RegExp, string][] = [[/マンション/, "マンション"], [/古民家/, "古民家"], [/(売?土地|更地|宅地)/, "土地"], [/(空き?地)/, "空き地"], [/(一戸建|戸建|住宅|平屋|家)/, "戸建て"], [/店舗|事務所/, "店舗"], [/倉庫|工場/, "倉庫"]];

export type RowResult = { draft: ListingDraft; images: string[]; errors: string[]; warnings: string[] };

/** 1行を下書きに変換する。mapping（と headers）は列と同じ長さ。見出しに「万円」「坪」とあれば、数字だけの値にその単位を付けて読む。 */
export function rowToDraft(cells: string[], mapping: Target[], base: Partial<ListingDraft> = {}, headers: string[] = []): RowResult {
  const draft: ListingDraft = { ...EMPTY_DRAFT, ...base, specialNoteTags: [], images: [] };
  const images: string[] = []; const errors: string[] = []; const warnings: string[] = []; const notes: string[] = [];
  mapping.forEach((target, i) => {
    const raw = (cells[i] || "").normalize("NFKC").trim();
    const unit = (headers[i] || "").normalize("NFKC");
    const value = /^\d+(\.\d+)?$/.test(raw) && /万円/.test(unit) ? `${raw}万円` : /^\d+(\.\d+)?$/.test(raw) && /坪/.test(unit) ? `${raw}坪` : raw;
    if (!value || target === "skip" || /^[-ー―－]$/.test(value)) return;
    switch (target) {
      case "propertyType": draft.propertyType = TYPE_MAP.find(([p]) => p.test(value))?.[1] || "その他"; break;
      case "priceText": { const yen = parsePriceText(value.split(/[（(]/)[0]); if (yen === null) errors.push(`価格「${value}」を読めません`); else draft.priceText = formatYen(yen); break; }
      case "ownerContributionText": { const yen = parsePriceText(value); if (yen) draft.ownerContributionText = formatYen(yen); break; }
      case "address": { const { patch } = parseLabeledText(`所在地：${value}`); Object.assign(draft, { prefecture: patch.prefecture || draft.prefecture, municipality: patch.municipality || draft.municipality, detailAddress: patch.detailAddress || draft.detailAddress }); if (!patch.municipality) warnings.push(`所在地「${value}」から市区町村を読めませんでした`); break; }
      case "floorPlan": draft.floorPlan = parseFloorPlan(value) || value.slice(0, 20); break;
      case "buildingArea": case "landArea": { const area = parseArea(value); if (area) draft[target] = area; else warnings.push(`${TARGET_LABELS[target]}「${value}」を読めません`); break; }
      case "builtYear": draft.builtYear = parseBuiltYear(value); break;
      case "parking": draft.parking = /^(有|あり|有り|空有)/.test(value) ? "あり" : /^(無|なし|無し)/.test(value) ? "なし" : value; break;
      case "occupancy": draft.occupancy = /空/.test(value) ? "空き家" : /居住/.test(value) ? "居住中" : /賃貸/.test(value) ? "賃貸中" : "その他"; break;
      case "images": images.push(...value.split(/[\s,;|、]+/).filter((u) => /^https?:\/\//i.test(u))); break;
      case "realEstateId": { const id = value.replace(/[^\d-]/g, ""); if (/^\d{13}-\d{4}$/.test(id)) draft.realEstateId = id; else warnings.push(`不動産ID「${value}」の形が違います（13桁-4桁）`); break; }
      case "notes": notes.push(value); break;
      default: (draft as Record<string, unknown>)[target] = value;
    }
  });
  if (notes.length) draft.notes = notes.join("。");
  if (!draft.municipality) errors.push("市区町村がありません");
  if (parsePriceText(draft.priceText) === null && !errors.some((e) => e.startsWith("価格"))) errors.push("価格がありません");
  if (!draft.title.trim()) draft.title = suggestTitle({ ...draft, appeal: "" });
  if (!draft.description.trim()) draft.description = suggestDescription({ ...draft, appeal: "" });
  return { draft, images: [...new Set(images)].slice(0, 20), errors, warnings };
}

/** サーバーへ送る形に。 */
export const rowSubmission = (result: RowResult, images: string[]) => ({ ...toSubmission({ ...result.draft, images }), entryMethod: "csv", importSource: "CSV一括登録" });

/** ひな形（見出しと記入例1行）。Excel で開けるよう BOM 付き UTF-8。 */
export const TEMPLATE_HEADERS = ["物件名", "物件種別", "価格", "所有者の費用負担", "所在地", "間取り", "建物面積", "土地面積", "築年月", "構造", "駐車場", "現況", "引渡し", "用途地域", "設備", "交通", "物件説明", "備考", "写真URL", "不動産ID"];
export const TEMPLATE_EXAMPLE = ["笠間市の平屋", "中古一戸建て", "980万円", "", "茨城県笠間市平町1234-5", "4DK", "86.5㎡", "320㎡", "1985年3月", "木造", "有 2台", "空家", "相談", "無指定", "上下水道・プロパンガス", "JR水戸線 笠間駅 徒歩15分", "南向きで日当たり良好。家庭菜園ができる広い庭付き。", "接道：南側公道4m", "https://example.com/photos/1.jpg https://example.com/photos/2.jpg", ""];
export function templateCsv(): string {
  const line = (cells: string[]) => cells.map((c) => /[",\n]/.test(c) ? `"${c.replace(/"/g, "\"\"")}"` : c).join(",");
  return "﻿" + line(TEMPLATE_HEADERS) + "\r\n" + line(TEMPLATE_EXAMPLE) + "\r\n";
}

// 掲載審査の自動チェック（仕様書 v0.2 の 6-2）。運営者の確認を助けるためのもので、公開の可否は運営者が決める。
// 将来 AI に置き換えられるよう、結果は { level, message } の一覧で返す。所有権や売却権限を証明するものではない。
import { missingForPublic } from "./validation.mjs";

const RENT = new Set(["rent", "share", "short-term", "space"]);
/** 不適切な表現の例（運用しながら追加する）。 */
const NG_WORDS = ["必ず儲か", "絶対に儲", "投資確実", "元本保証", "反社", "暴力団", "現金のみ手渡し", "前金のみ", "振込先変更", "LINEで連絡", "ラインで連絡"];
const CONTACT_PATTERNS = [/0\d{1,4}-?\d{1,4}-?\d{3,4}/, /[\w.+-]+@[\w-]+\.[\w.]+/, /https?:\/\/|www\./i, /(LINE|ライン)\s*(ID|ＩＤ|アイディー)/i];

const textOf = (p) => [p.title, p.description, p.condition, p.notes, p.disclosure, p.access, p.preferredUse].join("\n");

/** 物件1件の自動チェック結果。others は重複チェック用の他の物件。 */
export function reviewChecks(property, others = []) {
  const checks = [];
  const add = (level, message) => checks.push({ level, message });

  // 必須情報の不足
  for (const label of missingForPublic(property)) add("warn", `本公開に必要な項目が未入力：${label}`);
  if (!property.description?.trim()) add("info", "物件説明（推奨）が未入力です。");
  if (!property.images?.length) add("info", "写真がありません（写真なしでも掲載できます）。");

  // 価格と売買条件の整合性
  const text = textOf(property);
  const price = Number(property.price) || 0;
  if (property.category === "free" && price > 0) add("error", "区分が無償譲渡なのに価格が0円ではありません。");
  if (property.category === "owner-pays" && !(Number(property.ownerContribution) > 0)) add("warn", "区分が有償譲渡（引取り費用あり）ですが、引取り費用が入力されていません。");
  // 賃貸の条件
  if (RENT.has(property.category)) {
    const deposit = Number(property.deposit) || 0, keyMoney = Number(property.keyMoney) || 0, other = Number(property.otherInitialCost) || 0;
    if (price === 0) add("info", "家賃・賃料が0円です（無料で貸す物件か確認してください）。");
    if (price > 0 && deposit + keyMoney > price * 12) add("warn", "敷金・礼金が家賃の12か月分を超えています。");
    if (/初期費用(0|０|ゼロ)円|敷金礼金(0|０|なし)|敷礼(0|０|なし)/.test(text) && deposit + keyMoney + other > 0) add("warn", "本文では初期費用・敷金礼金が0円とありますが、金額の項目に入力があります（おとり広告の可能性）。");
    // 契約の種類と本文の食い違い（どちらの契約に当たるかは判断しない。掲載者に確かめるための印）
    if (property.category === "rent") {
      if (!property.leaseType) add("warn", "契約の種類（定期借家・普通借家）が選ばれていません。掲載者に選んでもらってください。");
      if (property.leaseType === "fixed" && /普通(建物)?(借家|賃貸借)|自動更新/.test(text + (property.contractTerm || ""))) add("warn", "契約の種類は「定期借家」ですが、本文か契約期間に普通借家・自動更新の言葉があります。掲載者に確認してください。");
      if (property.leaseType === "ordinary" && /定期(建物)?(借家|賃貸借)|更新(は)?(なし|ありません|しません)/.test(text + (property.contractTerm || ""))) add("warn", "契約の種類は「普通借家」ですが、本文か契約期間に定期借家・更新なしの言葉があります。掲載者に確認してください。");
      if (!["戸建て", "古民家", "店舗付き住宅"].includes(property.propertyType)) add("info", `一戸建て以外の種別です（${property.propertyType || "未入力"}）。この掲示板の対象か確認してください。`);
    }
    if (property.listingRole === "business") add("info", "業者の賃貸広告です。不動産の表示に関する公正競争規約（おとり広告の禁止・初期費用の表示）に沿っているか確認してください。");
  }

  // 不適切な表現・連絡先の書き込み（やり取りはトークで行うため）
  for (const word of NG_WORDS) if (text.includes(word)) add("error", `不適切な可能性のある表現：「${word}」`);
  if (CONTACT_PATTERNS.some((pattern) => pattern.test(text))) add("warn", "本文に電話番号・メールアドレス・URLのような文字があります（連絡先はトークで扱う方針）。");

  // 重複掲載の可能性
  const duplicate = others.find((other) => other.id !== property.id && !["closed", "rejected", "withdrawn"].includes(other.status) && other.municipality === property.municipality
    && (other.title.trim() === property.title.trim() || (property.images?.length && property.images.some((image) => other.images?.includes(image)))));
  if (duplicate) add("warn", `重複掲載の可能性：「${duplicate.title}」（${duplicate.municipality}）`);
  const similar = !duplicate && property.ownerUserId && others.find((other) => other.id !== property.id && other.ownerUserId === property.ownerUserId && ["pending", "public"].includes(other.status)
    && other.municipality === property.municipality && other.category === property.category && Number(other.price) === Number(property.price) && other.propertyType === property.propertyType
    && (other.floorPlan || "") === (property.floorPlan || "") && (other.buildingArea || "") === (property.buildingArea || ""));
  if (similar) add("info", `同じ投稿者の、条件がそろった物件があります：「${similar.title}」。別の部屋なら問題ありません（タイトルや説明で部屋の違いが分かるか確認）。`);
  const sameId = property.realEstateId && others.find((other) => other.id !== property.id && other.realEstateId === property.realEstateId && !["closed", "rejected", "withdrawn"].includes(other.status));
  if (sameId) add("warn", `同じ不動産IDの物件がすでにあります：「${sameId.title}」`);

  // 相続・共有・代理などの注意事項（必要に応じて追加資料を求める）
  const tags = property.specialNoteTags || [];
  if (tags.includes("inheritance") || /相続/.test(text) || /未登記|未了/.test(property.inheritanceRegistration || "")) add("warn", "相続が関係する物件です。必要に応じて相続関係資料・登記事項証明書の提出を求めてください。");
  if (property.listingRole === "authorized-agent") add("warn", "代理掲載です。必要に応じて委任状の提出を求めてください。");
  if (/共有/.test(text + (property.rights || ""))) add("warn", "共有名義の可能性があります。必要に応じて共有者の同意資料を求めてください。");

  // 物件説明の矛盾（例）
  if (/雨漏りなし|雨漏りはありません/.test(text) && /あり/.test(property.roofLeak || "")) add("warn", "説明では「雨漏りなし」ですが、雨漏りの項目が「あり」です。");
  if (/再建築可/.test(text) && /不可/.test(property.rebuild || "") ) add("warn", "説明と再建築可否の項目が食い違っています。");
  if (property.propertyType === "土地" || property.propertyType === "空き地") { if (property.floorPlan?.trim()) add("info", "土地の物件に間取りが入力されています。"); }

  return checks;
}

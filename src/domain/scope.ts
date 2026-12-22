import type { Category } from "./types";
import { featuresFor, GROUP_TABS, type FeatureDefinition } from "./rent";

/**
 * 掲示板で扱う種類（v6/rent：空き家の一戸建てを貸す「賃貸」だけ）。
 * 売買・譲渡だけの版は v5/pc-simplify。種類を増やすときは "sale" "share" "short-term" "space" を足す
 * （入力欄・検索条件・表示のコードは残してある。サーバーもほかの種類の掲載を受け付けられる）。
 */
export const ACTIVE_GROUPS: string[] = ["rent"];

/** 扱う種類が1つだけならその種類（画面では種類を選ばせず、検索もこの種類にそろえる） */
export const ONLY_GROUP = ACTIVE_GROUPS.length === 1 ? ACTIVE_GROUPS[0] : "";
/** 売買・譲渡だけを扱っているか（画面の言葉を切り替えるのに使う） */
export const SALE_ONLY_MODE = ONLY_GROUP === "sale";
/** 空き家の一戸建ての賃貸だけを扱っているか（画面の言葉・物件種別・こだわり条件を切り替えるのに使う） */
export const RENT_ONLY_MODE = ONLY_GROUP === "rent";

/** 賃貸だけのときの物件種別。アパート・マンションの部屋は対象にしない。 */
export const RENT_HOME_TYPES = ["戸建て", "古民家", "店舗付き住宅"];

const ACTIVE_CATEGORIES = new Set<Category>(GROUP_TABS.filter((tab) => ACTIVE_GROUPS.includes(tab.id)).flatMap((tab) => tab.categories));

/** この物件の種類をいま掲示板で扱っているか */
export const inScope = (p: { category: Category }) => ACTIVE_CATEGORIES.has(p.category);

/** 画面に出す種類のタブ（「すべて」＋扱っている種類） */
export const SCOPE_TABS = GROUP_TABS.filter((tab) => !tab.id || ACTIVE_GROUPS.includes(tab.id));

/** 一戸建ての空き家を貸すときに先に出すこだわり条件（この順）と、集合住宅向けなので出さないもの */
const HOME_FEATURES_FIRST = ["diy-ok", "pet-ok", "farming-ok", "office-ok", "immediate", "no-guarantor"];
const HOME_FEATURES_HIDDEN = ["free-rent", "wifi", "roomshare-ok"];
/** 画面で選べるこだわり条件（保存済みの値はどれも表示できる） */
export function shownFeatures(category: string): FeatureDefinition[] {
  const list = featuresFor(category);
  if (!RENT_ONLY_MODE || category !== "rent") return list;
  const order = (id: string) => { const i = HOME_FEATURES_FIRST.indexOf(id); return i < 0 ? HOME_FEATURES_FIRST.length : i; };
  return list.filter((f) => !HOME_FEATURES_HIDDEN.includes(f.id)).sort((a, b) => order(a.id) - order(b.id));
}

/** サイトの説明（ヘッダーの小さい文字・タイトルなど） */
export const SITE_TAGLINE = RENT_ONLY_MODE ? "空き家の一戸建て賃貸の掲示板" : SALE_ONLY_MODE ? "家・土地の売買・譲渡の掲示板" : "家・部屋・土地の掲示板";

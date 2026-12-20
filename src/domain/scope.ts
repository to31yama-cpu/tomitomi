import type { Category } from "./types";
import { GROUP_TABS } from "./rent";

/**
 * 掲示板で扱う種類（2026-12：まずは「売買・譲渡」だけに絞る）。
 * 賃貸などを戻すときは ACTIVE_GROUPS に "rent" "share" "short-term" "space" を足すだけでよい
 * （賃貸の入力欄・検索条件・表示のコードは残してある。サーバーも賃貸の掲載を受け付けられる）。
 */
export const ACTIVE_GROUPS: string[] = ["sale"];

/** 売買・譲渡だけを扱っているか（画面の言葉を切り替えるのに使う） */
export const SALE_ONLY_MODE = ACTIVE_GROUPS.length === 1 && ACTIVE_GROUPS[0] === "sale";

const ACTIVE_CATEGORIES = new Set<Category>(GROUP_TABS.filter((tab) => ACTIVE_GROUPS.includes(tab.id)).flatMap((tab) => tab.categories));

/** この物件の種類をいま掲示板で扱っているか */
export const inScope = (p: { category: Category }) => ACTIVE_CATEGORIES.has(p.category);

/** 画面に出す種類のタブ（「すべて」＋扱っている種類） */
export const SCOPE_TABS = GROUP_TABS.filter((tab) => !tab.id || ACTIVE_GROUPS.includes(tab.id));

/** サイトの説明（ヘッダーの小さい文字・タイトルなど） */
export const SITE_TAGLINE = SALE_ONLY_MODE ? "家・土地の売買・譲渡の掲示板" : "家・部屋・土地の掲示板";

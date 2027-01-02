// ブラウザーのタブの題名。ページごとの題名（地域別ページなど）と、未読の件数をまとめて出す。
const DEFAULT_TITLE = "おうち掲示板｜家との新しい出会いを。";
let pageTitle = "";
let unread = 0;
const apply = () => { document.title = (unread > 0 ? `(${unread}) ` : "") + (pageTitle || DEFAULT_TITLE); };
/** ページ固有の題名を設定する。戻り値を呼ぶと元に戻る（useEffect の後片付けに使う）。 */
export function setPageTitle(title: string): () => void {
  pageTitle = title; apply();
  return () => { if (pageTitle === title) { pageTitle = ""; apply(); } };
}
export function setUnreadCount(count: number) { unread = count; apply(); }

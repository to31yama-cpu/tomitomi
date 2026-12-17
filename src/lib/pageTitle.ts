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

/**
 * 共有用のメタ情報（og:title・og:description）をページに合わせて書き換える。
 * ブラウザー内での共有・ブックマーク用。SNS のプレビュー（JavaScript を動かさない）に正しく出すには、
 * サーバー側でページごとに書き出す必要がある（TODO：要相談。サーバー処理の変更になるため未実装）。
 */
export function setShareMeta(title: string, description: string): () => void {
  const set = (selector: string, attr: string, key: string, value: string) => {
    let el = document.head.querySelector<HTMLMetaElement>(selector);
    if (!el) { el = document.createElement("meta"); el.setAttribute(attr, key); document.head.appendChild(el); }
    const before = el.content; el.content = value;
    return () => { el!.content = before; };
  };
  const undo = [
    set('meta[property="og:title"]', "property", "og:title", title),
    set('meta[property="og:description"]', "property", "og:description", description),
    set('meta[name="description"]', "name", "description", description),
  ];
  return () => undo.forEach((fn) => fn());
}

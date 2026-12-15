import { useEffect, useRef, useState, type ReactNode } from "react";
import { LEGAL } from "../domain/constants";
import { Link } from "./ui";

/** タブに常に出す件数バッジ（0件なら出さない）。 */
function CountBadge({ count, label }: { count: number; label: string }) {
  return count > 0 ? <b className="nav-count" aria-label={`${label}${count}件`}>{count > 99 ? "99+" : count}</b> : null;
}

export function Layout({ go, children, favoritesCount, unread, loggedIn }: { go: (to: string) => void; children: ReactNode; favoritesCount: number; unread: number; loggedIn: boolean }) {
  const moreRef = useRef<HTMLDetailsElement>(null);
  const [, setTick] = useState(0);
  const navGo = (to: string) => { if (moreRef.current) moreRef.current.open = false; go(to); setTick((n) => n + 1); };
  // 「その他」メニューは、外を押すか Esc で閉じる
  useEffect(() => {
    const close = (event: Event) => {
      const menu = moreRef.current; if (!menu?.open) return;
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !(event.target instanceof Node && menu.contains(event.target))) menu.open = false;
    };
    document.addEventListener("keydown", close); document.addEventListener("pointerdown", close);
    return () => { document.removeEventListener("keydown", close); document.removeEventListener("pointerdown", close); };
  }, []);
  const path = typeof window === "undefined" ? "/" : window.location.pathname;
  const here = (prefix: string) => prefix === "/" ? path === "/" : path.startsWith(prefix);
  const me = loggedIn ? "/mypage" : "/login";
  const items: { to: string; icon: string; label: string; count?: number; countLabel?: string; active: boolean }[] = [
    { to: "/", icon: "home", label: "ホーム", active: here("/") },
    { to: "/listings", icon: "search", label: "探す", active: here("/listings") },
    { to: "/submit", icon: "plus", label: "載せる", active: here("/submit") },
    { to: "/talks", icon: "talk", label: "トーク", count: unread, countLabel: "未読", active: here("/talks") },
    { to: "/favorites", icon: "heart", label: "お気に入り", count: favoritesCount, countLabel: "お気に入り", active: here("/favorites") },
    { to: me, icon: "person", label: loggedIn ? "マイページ" : "ログイン", active: here("/mypage") || here("/login") },
  ];
  return <div className="site">
    <a className="skip-link" href="#main-content">本文へ移動</a>
    <nav className="side-nav" aria-label="メインメニュー">
      <Link go={navGo} to="/" className="brand"><BrandMark/><strong>アキマッチ</strong></Link>
      {items.map((item) => <Link key={item.label} go={navGo} to={item.to} className={"side-nav-item" + (item.active ? " is-active" : "")} aria-current={item.active ? "page" : undefined}><NavIcon name={item.icon} filled={item.active && item.icon === "heart"}/><span>{item.label === "載せる" ? "物件を載せる" : item.label}</span>{item.count ? <CountBadge count={item.count} label={item.countLabel || ""}/> : null}</Link>)}
      <Link go={navGo} to="/discover" className={"side-nav-item" + (here("/discover") ? " is-active" : "")}><NavIcon name="cards"/><span>写真で見る</span></Link>
      <details className="nav-menu side-nav-more" ref={moreRef}><summary className="side-nav-item"><NavIcon name="menu"/><span>その他</span></summary><div className="nav-menu-panel"><Link go={navGo} to="/owners">載せたい方へ</Link><Link go={navGo} to="/buyers">探している方へ</Link><Link go={navGo} to="/articles">読みもの</Link><Link go={navGo} to="/faq">よくある質問</Link><Link go={navGo} to="/contact">お問い合わせ</Link></div></details>
      <p className="side-nav-note">安い家・部屋・土地の掲示板。<br/>個人も不動産会社も無料で載せられます。</p>
    </nav>
    <header className="header"><div className="header-inner">
      <Link go={navGo} to="/" className="brand"><BrandMark/><strong>アキマッチ</strong></Link>
      <div className="header-icons">
        <Link go={navGo} to="/favorites" aria-label="お気に入り" className="header-icon"><NavIcon name="heart"/><CountBadge count={favoritesCount} label="お気に入り"/></Link>
        <Link go={navGo} to="/talks" aria-label="トーク" className="header-icon"><NavIcon name="talk"/><CountBadge count={unread} label="未読"/></Link>
      </div>
    </div></header>
    <nav className="mobile-social-nav" aria-label="ショートカット">
      {items.filter((item) => item.icon !== "heart").map((item) => <Link key={item.label} go={navGo} to={item.to} aria-label={item.label} aria-current={item.active ? "page" : undefined} className={item.active ? "is-active" : ""}><NavIcon name={item.icon}/><small>{item.label}</small>{item.count ? <CountBadge count={item.count} label={item.countLabel || ""}/> : null}</Link>)}
    </nav>
    <div className="site-main">
      <div className="sample-banner">掲載例は架空のサンプルです</div>
      <main id="main-content" tabIndex={-1}>{children}</main>
      <footer className="footer"><div className="wrap footer-grid"><p className="footer-copy">{LEGAL}</p><div className="footer-links"><Link go={go} to="/owners">載せたい方へ</Link><Link go={go} to="/buyers">探している方へ</Link><Link go={go} to="/faq">よくある質問</Link><Link go={go} to="/contact">お問い合わせ</Link><Link go={go} to="/terms">利用規約</Link><Link go={go} to="/disclaimer">免責事項</Link><Link go={go} to="/privacy">個人情報の取扱い</Link><Link go={go} to="/admin">運営者エリア</Link></div></div><div className="wrap footer-bottom">© 2026 アキマッチ（試作版）<span>法的ページは仮文面です。本番運用前に専門家確認が必要です。</span></div></footer>
    </div>
  </div>;
}

/** ロゴ：間取り図の線（壁と、開いた戸口）。 */
function BrandMark() {
  return <span className="brand-mark" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 28 28"><path d="M3 25V3h22v22H17M11 25H3" fill="none" stroke="currentColor" strokeWidth="2.5"/><path d="M3 13h10V3" fill="none" stroke="currentColor" strokeWidth="2"/></svg></span>;
}

const ICONS: Record<string, string> = {
  search: "M11 5a6 6 0 1 0 0 12a6 6 0 1 0 0-12zM16 16l4 4",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  plus: "M5 4h14v16H5zM12 8v8M8 12h8",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  cards: "M7 4h12v14H7zM4 7v13h12",
  talk: "M4 5h16v11H9l-5 4z",
  person: "M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM4 21c1-4 4-6 8-6s7 2 8 6",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
};
/** メニューの線のアイコン（意味のあるところにだけ使う）。 */
function NavIcon({ name, filled = false }: { name: string; filled?: boolean }) {
  return <svg width="26" height="26" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]}/></svg>;
}

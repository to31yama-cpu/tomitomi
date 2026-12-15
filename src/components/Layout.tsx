import { useEffect, useRef, useState, type ReactNode } from "react";
import { LEGAL } from "../domain/constants";
import { Link } from "./ui";

/** タブに常に出す件数バッジ（0件なら出さない）。 */
function CountBadge({ count, label }: { count: number; label: string }) {
  return count > 0 ? <b className="nav-count" aria-label={`${label}${count}件`}>{count > 99 ? "99+" : count}</b> : null;
}

export function Layout({ go, children, favoritesCount, unread, loggedIn }: { go: (to: string) => void; children: ReactNode; favoritesCount: number; unread: number; loggedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const mobileNavRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const utilityMenuRef = useRef<HTMLDetailsElement>(null);
  const mobileGo = (to: string) => { setOpen(false); go(to); };
  const desktopGo = (to: string) => { if (utilityMenuRef.current) utilityMenuRef.current.open = false; go(to); };

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); menuButtonRef.current?.focus(); }
    };
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !mobileNavRef.current?.contains(target) && !menuButtonRef.current?.contains(target)) setOpen(false);
    };
    const closeOnNavigation = () => setOpen(false);
    const closeOnResize = () => { if (window.matchMedia("(min-width: 761px)").matches) setOpen(false); };
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOnOutsideClick);
    window.addEventListener("popstate", closeOnNavigation);
    window.addEventListener("resize", closeOnResize);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      window.removeEventListener("popstate", closeOnNavigation);
      window.removeEventListener("resize", closeOnResize);
    };
  }, [open]);
  return <div className="site">
    <div className="sample-banner">掲載例は架空サンプル</div>
    <a className="skip-link" href="#main-content">本文へ移動</a>
    <header className="header"><div className="header-inner">
      <Link go={desktopGo} to="/" className="brand"><BrandMark/><span><strong>アキマッチ</strong><small>安い家・部屋・土地の掲示板</small></span></Link>
      <nav className="nav desktop-nav" aria-label="メインメニュー">
        <div className="nav-primary"><Link go={desktopGo} to="/listings">物件を探す</Link><Link go={desktopGo} to="/discover">写真で見る</Link><Link go={desktopGo} to="/owners">載せたい方へ</Link></div>
        <div className="nav-utility">
          <Link go={desktopGo} to="/favorites">お気に入り<CountBadge count={favoritesCount} label="お気に入り"/></Link>
          <Link go={desktopGo} to="/talks">トーク<CountBadge count={unread} label="未読"/></Link>
          <Link go={desktopGo} to={loggedIn ? "/mypage" : "/login"}>{loggedIn ? "マイページ" : "ログイン"}</Link>
          <details className="nav-menu" ref={utilityMenuRef}><summary aria-label="その他のメニュー">その他</summary><div className="nav-menu-panel"><Link go={desktopGo} to="/articles">読みもの</Link><Link go={desktopGo} to="/faq">よくある質問</Link><Link go={desktopGo} to="/contact">お問い合わせ</Link></div></details>
          <Link go={desktopGo} to="/submit" className="button button-dark button-small">無料で載せる</Link>
        </div>
      </nav>
      <button ref={menuButtonRef} type="button" className="menu-button" onClick={() => setOpen((value) => !value)} aria-label={open ? "メニューを閉じる" : "メニューを開く"} aria-expanded={open} aria-controls="mobile-nav"><NavIcon name={open ? "close" : "menu"}/></button>
    </div>
      <nav ref={mobileNavRef} className="mobile-nav" id="mobile-nav" aria-label="メインメニュー" hidden={!open}><Link go={mobileGo} to="/listings">物件を探す</Link><Link go={mobileGo} to="/discover">写真で見る（スワイプ）</Link><Link go={mobileGo} to="/favorites">お気に入り（{favoritesCount}）</Link><Link go={mobileGo} to="/talks">トーク{unread > 0 ? `（未読${unread}）` : ""}</Link><Link go={mobileGo} to={loggedIn ? "/mypage" : "/login"}>{loggedIn ? "マイページ" : "ログイン・会員登録"}</Link><Link go={mobileGo} to="/owners">載せたい方へ</Link><Link go={mobileGo} to="/articles">読みもの</Link><Link go={mobileGo} to="/faq">よくある質問</Link><Link go={mobileGo} to="/contact">お問い合わせ</Link><Link go={mobileGo} to="/submit">無料で載せる</Link></nav>
    </header>
    <nav className="mobile-social-nav" aria-label="ショートカット">
      <Link go={go} to="/listings" aria-label="物件を探す"><NavIcon name="search"/><small>探す</small></Link>
      <Link go={go} to="/favorites" aria-label="お気に入り"><NavIcon name="heart"/><small>お気に入り</small><CountBadge count={favoritesCount} label="お気に入り"/></Link>
      <Link go={go} to="/submit" aria-label="物件を載せる"><NavIcon name="plus"/><small>載せる</small></Link>
      <Link go={go} to="/talks" aria-label="トーク"><NavIcon name="talk"/><small>トーク</small><CountBadge count={unread} label="未読"/></Link>
      <Link go={go} to={loggedIn ? "/mypage" : "/login"} aria-label={loggedIn ? "マイページ" : "ログイン"}><NavIcon name="person"/><small>{loggedIn ? "マイページ" : "ログイン"}</small></Link>
    </nav>
    <main id="main-content" tabIndex={-1}>{children}</main>
    <footer className="footer"><div className="wrap footer-grid"><div><div className="brand footer-brand"><BrandMark/><span><strong>アキマッチ</strong></span></div><p className="footer-copy">{LEGAL}</p></div><div className="footer-links"><Link go={go} to="/listings">物件一覧</Link><Link go={go} to="/owners">貸したい・売りたい方へ</Link><Link go={go} to="/buyers">探している方へ</Link><Link go={go} to="/contact">お問い合わせ</Link><Link go={go} to="/terms">利用規約</Link><Link go={go} to="/disclaimer">免責事項</Link><Link go={go} to="/privacy">個人情報の取扱い</Link><Link go={go} to="/admin">運営者エリア</Link></div></div><div className="wrap footer-bottom">© 2026 アキマッチ（試作版） <span>法的ページは仮文面です。本番運用前に専門家確認が必要です。</span></div></footer>
  </div>;
}

/** ロゴ：間取り図の線（壁と、開いた戸口）。 */
function BrandMark() {
  return <span className="brand-mark" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 28 28"><path d="M3 25V3h22v22H17M11 25H3" fill="none" stroke="currentColor" strokeWidth="2.5"/><path d="M3 13h10V3" fill="none" stroke="currentColor" strokeWidth="2"/></svg></span>;
}

const ICONS: Record<string, string> = {
  search: "M11 5a6 6 0 1 0 0 12a6 6 0 1 0 0-12zM16 16l4 4",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  plus: "M12 5v14M5 12h14",
  talk: "M4 5h16v11H9l-5 4z",
  person: "M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM4 21c1-4 4-6 8-6s7 2 8 6",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6L6 18",
};
/** メニューの線のアイコン（意味のあるところにだけ使う）。 */
function NavIcon({ name }: { name: string }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]}/></svg>;
}

import { LuHeart, LuHouse, LuLayers, LuMenu, LuMessageCircle, LuPlus, LuSearch, LuUserRound, LuX, LuEye } from "react-icons/lu";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LEGAL } from "../domain/constants";
import { Link } from "./ui";
import { RENT_ONLY_MODE, SALE_ONLY_MODE, SITE_TAGLINE } from "../domain/scope";

const OWNERS_LABEL = RENT_ONLY_MODE ? "家を貸したい方へ" : SALE_ONLY_MODE ? "売りたい・譲りたい方へ" : "貸したい・売りたい方へ";

/** タブに常に出す件数バッジ（0件なら出さない）。 */
function CountBadge({ count, label }: { count: number; label: string }) {
  return count > 0 ? <b className="nav-count" aria-label={`${label}${count}件`}>{count > 99 ? "99+" : count}</b> : null;
}

export function Layout({ go, children, favoritesCount, unread, loggedIn, preview = false, onEndPreview }: { go: (to: string) => void; children: ReactNode; favoritesCount: number; unread: number; loggedIn: boolean; preview?: boolean; onEndPreview?: () => void }) {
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
    {preview && <div className="preview-banner" role="note"><LuEye className="icon" aria-hidden="true"/><span><b>見学モード</b><span className="preview-banner-long">：ログインしなくても、マイページ・トーク・掲載フォームなどを架空の会員として見られます。送信・保存はできません。</span><span className="preview-banner-short">（保存はできません）</span></span><span className="preview-banner-actions"><Link go={go} to="/login">ログインする</Link><button type="button" className="text-link" onClick={onEndPreview}>見学をやめる</button></span></div>}
    <a className="skip-link" href="#main-content">本文へ移動</a>
    <header className="header"><div className="header-inner">
      <Link go={desktopGo} to="/" className="brand" aria-label="おうち掲示板 ホーム"><BrandMark/><span><strong className="brand-name">おうち掲示板</strong><small>{SITE_TAGLINE}</small></span></Link>
      <nav className="nav desktop-nav" aria-label="メインメニュー"><Link go={desktopGo} to="/" className="social-nav-item"><LuHouse className="icon" aria-hidden="true"/><small>ホーム</small></Link><Link go={desktopGo} to="/discover" className="social-nav-item"><LuLayers className="icon" aria-hidden="true"/><small>出会う</small></Link><Link go={desktopGo} to="/listings" className="social-nav-item"><LuSearch className="icon" aria-hidden="true"/><small>探す</small></Link><Link go={desktopGo} to="/favorites" className="social-nav-item"><LuHeart className="icon" aria-hidden="true"/><small>気になる</small><CountBadge count={favoritesCount} label="気になる"/></Link><Link go={desktopGo} to="/talks" className="social-nav-item"><LuMessageCircle className="icon" aria-hidden="true"/><small>トーク</small><CountBadge count={unread} label="未読"/></Link><Link go={desktopGo} to={loggedIn ? "/mypage" : "/login"} className="social-nav-item"><LuUserRound className="icon" aria-hidden="true"/><small>{loggedIn ? "マイページ" : "ログイン"}</small></Link><details className="nav-menu" ref={utilityMenuRef}><summary aria-label="その他のメニュー">•••</summary><div className="nav-menu-panel"><Link go={desktopGo} to="/owners">{OWNERS_LABEL}</Link><Link go={desktopGo} to="/articles">読みもの</Link><Link go={desktopGo} to="/faq">よくある質問</Link><Link go={desktopGo} to="/contact">お問い合わせ</Link></div></details><Link go={desktopGo} to="/submit" className="button button-dark button-small"><LuPlus className="icon" aria-hidden="true"/>掲載する</Link></nav>
      <button ref={menuButtonRef} type="button" className="menu-button" onClick={() => setOpen((value) => !value)} aria-label={open ? "メニューを閉じる" : "メニューを開く"} aria-expanded={open} aria-controls="mobile-nav">{open ? <LuX className="icon" aria-hidden="true"/> : <LuMenu className="icon" aria-hidden="true"/>}</button>
    </div>
      <nav ref={mobileNavRef} className="mobile-nav" id="mobile-nav" aria-label="メインメニュー" hidden={!open}><Link go={mobileGo} to="/listings">条件で探す</Link><Link go={mobileGo} to="/discover">家と出会う（1件ずつ見る）</Link><Link go={mobileGo} to="/favorites">気になる（{favoritesCount}件）</Link><Link go={mobileGo} to="/talks">トーク{unread > 0 ? `（未読${unread}）` : ""}</Link><Link go={mobileGo} to={loggedIn ? "/mypage" : "/login"}>{loggedIn ? "マイページ" : "ログイン・会員登録"}</Link><Link go={mobileGo} to="/owners">{OWNERS_LABEL}</Link><Link go={mobileGo} to="/articles">読みもの</Link><Link go={mobileGo} to="/faq">よくある質問</Link><Link go={mobileGo} to="/contact">お問い合わせ</Link><Link go={mobileGo} to="/submit">無料で掲載する</Link></nav>
    </header>
    <nav className="mobile-social-nav" aria-label="ショートカット"><Link go={go} to="/" aria-label="ホーム"><LuHouse className="icon" aria-hidden="true"/><small>ホーム</small></Link><Link go={go} to="/discover" aria-label="家と出会う"><LuLayers className="icon" aria-hidden="true"/><small>出会う</small></Link><Link go={go} to="/listings" aria-label="物件を探す"><LuSearch className="icon" aria-hidden="true"/><small>探す</small></Link><Link go={go} to="/favorites" aria-label="気になる"><LuHeart className="icon" aria-hidden="true"/><small>気になる</small><CountBadge count={favoritesCount} label="気になる"/></Link><Link go={go} to="/talks" aria-label="トーク"><LuMessageCircle className="icon" aria-hidden="true"/><small>トーク</small><CountBadge count={unread} label="未読"/></Link><Link go={go} to={loggedIn ? "/mypage" : "/login"} aria-label={loggedIn ? "マイページ" : "ログイン"}><LuUserRound className="icon" aria-hidden="true"/><small>{loggedIn ? "マイページ" : "ログイン"}</small></Link></nav>
    <main id="main-content" tabIndex={-1}>{children}</main>
    <footer className="footer"><div className="wrap footer-grid"><div><div className="brand footer-brand"><img className="brand-logo is-tile" src="/logo/ouchi-app-icon.svg" alt="" width="40" height="40"/><span><strong className="brand-name">おうち掲示板</strong></span></div><p className="footer-copy">{LEGAL}</p></div><div className="footer-links"><Link go={go} to="/listings">物件一覧</Link><Link go={go} to="/owners">{OWNERS_LABEL}</Link><Link go={go} to="/buyers">{RENT_ONLY_MODE ? "家を借りたい方へ" : "探している方へ"}</Link><Link go={go} to="/contact">お問い合わせ</Link><Link go={go} to="/terms">利用規約</Link><Link go={go} to="/disclaimer">免責事項</Link><Link go={go} to="/privacy">個人情報の取扱い</Link><Link go={go} to="/admin">運営者エリア</Link></div></div><div className="wrap footer-bottom">© 2026 おうち掲示板 · 試作版 <span>法的ページは仮文面です。本番運用前に専門家確認が必要です。</span></div></footer>
  </div>;
}

/**
 * ロゴマーク（docs/design/logo）。明るいテーマは深緑の家、暗いテーマは深緑のタイルに白い家（アプリアイコンと同じ形）。
 * ロゴの色は仕様どおり固定（#0B6B43・#FF8A00）。
 */
function BrandMark() {
  return <picture className="brand-logo">
    <source srcSet="/logo/ouchi-app-icon.svg" media="(prefers-color-scheme: dark)"/>
    <img src="/logo/ouchi-mark.svg" alt="" width="40" height="43"/>
  </picture>;
}

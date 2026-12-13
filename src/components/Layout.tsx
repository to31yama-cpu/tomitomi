import { useEffect, useRef, useState, type ReactNode } from "react";
import { LEGAL } from "../domain/constants";
import { Link } from "./ui";

export function Layout({ go, children }: { go: (to: string) => void; children: ReactNode }) {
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
      <Link go={desktopGo} to="/" className="brand"><span className="brand-mark">家</span><span><strong>家マッチ</strong><small>空き家マッチング</small></span></Link>
      <nav className="nav desktop-nav" aria-label="メインメニュー"><Link go={desktopGo} to="/" className="social-nav-item"><span aria-hidden="true">⌂</span><small>ホーム</small></Link><Link go={desktopGo} to="/discover" className="social-nav-item"><span aria-hidden="true">✦</span><small>出会う</small></Link><Link go={desktopGo} to="/listings" className="social-nav-item"><span aria-hidden="true">⌕</span><small>探す</small></Link><Link go={desktopGo} to="/favorites" className="social-nav-item"><span aria-hidden="true">♡</span><small>保存</small></Link><Link go={desktopGo} to="/talks" className="social-nav-item"><span aria-hidden="true">✉</span><small>トーク</small></Link><details className="nav-menu" ref={utilityMenuRef}><summary aria-label="その他のメニュー">•••</summary><div className="nav-menu-panel"><Link go={desktopGo} to="/owners">譲りたい方へ</Link><Link go={desktopGo} to="/articles">読みもの</Link><Link go={desktopGo} to="/faq">よくある質問</Link><Link go={desktopGo} to="/contact">お問い合わせ</Link></div></details><Link go={desktopGo} to="/submit" className="button button-dark button-small">＋ 投稿</Link></nav>
      <button ref={menuButtonRef} type="button" className="menu-button" onClick={() => setOpen((value) => !value)} aria-label={open ? "メニューを閉じる" : "メニューを開く"} aria-expanded={open} aria-controls="mobile-nav">{open ? "×" : "☰"}</button>
    </div>
      <nav ref={mobileNavRef} className="mobile-nav" id="mobile-nav" aria-label="メインメニュー" hidden={!open}><Link go={mobileGo} to="/discover">家と出会う</Link><Link go={mobileGo} to="/listings">条件で探す</Link><Link go={mobileGo} to="/favorites">気になるリスト</Link><Link go={mobileGo} to="/talks">トーク</Link><Link go={mobileGo} to="/owners">譲りたい方へ</Link><Link go={mobileGo} to="/articles">読みもの</Link><Link go={mobileGo} to="/faq">よくある質問</Link><Link go={mobileGo} to="/contact">お問い合わせ</Link><Link go={mobileGo} to="/submit">家をのせる</Link></nav>
    </header>
    <nav className="mobile-social-nav" aria-label="ショートカット"><Link go={go} to="/" aria-label="ホーム"><span aria-hidden="true">⌂</span><small>ホーム</small></Link><Link go={go} to="/discover" aria-label="家と出会う"><span aria-hidden="true">✦</span><small>出会う</small></Link><Link go={go} to="/listings" aria-label="物件を探す"><span aria-hidden="true">⌕</span><small>探す</small></Link><Link go={go} to="/favorites" aria-label="保存した家"><span aria-hidden="true">♡</span><small>保存</small></Link><Link go={go} to="/talks" aria-label="トーク"><span aria-hidden="true">✉</span><small>トーク</small></Link></nav>
    <main id="main-content" tabIndex={-1}>{children}</main>
    <footer className="footer"><div className="wrap footer-grid"><div><div className="brand footer-brand"><span className="brand-mark">家</span><span><strong>家マッチ</strong></span></div><p className="footer-copy">{LEGAL}</p></div><div className="footer-links"><Link go={go} to="/listings">物件一覧</Link><Link go={go} to="/owners">譲りたい方へ</Link><Link go={go} to="/buyers">探している方へ</Link><Link go={go} to="/contact">お問い合わせ</Link><Link go={go} to="/terms">利用規約</Link><Link go={go} to="/disclaimer">免責事項</Link><Link go={go} to="/privacy">個人情報の取扱い</Link><Link go={go} to="/admin">運営者エリア</Link></div></div><div className="wrap footer-bottom">© 2026 家マッチ · 試作版 <span>法的ページは仮文面です。本番運用前に専門家確認が必要です。</span></div></footer>
  </div>;
}

import { useEffect, useState, type ReactNode } from "react";
import { LEGAL } from "../types";
import { Link } from "../ui";

export function Layout({ go, children }: { go: (to: string) => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const mobileGo = (to: string) => { setOpen(false); go(to); };
  return <div className="site">
    <div className="sample-banner">試作版｜物件・掲載者・お問い合わせはすべて動作確認用です</div>
    <a className="skip-link" href="#main-content">本文へ移動</a>
    <header className="header"><div className="header-inner">
      <Link go={go} to="/" className="brand"><span className="brand-mark">家</span><span><strong>いばらき空き家つなぎ</strong><small>AKIYA · NEXT CHAPTER</small></span></Link>
      <nav className="nav desktop-nav"><Link go={go} to="/listings">物件を探す</Link><Link go={go} to="/owners">譲りたい方へ</Link><Link go={go} to="/buyers">探している方へ</Link><Link go={go} to="/articles">読みもの</Link><Link go={go} to="/faq">よくある質問</Link><Link go={go} to="/submit" className="button button-dark button-small">物件を掲載する</Link></nav>
      <button className="menu-button" onClick={() => setOpen(!open)} aria-label="メニュー" aria-expanded={open} aria-controls="mobile-nav">{open ? "閉じる" : "メニュー"}</button>
    </div>
      {open && <nav className="mobile-nav" id="mobile-nav"><Link go={mobileGo} to="/listings">物件を探す</Link><Link go={mobileGo} to="/owners">譲りたい方へ</Link><Link go={mobileGo} to="/buyers">探している方へ</Link><Link go={mobileGo} to="/wish">希望条件を登録</Link><Link go={mobileGo} to="/favorites">お気に入り</Link><Link go={mobileGo} to="/compare">比較</Link><Link go={mobileGo} to="/articles">読みもの</Link><Link go={mobileGo} to="/faq">よくある質問</Link><Link go={mobileGo} to="/submit">物件を掲載する</Link></nav>}
    </header>
    <main id="main-content" tabIndex={-1}>{children}</main>
    <footer className="footer"><div className="wrap footer-grid"><div><div className="brand footer-brand"><span className="brand-mark">家</span><span><strong>いばらき空き家つなぎ</strong><small>AKIYA · NEXT CHAPTER</small></span></div><p className="footer-copy">{LEGAL}</p></div><div className="footer-links"><Link go={go} to="/listings">物件一覧</Link><Link go={go} to="/owners">譲りたい方へ</Link><Link go={go} to="/buyers">探している方へ</Link><Link go={go} to="/contact">お問い合わせ</Link><Link go={go} to="/terms">利用規約</Link><Link go={go} to="/disclaimer">免責事項</Link><Link go={go} to="/privacy">個人情報の取扱い</Link><Link go={go} to="/admin">運営者エリア</Link></div></div><div className="wrap footer-bottom">© 2026 いばらき空き家つなぎ · 試作版 <span>法的ページは仮文面です。本番運用前に専門家確認が必要です。</span></div></footer>
  </div>;
}

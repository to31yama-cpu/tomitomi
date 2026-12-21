import { useEffect } from "react";
import { expectPreview } from "../lib/preview";
import { setRouteTitle, setUnreadCount } from "../lib/pageTitle";
import { Layout } from "../components/Layout";
import { propertyIdFromPath, renderRoute, routeTitleOf } from "./routes";
import { useMarketplace } from "./useMarketplace";
import { useRouter } from "./useRouter";
import { useToast } from "./useToast";
import { useAuth } from "./useAuth";

function App() {
  const [toast, setToast] = useToast();
  const m = useMarketplace(setToast);
  const { path, search, go } = useRouter(() => setToast(""));
  const auth = useAuth(m.favorites, m.setFavorites, (count) => {
    // サイト内のお知らせと、許可されていればブラウザーの通知
    setToast(`新着メッセージがあります（未読${count}件）。上の「トーク」から確認できます。`);
    try { if ("Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") new Notification("おうち掲示板", { body: "新着メッセージがあります", tag: "iematch-talk" }); } catch { /* ignore */ }
  }, m.savedSearches, m.setSavedSearches);
  // タブのタイトルに未読数を出す
  useEffect(() => { setUnreadCount(auth.unread); }, [auth.unread]);
  // タブのタイトルにページ名を出す
  useEffect(() => { setRouteTitle(routeTitleOf(path)); }, [path]);

  const detailId = propertyIdFromPath(path);
  const detail = detailId === undefined ? undefined : m.listed.find((p) => p.id === detailId);
  useEffect(() => { if (detail && !detail.summaryOnly && detail.status === "public") m.markViewed(detail.id); }, [detail?.id]);

  return <Layout go={go} favoritesCount={m.favorites.length} unread={auth.unread} loggedIn={Boolean(auth.user)} preview={auth.preview || (!auth.ready && expectPreview())} onEndPreview={() => { void auth.logout(); go("/"); }}>{renderRoute({ path, search, go, toast: setToast, m, detail, auth })}{toast && <div className="toast" role="status">{toast}</div>}</Layout>;
}

export default App;

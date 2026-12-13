import { useEffect, useState } from "react";

/** 現在のURL（パス＋クエリ）と、画面遷移用の go() を返す最小限のルーター。 */
export function useRouter(onNavigate?: () => void) {
  const [route, setRoute] = useState(window.location.pathname + window.location.search);

  useEffect(() => {
    const fn = () => setRoute(window.location.pathname + window.location.search);
    window.addEventListener("popstate", fn);
    return () => window.removeEventListener("popstate", fn);
  }, []);

  const go = (to: string) => {
    window.history.pushState({}, "", to);
    // 「#identity」などのページ内リンクは、表示後にその場所までスクロールする
    const [withoutHash, hash] = to.split("#");
    setRoute(withoutHash);
    onNavigate?.();
    if (hash) window.setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    else window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const path = route.split("?")[0];
  const search = route.includes("?") ? route.slice(route.indexOf("?")) : "";
  return { route, path, search, go };
}

// ログイン状態の管理。お気に入りはログインしなくても使え、ログインしたらアカウントへ引き継ぐ（マージ）。
// ログイン中はお気に入りの変更をアカウントにも保存し、トークの未読数を定期的に確認する。
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { AuthState, Member } from "../domain/types";
import { getAuth, listMyTalks, logout as sendLogout, mergeFavorites, mergeSavedSearches, putSavedSearches, saveFavorites } from "../lib/api";
import { migrateSavedSearches, type SavedSearch } from "../domain/savedSearch";
import { OPEN_PREVIEW, PREVIEW_MEMBER, PREVIEW_MEMBER_ID, previewTurnedOff, rememberMember, setPreviewActive, setPreviewTurnedOff } from "../lib/preview";

const EMPTY: AuthState = { user: null, googleEnabled: false, mailConfigured: false, devTools: false };

export function useAuth(favorites: string[], setFavorites: Dispatch<SetStateAction<string[]>>, onNewMessages?: (count: number) => void,
  savedSearches: SavedSearch[] = [], setSavedSearches?: Dispatch<SetStateAction<SavedSearch[]>>) {
  const [auth, setAuth] = useState<AuthState>(EMPTY);
  const [ready, setReady] = useState(false);
  const [unread, setUnread] = useState(0);
  const mergedFor = useRef("");
  const userId = auth.user?.id || "";
  /** 見学モードの架空の会員か（src/lib/preview.ts） */
  const preview = userId === PREVIEW_MEMBER_ID;
  /** アカウントと同期する相手（見学中は同期しない） */
  const syncId = preview ? "" : userId;

  // ログインしていないとき、見学モードが有効なら架空の会員として画面を見せる（送信・保存はしない）
  const applyAuth = (next: AuthState) => {
    const usePreview = !next.user && OPEN_PREVIEW && !previewTurnedOff();
    setPreviewActive(usePreview);
    rememberMember(Boolean(next.user));
    setAuth(usePreview ? { ...next, user: PREVIEW_MEMBER } : next);
    return usePreview ? null : next.user;
  };
  const refresh = async (): Promise<Member | null> => {
    try { return applyAuth(await getAuth()); }
    catch { return applyAuth(EMPTY); /* サーバーがない環境（静的ホスティング）ではログインなしで動く */ }
    finally { setReady(true); }
  };
  useEffect(() => { void refresh(); }, []);

  // ログインしたら、このブラウザーのお気に入りとアカウントのお気に入りを合わせる
  useEffect(() => {
    if (!syncId) { mergedFor.current = ""; return; }
    const userId = syncId;
    let active = true;
    mergeFavorites(favorites).then((result) => { if (!active) return; mergedFor.current = userId; setFavorites(result.favorites); }).catch(() => { mergedFor.current = userId; });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncId]);

  // ログイン中は、お気に入りの変更をアカウントにも保存する（少し待ってまとめて送る）
  useEffect(() => {
    if (!syncId || mergedFor.current !== syncId) return;
    const timer = window.setTimeout(() => { saveFavorites(favorites).catch(() => { /* 次の変更で再送 */ }); }, 600);
    return () => window.clearTimeout(timer);
  }, [favorites, syncId]);

  // 保存した検索条件も同じ：ログインしたら合わせ、ログイン中は変更をアカウントに保存する
  const searchesMergedFor = useRef("");
  useEffect(() => {
    if (!syncId || !setSavedSearches) { searchesMergedFor.current = ""; return; }
    const userId = syncId;
    let active = true;
    mergeSavedSearches(savedSearches)
      .then((result) => { if (!active) return; searchesMergedFor.current = userId; setSavedSearches(migrateSavedSearches(result.savedSearches)); })
      .catch(() => { searchesMergedFor.current = userId; });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncId]);
  useEffect(() => {
    if (!syncId || searchesMergedFor.current !== syncId) return;
    const timer = window.setTimeout(() => { putSavedSearches(savedSearches).catch(() => { /* 次の変更で再送 */ }); }, 600);
    return () => window.clearTimeout(timer);
  }, [savedSearches, syncId]);

  // トークの未読数（30秒ごと、画面が表示されているときだけ）
  const lastUnread = useRef<number | null>(null);
  const refreshUnread = async () => {
    if (!userId) { setUnread(0); lastUnread.current = null; return; }
    try {
      const next = (await listMyTalks()).unread;
      // 未読が増えたら知らせる（ページを開いた直後の件数では知らせない）
      if (lastUnread.current !== null && next > lastUnread.current) onNewMessages?.(next);
      lastUnread.current = next;
      setUnread(next);
    } catch { /* ignore */ }
  };
  useEffect(() => {
    void refreshUnread();
    if (!userId) return;
    // 画面を見ているときは20秒ごと、ほかのタブにいるときは1分ごとに確認する（ブラウザー通知のため）
    let ticks = 0;
    const timer = window.setInterval(() => { ticks += 1; if (document.visibilityState === "visible" || ticks % 3 === 0) void refreshUnread(); }, 20000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const setUser = (user: Member | null) => setAuth((current) => ({ ...current, user }));
  const logout = async () => {
    if (preview) { setPreviewTurnedOff(true); setPreviewActive(false); setUser(null); return; } // 見学をやめる
    try { await sendLogout(); } finally { setUser(null); }
  };
  /** 見学をやめた端末で、もう一度見学モードにする */
  const startPreview = () => { setPreviewTurnedOff(false); void refresh(); };

  return { ...auth, ready, unread, refresh, refreshUnread, setUser, logout, preview, startPreview };
}

export type Auth = ReturnType<typeof useAuth>;

// アプリ全体で共有するデータ（物件・お気に入り・問い合わせ等）と、その更新処理をまとめたフック。
// サーバーAPIに保存できなかった場合は、従来どおりブラウザー内に保存して画面を使い続けられるようにしています。
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { makeId, now } from "../domain/format";
import type { Inquiry, Property, PropertyDraft, Report } from "../domain/types";
import { ApiRequestError, recordView, sendLike, createProperty as sendProperty, getPublicProperties, submitInquiry as sendInquiry, submitReport as sendReport, updateOwnerProperty, uploadPropertyImage as sendPropertyImage } from "../lib/api";
import { loadFavorites, loadInquiries, loadProperties, loadRecent, loadReports, loadSearches, loadSkipped, loadSavedTalks, getClientId, persist, storageKeys, type SavedTalk } from "../lib/storage";

export type SaveResult = { storedOnServer: boolean; error: string };
export type AddPropertyResult = SaveResult & { id: string; code: string };
export type UpdatePropertyResult = SaveResult & { ok: boolean };

/**
 * サーバーに保存できた物件をブラウザー内（localStorage）に残すときは、編集コードと掲載者の連絡先を外す。
 * 共用パソコンや他のスクリプトから読み取られないようにするため。必要なときは編集コードでサーバーから取り直す。
 */
const withoutSecrets = (property: Property): Property => ({ ...property, editCode: "", contactName: "", contactEmail: "", contactPhone: "" });

const errorMessage = (error: unknown) => error instanceof Error ? error.message : "サーバーに接続できませんでした。";

/** state を作り、変わるたびに localStorage へ保存する。 */
function usePersistentState<T>(key: string, load: () => T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(load);
  useEffect(() => persist(key, value), [value]);
  return [value, setValue];
}

/**
 * サーバーへ送信し、成功したらその記録を、失敗したらブラウザー内で作った記録を一覧の先頭に入れる。
 * 問い合わせ・報告で共通の動き。
 */
async function submitWithFallback<T extends { id: string }>(send: () => Promise<T>, makeLocal: () => T, setList: Dispatch<SetStateAction<T[]>>): Promise<SaveResult> {
  try {
    const record = await send();
    setList((all) => [record, ...all.filter((entry) => entry.id !== record.id)]);
    return { storedOnServer: true, error: "" };
  } catch (error) {
    setList((all) => [makeLocal(), ...all]);
    return { storedOnServer: false, error: errorMessage(error) };
  }
}

export function useMarketplace(setToast: (message: string) => void) {
  const [properties, setProperties] = usePersistentState<Property[]>(storageKeys.properties, loadProperties);
  const [inquiries, setInquiries] = usePersistentState<Inquiry[]>(storageKeys.inquiries, loadInquiries);
  const [reports, setReports] = usePersistentState<Report[]>(storageKeys.reports, loadReports);
  const [favorites, setFavorites] = usePersistentState<string[]>(storageKeys.favorites, loadFavorites);
  const [savedSearches, setSavedSearches] = usePersistentState<string[]>(storageKeys.searches, loadSearches);
  const [recent, setRecent] = usePersistentState<string[]>(storageKeys.recent, loadRecent);
  const [skipped, setSkipped] = usePersistentState<string[]>(storageKeys.skipped, loadSkipped);

  // サーバーの公開物件を取り込む。APIが使えない環境（静的ホスティング等）ではサンプルのまま動く。
  useEffect(() => {
    let active = true;
    getPublicProperties().then((remote) => {
      if (!active) return;
      const remoteIds = new Set(remote.map((property) => property.id));
      setProperties((local) => [
        ...remote,
        ...local.filter((property) => property.isSample || !remoteIds.has(property.id)),
      ]);
    }).catch(() => { /* local demo data remains usable when the API is unavailable */ });
    return () => { active = false; };
  }, []);

  const [savedTalks, setSavedTalks] = usePersistentState<SavedTalk[]>(storageKeys.talks, loadSavedTalks);

  const setLikes = (id: string, likes: (current: number) => number) =>
    setProperties((all) => all.map((p) => p.id === id ? { ...p, likes: Math.max(0, likes(p.likes ?? 0)) } : p));

  /** お気に入り＝いいね。サンプル以外はサーバーで数え、返ってきた件数に合わせる。 */
  const toggleFavorite = (id: string) => {
    const liked = !favorites.includes(id);
    setFavorites((all) => liked ? [id, ...all.filter((x) => x !== id)] : all.filter((x) => x !== id));
    setLikes(id, (current) => current + (liked ? 1 : -1));
    const target = properties.find((p) => p.id === id);
    if (target && !target.isSample) sendLike(id, getClientId(), liked).then((likes) => setLikes(id, () => likes)).catch(() => { /* 表示上の件数はそのまま */ });
  };

  const uploadImage = (file: File) => sendPropertyImage(file);

  const addProperty = async (draft: Record<string, unknown>): Promise<AddPropertyResult> => {
    const id = makeId(); const code = Math.random().toString(36).slice(2, 12).toUpperCase();
    const images = Array.isArray(draft.images) ? (draft.images as string[]).map((x) => String(x).trim()).filter(Boolean).slice(0, 6) : [];
    const localRecord = { ...(draft as unknown as Property), id, images, availability: "open" as const, status: "pending" as const, isSample: false, editCode: code, createdAt: now(), views: 0 };
    try {
      const saved = await sendProperty(draft as unknown as PropertyDraft);
      const property = withoutSecrets(saved.property);
      setProperties((all) => [property, ...all.filter((item) => item.id !== property.id)]);
      return { id: property.id, code: saved.editCode, storedOnServer: true, error: "" };
    } catch (error) {
      setProperties((all) => [localRecord, ...all.filter((item) => item.id !== id)]);
      return { id, code, storedOnServer: false, error: errorMessage(error) };
    }
  };

  const updateProperty = async (id: string, code: string, data: Partial<Property>): Promise<UpdatePropertyResult> => {
    const target = properties.find((p) => p.id === id);
    try {
      const saved = await updateOwnerProperty(id, code, data, data.status === "withdrawn" ? "withdrawn" : undefined);
      setProperties((all) => all.map((p) => p.id === id ? withoutSecrets({ ...p, ...saved }) : p));
      return { ok: true, storedOnServer: true, error: "" };
    } catch (error) {
      if (error instanceof ApiRequestError && (error.status !== 404 || !target || target.editCode !== code)) return { ok: false, storedOnServer: false, error: error.message };
      if (!target || target.editCode !== code) return { ok: false, storedOnServer: false, error: "サーバーに接続できません。掲載者用編集コードを確認してください。" };
      setProperties((all) => all.map((p) => p.id === id ? { ...p, ...data, availability: data.availability ?? p.availability ?? "open", status: data.status === "withdrawn" ? "withdrawn" : "pending", editCode: code } : p));
      return { ok: true, storedOnServer: false, error: errorMessage(error) };
    }
  };

  const addInquiry = (item: Omit<Inquiry, "id" | "status" | "createdAt">) =>
    submitWithFallback(() => sendInquiry(item), () => ({ ...item, id: makeId(), status: "new" as const, createdAt: now() }), setInquiries);
  const addReport = (value: Omit<Report, "id" | "createdAt" | "handled">) =>
    submitWithFallback(() => sendReport(value), () => ({ ...value, id: makeId(), createdAt: now(), handled: false }), setReports);

  /** 物件詳細を開いたときの「最近見た物件」と閲覧数の更新。 */
  const markViewed = (id: string) => {
    setRecent((all) => [id, ...all.filter((x) => x !== id)].slice(0, 12));
    setProperties((all) => all.map((p) => p.id === id ? { ...p, views: p.views + 1 } : p));
    const target = properties.find((p) => p.id === id);
    // サーバーは同じ人の1時間以内の再訪を数えないので、返ってきた件数に合わせる
    if (target && !target.isSample) recordView(id).then((views) => setProperties((all) => all.map((p) => p.id === id ? { ...p, views } : p))).catch(() => { /* 表示上の件数はそのまま */ });
  };

  return {
    properties, setProperties, inquiries, setInquiries, reports, setReports,
    favorites, setFavorites, savedSearches, setSavedSearches, recent, setRecent, skipped, setSkipped, savedTalks, setSavedTalks,
    visible: properties.filter((p) => p.status === "public"),
    toggleFavorite, uploadImage, addProperty, updateProperty, addInquiry, addReport, markViewed,
  };
}

export type Marketplace = ReturnType<typeof useMarketplace>;

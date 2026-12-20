import type { SavedSearch } from "../domain/savedSearch";
import { previewActive, previewResponse, PreviewBlocked } from "./preview";
import type { Attachment, AuthState, ChatMessage, ChatRole, ChatSession, Inquiry, Member, MemberTalk, ProfileLink, ProfileSettings, Property, PublicProfile, PropertyDraft, Report, ReviewCheck, Status, TalkStatus, TalkSummary } from "../domain/types";

export type SubmitResult<T> = { record: T; storedOnServer: true };
export type AdminProperty = Property & { checks?: ReviewCheck[]; owner?: { id: string; email: string; name: string; badges: string[] } | null; reviewHistory?: { at: string; action: string; by: string; note: string }[] };
export type AdminUser = Member & { identity: { status: string; legalName?: string; documentType?: string; submittedAt?: string }; suspended: boolean; propertyCount: number };
export type AdminReport = Report & { kind?: string; talkId?: string; messageId?: string; reporterRole?: string };
export type AdminData = {
  properties: AdminProperty[]; inquiries: Inquiry[]; reports: AdminReport[]; talks?: TalkSummary[]; users?: AdminUser[];
  outbox?: { id: string; to: string; subject: string; text: string; createdAt: string; delivered: boolean }[];
  auditLog?: { id: string; at: string; actor: string; action: string; target: string; detail: string }[];
  profileLinks?: (ProfileLink & { userId: string; ownerName: string; ownerEmail: string; profileId: string; reported: number; createdAt: string })[];
};

export class ApiRequestError extends Error {
  status: number;
  /** login_required / email_unverified / identity_required など、画面の案内を出し分けるための値 */
  code: string;
  constructor(message: string, status: number, code = "") { super(message); this.name = "ApiRequestError"; this.status = status; this.code = code; }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  // 見学モード中は、会員の情報を読む問い合わせに架空のデータを返し、書き込みは止める（src/lib/preview.ts）
  if (previewActive() && !token) {
    try {
      const demo = previewResponse(path, (options.method || "GET").toUpperCase());
      if (demo !== undefined) return demo as T;
    } catch (error) {
      if (error instanceof PreviewBlocked) throw new ApiRequestError(error.message, 403, "preview_blocked");
      throw error;
    }
  }
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(path, { ...options, headers, credentials: "same-origin", cache: "no-store" });
  let payload: unknown;
  try { payload = await response.json(); } catch { payload = null; }
  if (!response.ok) {
    const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string" ? payload.error : `サーバー処理に失敗しました（${response.status}）。`;
    const code = payload && typeof payload === "object" && "code" in payload && typeof payload.code === "string" ? payload.code : "";
    throw new ApiRequestError(message, response.status, code);
  }
  return payload as T;
}

export async function getPublicProperties(): Promise<Property[]> {
  const result = await request<{ properties: Property[] }>("/api/properties");
  return result.properties;
}

export async function uploadPropertyImage(file: File): Promise<string> {
  const result = await request<{ url: string }>("/api/uploads", {
    method: "POST",
    headers: { "Content-Type": file.type },
    body: file,
  });
  return result.url;
}

export async function createProperty(value: PropertyDraft): Promise<Property> {
  const result = await request<{ property: Property }>("/api/properties", { method: "POST", body: JSON.stringify(value) });
  return result.property;
}

export async function verifyOwnerProperty(id: string, editCode: string): Promise<Property> {
  const result = await request<{ property: Property }>(`/api/properties/${encodeURIComponent(id)}/verify`, { method: "POST", body: JSON.stringify({ editCode }) });
  return result.property;
}

export async function updateOwnerProperty(id: string, editCode: string, value: Partial<Property>, status?: "withdrawn"): Promise<Property> {
  const result = await request<{ property: Property }>(`/api/properties/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ editCode, property: value, status }) });
  return result.property;
}

export async function submitInquiry(value: Omit<Inquiry, "id" | "status" | "createdAt">): Promise<Inquiry> {
  const result = await request<{ inquiry: Inquiry }>("/api/inquiries", { method: "POST", body: JSON.stringify(value) });
  return result.inquiry;
}

export async function submitReport(value: Omit<Report, "id" | "createdAt" | "handled">): Promise<Report> {
  const result = await request<{ report: Report }>("/api/reports", { method: "POST", body: JSON.stringify(value) });
  return result.report;
}

export async function loginAdmin(password: string): Promise<{ token: string; expiresAt: number }> {
  return request("/api/admin/login", { method: "POST", body: JSON.stringify({ password }) });
}

export async function getAdminData(token: string): Promise<AdminData> {
  return request("/api/admin/data", {}, token);
}

export async function updateAdminProperty(token: string, id: string, updates: { status?: Property["status"]; availability?: Property["availability"] }): Promise<Property> {
  const result = await request<{ property: Property }>(`/api/admin/properties/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(updates) }, token);
  return result.property;
}

export async function deleteAdminProperty(token: string, id: string): Promise<void> {
  await request(`/api/admin/properties/${encodeURIComponent(id)}`, { method: "DELETE" }, token);
}

export async function updateAdminRecord(token: string, collection: "inquiries" | "reports", id: string, update: { status?: Inquiry["status"]; handled?: boolean }): Promise<void> {
  await request(`/api/admin/${collection}/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(update) }, token);
}

export async function resetAdminData(token: string): Promise<void> {
  await request("/api/admin/reset", { method: "POST", body: "{}" }, token);
}

export async function logoutAdmin(token: string): Promise<void> {
  await request("/api/admin/logout", { method: "POST", body: "{}" }, token).catch(() => undefined);
}


// ---- トーク ----

export async function listOwnerTalks(propertyId: string, editCode: string): Promise<TalkSummary[]> {
  const result = await request<{ talks: TalkSummary[] }>(`/api/properties/${encodeURIComponent(propertyId)}/talks/list`, { method: "POST", body: JSON.stringify({ editCode }) });
  return result.talks;
}

export async function openTalkSession(talkId: string, role: ChatRole, code: string): Promise<ChatSession> {
  return request(`/api/talks/${encodeURIComponent(talkId)}/session`, { method: "POST", body: JSON.stringify({ role, code }) });
}

export type TalkMessages = { messages: ChatMessage[]; status: TalkStatus; role: ChatRole; counterpartReadAt: string; propertyTitle: string; counterpartName: string; counterpartBadges: string[]; canSend: boolean };

/** token なしならログイン中の会員として、token ありなら以前の方式（コード）で読む。 */
export async function listTalkMessages(talkId: string, token?: string, after = ""): Promise<TalkMessages> {
  const query = after ? `?after=${encodeURIComponent(after)}` : "";
  return request(`/api/talks/${encodeURIComponent(talkId)}/messages${query}`, {}, token);
}

export async function sendTalkMessage(talkId: string, token: string | undefined, text: string, attachmentIds: string[] = []): Promise<ChatMessage> {
  const result = await request<{ message: ChatMessage }>(`/api/talks/${encodeURIComponent(talkId)}/messages`, { method: "POST", body: JSON.stringify({ text, attachmentIds }) }, token);
  return result.message;
}

export async function closeTalk(talkId: string, token?: string): Promise<TalkStatus> {
  const result = await request<{ status: TalkStatus }>(`/api/talks/${encodeURIComponent(talkId)}/close`, { method: "POST", body: "{}" }, token);
  return result.status;
}

export async function startMemberTalk(propertyId: string, message: string): Promise<MemberTalk> {
  const result = await request<{ talk: MemberTalk }>(`/api/properties/${encodeURIComponent(propertyId)}/talks`, { method: "POST", body: JSON.stringify({ message }) });
  return result.talk;
}

export async function listMyTalks(): Promise<{ talks: MemberTalk[]; unread: number }> {
  return request("/api/me/talks");
}

export async function uploadTalkAttachment(talkId: string, file: File): Promise<Attachment> {
  const result = await request<{ attachment: Attachment }>(`/api/talks/${encodeURIComponent(talkId)}/attachments`, { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) }, body: file });
  return result.attachment;
}

export const attachmentUrl = (talkId: string, attachmentId: string, inline = false) => `/api/talks/${encodeURIComponent(talkId)}/attachments/${attachmentId}${inline ? "?inline=1" : ""}`;

export async function reportTalkMessage(talkId: string, messageId: string, reason: string): Promise<void> {
  await request(`/api/talks/${encodeURIComponent(talkId)}/messages/${encodeURIComponent(messageId)}/report`, { method: "POST", body: JSON.stringify({ reason }) });
}

// ---- 閲覧数・いいね ----
export async function recordView(propertyId: string): Promise<number> {
  const result = await request<{ views: number }>(`/api/properties/${encodeURIComponent(propertyId)}/view`, { method: "POST", body: "{}" });
  return result.views;
}

export async function sendLike(propertyId: string, clientId: string, liked: boolean): Promise<number> {
  const result = await request<{ likes: number }>(`/api/properties/${encodeURIComponent(propertyId)}/like`, { method: "POST", body: JSON.stringify({ clientId, liked }) });
  return result.likes;
}

// ---- 会員・ログイン ----
export const getAuth = (): Promise<AuthState> => request("/api/auth/me");
export const signup = (value: { email: string; password: string; name: string; accountType: "general" | "company"; agree: boolean; favorites: string[] }): Promise<{ user: Member }> =>
  request("/api/auth/signup", { method: "POST", body: JSON.stringify(value) });
export const login = (email: string, password: string): Promise<{ user: Member }> => request("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
export const logout = () => request("/api/auth/logout", { method: "POST", body: "{}" });
export const verifyEmail = (token: string): Promise<{ user: Member | null }> => request("/api/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) });
export const resendVerification = () => request("/api/auth/resend-verification", { method: "POST", body: "{}" });
export const requestPasswordReset = (email: string) => request("/api/auth/password-reset/request", { method: "POST", body: JSON.stringify({ email }) });
export const confirmPasswordReset = (token: string, password: string) => request("/api/auth/password-reset/confirm", { method: "POST", body: JSON.stringify({ token, password }) });
export const mergeFavorites = (ids: string[]): Promise<{ favorites: string[] }> => request("/api/me/favorites/merge", { method: "POST", body: JSON.stringify({ ids }) });
export const mergeSavedSearches = (searches: SavedSearch[]): Promise<{ savedSearches: SavedSearch[] }> => request("/api/me/saved-searches/merge", { method: "POST", body: JSON.stringify({ searches }) });
export const putSavedSearches = (searches: SavedSearch[]): Promise<{ savedSearches: SavedSearch[] }> => request("/api/me/saved-searches", { method: "PUT", body: JSON.stringify({ searches }) });
export const saveFavorites = (ids: string[]): Promise<{ favorites: string[] }> => request("/api/me/favorites", { method: "PUT", body: JSON.stringify({ ids }) });
export const updateProfile = (value: { name?: string; accountType?: "general" | "company"; notifyEmail?: boolean; shareReadStatus?: boolean; profile?: Partial<ProfileSettings> }): Promise<{ user: Member }> => request("/api/me", { method: "PATCH", body: JSON.stringify(value) });
export const changePassword = (current: string, password: string) => request("/api/me/password", { method: "POST", body: JSON.stringify({ current, password }) });
export const submitIdentity = (legalName: string, documentType: string): Promise<{ user: Member }> => request("/api/me/identity", { method: "POST", body: JSON.stringify({ legalName, documentType }) });
export const devVerifyIdentity = (): Promise<{ user: Member }> => request("/api/me/identity/dev-verify", { method: "POST", body: "{}" });
export const submitCompany = (value: { name: string; address: string; representative: string; licenseNumber: string }): Promise<{ user: Member }> => request("/api/me/company", { method: "POST", body: JSON.stringify(value) });
export const deleteAccount = (password: string) => request("/api/me", { method: "DELETE", body: JSON.stringify({ password }) });

// ---- マイページ：自分の物件 ----
export const listMyProperties = async (): Promise<Property[]> => (await request<{ properties: Property[] }>("/api/me/properties")).properties;
export const updateMyProperty = async (id: string, property: Partial<Property>): Promise<Property> => (await request<{ property: Property }>(`/api/me/properties/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ property }) })).property;
export const renewMyProperty = async (id: string): Promise<Property> => (await request<{ property: Property }>(`/api/me/properties/${encodeURIComponent(id)}/renew`, { method: "POST", body: "{}" })).property;
export const setMyPropertyStatus = async (id: string, action: "sold" | "closed" | "negotiating" | "not-negotiating"): Promise<Property> => (await request<{ property: Property }>(`/api/me/properties/${encodeURIComponent(id)}/status`, { method: "POST", body: JSON.stringify({ action }) })).property;
export type BulkAction = "renew" | "pause" | "resume" | "negotiating" | "not-negotiating" | "sold" | "closed";
export const bulkMyProperties = async (ids: string[], action: BulkAction): Promise<{ properties: Property[]; skipped: { id: string; title?: string; reason: string }[] }> =>
  request("/api/me/properties/bulk", { method: "POST", body: JSON.stringify({ ids, action }) });
export const claimProperty = async (id: string, editCode: string): Promise<Property> => (await request<{ property: Property }>("/api/me/properties/claim", { method: "POST", body: JSON.stringify({ id, editCode }) })).property;

// ---- 運営者 ----
export const reviewProperty = async (token: string, id: string, action: "approve" | "revision" | "reject" | "stop" | "sold" | "restore" | "ack" | "ownership" | "ownership-clear", note = ""): Promise<Property> =>
  (await request<{ property: Property }>(`/api/admin/properties/${encodeURIComponent(id)}/review`, { method: "POST", body: JSON.stringify({ action, note }) }, token)).property;
export const decideUser = (token: string, id: string, kind: "identity" | "company" | "suspend", body: { decision?: "verified" | "rejected"; suspended?: boolean }) =>
  request(`/api/admin/users/${encodeURIComponent(id)}/${kind}`, { method: "POST", body: JSON.stringify(body) }, token);
export const viewReportedMessage = async (token: string, reportId: string): Promise<{ sender: string; text: string; createdAt: string }> =>
  (await request<{ message: { sender: string; text: string; createdAt: string } }>(`/api/admin/reports/${encodeURIComponent(reportId)}/message`, {}, token)).message;
export const runJobs = (token: string) => request("/api/admin/jobs/run", { method: "POST", body: "{}" }, token);
export type { Status };

/** URL・資料からの取り込み（ポータルは自動取得しない。サーバー側で拒否される） */
export type ImportedPage = { source: string; title: string; description: string; text: string; images: string[] };
export const importPage = (url: string): Promise<ImportedPage> => request("/api/import/page", { method: "POST", body: JSON.stringify({ url, rightsConfirmed: true }) });
export const importImages = (urls: string[]): Promise<{ saved: { source: string; url: string }[]; failed: { source: string; error: string }[] }> =>
  request("/api/import/images", { method: "POST", body: JSON.stringify({ urls, rightsConfirmed: true }) });

/** 一括登録（1回50件まで）。各物件は審査待ちになる */
export const submitBulk = (properties: Record<string, unknown>[]): Promise<{ results: { index: number; ok: boolean; id?: string; title?: string; error?: string }[] }> =>
  request("/api/properties/bulk", { method: "POST", body: JSON.stringify({ properties }) });

/** 掲載者の公開プロフィール（だれでも見られる）。 */
export const getPublicProfile = (id: string): Promise<PublicProfile> => request(`/api/profiles/${encodeURIComponent(id)}`);

/** マイページの通知（サイト内通知）。 */
export type SiteNotification = { id: string; kind: "talk" | "review" | "expiry" | "account"; at: string; title: string; text: string; link: string; important?: boolean; unread: boolean };
export const getNotifications = (): Promise<{ notifications: SiteNotification[]; unread: number }> => request("/api/me/notifications");
export const markNotificationsSeen = () => request<{ ok: true }>("/api/me/notifications/seen", { method: "POST", body: "{}" });

/** 運営者：専門家による確認を登録する（掲載者の申告とは区別して表示）。 */
export const adminVerify = async (token: string, id: string, body: { key: string; status: string; basis: string; date: string; by: string; note: string }): Promise<Property> =>
  (await request<{ property: Property }>(`/api/admin/properties/${encodeURIComponent(id)}/verification`, { method: "POST", body: JSON.stringify(body) }, token)).property;

/** 事業者の公式サイト・SNSリンク（本人の一覧・まとめて保存）。 */
export const getMyLinks = (): Promise<{ links: ProfileLink[]; allowed: boolean }> => request("/api/me/links");
export const saveMyLinks = (links: ProfileLink[]): Promise<{ links: ProfileLink[]; warnings: string[] }> => request("/api/me/links", { method: "PUT", body: JSON.stringify({ links }) });
export const reportProfileLink = (profileId: string, linkId: string, reason: string) => request(`/api/profiles/${encodeURIComponent(profileId)}/links/${encodeURIComponent(linkId)}/report`, { method: "POST", body: JSON.stringify({ reason }) });
export const adminLinkVisibility = (token: string, id: string, hidden: boolean) => request(`/api/admin/links/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ hidden }) }, token);
export const adminDeleteLink = (token: string, id: string) => request(`/api/admin/links/${encodeURIComponent(id)}`, { method: "DELETE" }, token);

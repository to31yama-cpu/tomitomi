import type { ChatMessage, ChatRole, ChatSession, Inquiry, Property, PropertyDraft, Report, StartedTalk, TalkStatus, TalkSummary } from "../domain/types";

export type SubmitResult<T> = { record: T; storedOnServer: true };
export type AdminData = { properties: Property[]; inquiries: Inquiry[]; reports: Report[]; talks?: TalkSummary[] };

export class ApiRequestError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.name = "ApiRequestError"; this.status = status; }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(path, { ...options, headers, credentials: "same-origin", cache: "no-store" });
  let payload: unknown;
  try { payload = await response.json(); } catch { payload = null; }
  if (!response.ok) {
    const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string" ? payload.error : `サーバー処理に失敗しました（${response.status}）。`;
    throw new ApiRequestError(message, response.status);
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

export async function createProperty(value: PropertyDraft): Promise<{ property: Property; editCode: string }> {
  const result = await request<{ property: Property; editCode: string }>("/api/properties", { method: "POST", body: JSON.stringify(value) });
  return result;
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
export async function startTalk(propertyId: string, name: string, message: string): Promise<StartedTalk> {
  return request(`/api/properties/${encodeURIComponent(propertyId)}/talks`, { method: "POST", body: JSON.stringify({ name, message }) });
}

export async function listOwnerTalks(propertyId: string, editCode: string): Promise<TalkSummary[]> {
  const result = await request<{ talks: TalkSummary[] }>(`/api/properties/${encodeURIComponent(propertyId)}/talks/list`, { method: "POST", body: JSON.stringify({ editCode }) });
  return result.talks;
}

export async function openTalkSession(talkId: string, role: ChatRole, code: string): Promise<ChatSession> {
  return request(`/api/talks/${encodeURIComponent(talkId)}/session`, { method: "POST", body: JSON.stringify({ role, code }) });
}

export async function listTalkMessages(talkId: string, token: string, after = ""): Promise<{ messages: ChatMessage[]; status: TalkStatus }> {
  const query = after ? `?after=${encodeURIComponent(after)}` : "";
  return request(`/api/talks/${encodeURIComponent(talkId)}/messages${query}`, {}, token);
}

export async function sendTalkMessage(talkId: string, token: string, text: string): Promise<ChatMessage> {
  const result = await request<{ message: ChatMessage }>(`/api/talks/${encodeURIComponent(talkId)}/messages`, { method: "POST", body: JSON.stringify({ text }) }, token);
  return result.message;
}

export async function closeTalk(talkId: string, token: string): Promise<TalkStatus> {
  const result = await request<{ status: TalkStatus }>(`/api/talks/${encodeURIComponent(talkId)}/close`, { method: "POST", body: "{}" }, token);
  return result.status;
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

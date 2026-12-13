import type { ChatMessage, ChatRole, ChatSession, ContactRequestInput, ContactRequestStatusResult, Inquiry, OwnerContactRequest, Property, PropertyDraft, Report, Wish } from "../domain/types";

export type SubmitResult<T> = { record: T; storedOnServer: true };
export type AdminData = { properties: Property[]; inquiries: Inquiry[]; wishes: Wish[]; reports: Report[]; contactRequests?: unknown[] };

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

export async function createContactRequest(propertyId: string, value: ContactRequestInput): Promise<{ requestId: string; requestCode: string; status: string }> {
  return request(`/api/properties/${encodeURIComponent(propertyId)}/contact-requests`, { method: "POST", body: JSON.stringify(value) });
}

export async function getContactRequestStatus(requestId: string, requestCode: string): Promise<ContactRequestStatusResult> {
  return request(`/api/contact-requests/${encodeURIComponent(requestId)}/status`, { method: "POST", body: JSON.stringify({ requestCode }) });
}

export async function listOwnerContactRequests(propertyId: string, editCode: string): Promise<OwnerContactRequest[]> {
  const result = await request<{ requests: OwnerContactRequest[] }>(`/api/properties/${encodeURIComponent(propertyId)}/contact-requests/list`, { method: "POST", body: JSON.stringify({ editCode }) });
  return result.requests;
}

export async function decideOwnerContactRequest(propertyId: string, requestId: string, editCode: string, decision: "approved" | "declined"): Promise<OwnerContactRequest> {
  const result = await request<{ request: OwnerContactRequest }>(`/api/properties/${encodeURIComponent(propertyId)}/contact-requests/${encodeURIComponent(requestId)}/decision`, { method: "POST", body: JSON.stringify({ editCode, decision }) });
  return result.request;
}

export async function submitWish(value: Omit<Wish, "id" | "createdAt" | "status">): Promise<Wish> {
  const result = await request<{ wish: Wish }>("/api/wishes", { method: "POST", body: JSON.stringify(value) });
  return result.wish;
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

export async function updateAdminRecord(token: string, collection: "inquiries" | "wishes" | "reports", id: string, update: { status?: Inquiry["status"]; handled?: boolean }): Promise<void> {
  await request(`/api/admin/${collection}/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(update) }, token);
}

export async function resetAdminData(token: string): Promise<void> {
  await request("/api/admin/reset", { method: "POST", body: "{}" }, token);
}

export async function logoutAdmin(token: string): Promise<void> {
  await request("/api/admin/logout", { method: "POST", body: "{}" }, token).catch(() => undefined);
}


// ---- トーク ----
export async function openChatSession(requestId: string, role: ChatRole, code: string): Promise<ChatSession> {
  return request(`/api/chats/${encodeURIComponent(requestId)}/session`, { method: "POST", body: JSON.stringify({ role, code }) });
}

export async function listChatMessages(requestId: string, token: string, after = ""): Promise<ChatMessage[]> {
  const query = after ? `?after=${encodeURIComponent(after)}` : "";
  const result = await request<{ messages: ChatMessage[] }>(`/api/chats/${encodeURIComponent(requestId)}/messages${query}`, {}, token);
  return result.messages;
}

export async function sendChatMessage(requestId: string, token: string, text: string): Promise<ChatMessage> {
  const result = await request<{ message: ChatMessage }>(`/api/chats/${encodeURIComponent(requestId)}/messages`, { method: "POST", body: JSON.stringify({ text }) }, token);
  return result.message;
}

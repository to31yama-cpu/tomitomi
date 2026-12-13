// 型定義だけを置くファイル。値（定数・関数）は constants.ts / format.ts などに分けています。
import type { SELECTION_PRIORITY_LABELS } from "./constants";

/** 取引条件の区分（仕様書 v0.1）：無償譲渡 / 有償譲渡（所有者が引取り費用などを負担）/ 格安売却 / 通常売却。 */
export type Category = "free" | "owner-pays" | "bargain" | "paid-transfer";
export type Status = "pending" | "public" | "hidden" | "withdrawn";
export type Availability = "open" | "paused" | "closed";
export type SelectionPriority = keyof typeof SELECTION_PRIORITY_LABELS;

export type Property = {
  id: string; title: string; prefecture: string; municipality: string; category: Category; price: number; ownerContribution: number;
  listingRole: "owner" | "authorized-agent" | "business";
  propertyType: string; floorPlan: string; structure: string; builtYear: string; buildingArea: string; landArea: string;
  condition: string; occupancy: string; parking: string; utilities: string; access: string; repairs: string; notes: string;
  rights: string; disclosure: string; images: string[]; contactName: string; contactEmail: string; contactPhone: string;
  status: Status; availability: Availability; isSample: boolean; editCode: string; createdAt: string; views: number;
  handover: string; zoning: string; taxAmount: string; selectionPriority: SelectionPriority; preferredUse: string;
  /** Allowlisted ids from specialNoteTags.json. Self-reported by the owner; always "要確認". */
  specialNoteTags: string[];
  /** Legacy display string (labels joined with "・"), kept for older clients and saved data. */
  specialNotes: string;
  /** 掲載時の入力方法（form: 通常入力 / chat: 会話形式 / quick: 簡単掲載 / import: 取り込み）。 */
  entryMethod?: string;
  /** provisional: 仮掲載（本公開に必要な項目が不足）/ full: 本公開に必要な項目がそろっている。サーバーが判定する。 */
  listingStage?: "provisional" | "full";
};

export type Inquiry = { id: string; propertyId: string; propertyTitle: string; name: string; email: string; phone: string; message: string; status: "new" | "in-progress" | "closed"; createdAt: string; kind: "property" | "wish-application" | "general" };
export type Wish = { id: string; name: string; email: string; phone: string; prefecture: string; municipality: string; category: string; budget: string; message: string; createdAt: string; status: "new" | "in-progress" | "closed" };
export type Report = { id: string; propertyId: string; reason: string; message: string; createdAt: string; handled: boolean };
export type ContactRequestStatus = "pending" | "approved" | "declined";
export type ContactRequestInput = { name: string; email: string; phone: string; purpose: string; timing: string };
export type OwnerContactRequest = { id: string; propertyId: string; name: string; purpose: string; timing: string; status: ContactRequestStatus; createdAt: string; email?: string; phone?: string };
export type ContactRequestStatusResult = { status: ContactRequestStatus; propertyTitle: string; contact?: { name: string; email: string; phone: string } };
export type PropertyDraft = Omit<Property, "id" | "status" | "isSample" | "editCode" | "createdAt" | "views">;

export type Filters = {
  prefecture: string; municipality: string; category: string; type: string; occupancy: string;
  keyword: string; minPrice: string; maxPrice: string; minLand: string; maxLand: string;
  minBuilding: string; floorPlan: string; availability: string; sort: string;
  minBuiltYear: string; maxBuiltYear: string; postedWithin: string;
  /** Comma-separated allowlisted special-note tag ids; a listing must have every selected tag. */
  tags: string;
};

/** トーク（マッチした掲載者と申請者のやり取り）。 */
export type ChatRole = "owner" | "requester";
export type ChatMessage = { id: string; sender: ChatRole; text: string; createdAt: string };
export type ChatSession = { token: string; expiresAt: number; role: ChatRole; propertyTitle: string; counterpartName: string };

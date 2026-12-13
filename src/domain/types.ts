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
  /** いいね数（サーバーが数える。サンプルはこのブラウザー内だけ）。 */
  likes?: number;
};

export type Inquiry = { id: string; propertyId: string; propertyTitle: string; name: string; email: string; phone: string; message: string; status: "new" | "in-progress" | "closed"; createdAt: string; kind: "property" | "wish-application" | "general" };
export type Report = { id: string; propertyId: string; reason: string; message: string; createdAt: string; handled: boolean };
export type PropertyDraft = Omit<Property, "id" | "status" | "isSample" | "editCode" | "createdAt" | "views">;

export type Filters = {
  prefecture: string; municipality: string; category: string; type: string; occupancy: string;
  keyword: string; minPrice: string; maxPrice: string; minLand: string; maxLand: string;
  minBuilding: string; floorPlan: string; availability: string; sort: string;
  minBuiltYear: string; maxBuiltYear: string; postedWithin: string;
  /** Comma-separated allowlisted special-note tag ids; a listing must have every selected tag. */
  tags: string;
};

/** トーク（掲載者と検討者のサイト内のやり取り。連絡先は開示しない）。 */
export type ChatRole = "owner" | "requester";
export type TalkStatus = "open" | "closed";
export type ChatMessage = { id: string; sender: ChatRole; text: string; createdAt: string };
export type ChatSession = { token: string; expiresAt: number; role: ChatRole; propertyTitle: string; counterpartName: string; status: TalkStatus };
/** 物件ページから始めたトーク（検討者側）。トークコードはこのブラウザーにだけ保存する。 */
export type StartedTalk = ChatSession & { talkId: string; talkCode: string };
/** 掲載者の一覧に出すトークの概要。 */
export type TalkSummary = { id: string; propertyId: string; name: string; status: TalkStatus; createdAt: string; messageCount: number; lastMessageAt: string; lastSender: ChatRole | "" };

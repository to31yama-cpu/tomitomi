// 型定義だけを置くファイル。値（定数・関数）は constants.ts / format.ts などに分けています。
import type { SELECTION_PRIORITY_LABELS } from "./constants";

/** 取引条件の区分（仕様書 v0.1）：無償譲渡 / 有償譲渡（所有者が引取り費用などを負担）/ 通常売買（以前の格安売却 bargain も通常売買として扱う）。 */
export type Category = "free" | "owner-pays" | "bargain" | "paid-transfer" | "rent" | "share" | "short-term" | "space";
/** 物件の状態（仕様書 v0.2 の 8-4）。expired=掲載休止中、revision=修正依頼中、closed=掲載終了、hidden=運営による掲載停止。 */
export type Status = "pending" | "public" | "revision" | "expired" | "sold" | "closed" | "rejected" | "hidden" | "withdrawn";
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
  /** 仕様書 v0.2 の詳細情報 */
  description?: string; gas?: string; boundary?: string; leftovers?: string; registry?: string;
  roofLeak?: string; termite?: string; rebuild?: string; inheritanceRegistration?: string; buildingState?: string;
  /** 仕様書 v0.4：階数・建物の状態・接道（いずれも「わからない」を選べる） */
  floors?: string; floorTilt?: string; exteriorWall?: string; roofCondition?: string; plumbing?: string; repairNeed?: string; roadAccess?: string;
  /** 充実度の仕様で追加：前面道路の幅・接道方向・セットバック・法令上の制限・修繕履歴・電気 */
  /** 公開用の地域（町名・エリア名まで）と、詳しい住所（非公開：町名・丁目・番地・建物名） */
  publicArea?: string; detailTown?: string; detailChome?: string; detailBanchi?: string; detailBuilding?: string;
  roadWidth?: string; roadDirection?: string; setback?: string; legalRestrictions?: string; repairHistory?: string; electricity?: string;
  /** 価格とは別の費用（掲載者申告・自由記入） */
  removalCostNote?: string; otherCostNote?: string;
  /** 写真ごとの撮影箇所（写真のURL → 「外観」「キッチン」など） */
  imageLabels?: Record<string, string>;
  /** 確認状況（再建築・接道・上水道・下水道・雨漏り・境界）。掲載者の申告と専門家の確認を区別する */
  verifications?: Partial<Record<import("./verification").VerifyKey, import("./verification").VerifyEntry>>;
  /** 運営者が所有者・売却権限の資料を確認したか（本人確認とは別） */
  ownershipVerified?: boolean;
  /** 町名・番地など（非公開。掲載者本人と運営者だけに返る） */
  detailAddress?: string;
  /** 掲載者の認証バッジ（メール確認済み・本人確認済み・宅建業者確認済み） */
  ownerBadges?: string[];
  /** 掲載者の公開プロフィール（非公開・未設定なら null） */
  ownerProfile?: OwnerLink | null;
  /** 掲載休止中・成約済みで、一覧用の最小限の情報だけのとき true */
  summaryOnly?: boolean;
  publishedAt?: string; expiresAt?: string; negotiating?: boolean;
  /** 掲載中のまま反映された変更（運営者の事後確認待ち）。運営者・掲載者だけに返る */
  liveEdit?: { at: string; fields: string[] } | null;
  soldAt?: string; closedAt?: string;
  /** 取り込み元のURL（運営者・掲載者だけ） */
  importSource?: string;
  /** 賃貸の条件（category が rent / share / short-term / space のとき。price は家賃・賃料） */
  rentUnit?: string; managementFee?: number; deposit?: number; keyMoney?: number; otherInitialCost?: number; initialCostNote?: string;
  availableFrom?: string; contractTerm?: string; walkMinutes?: number;
  /** 契約の種類（fixed=定期借家／ordinary=普通借家）。家を貸す掲載では必須。掲載者の予定で、運営者は判断しない */
  leaseType?: string;
  /** 再契約の考え方（定期借家のとき）・修繕の分担・DIYの範囲と退去時の扱い（いずれも任意の自由記入） */
  recontract?: string; repairTerms?: string; diyNote?: string;
  /** こだわり条件（listingKinds.json の features の id） */
  features?: string[];
  /** マイページ用：運営者からの修正依頼などのメモ */
  reviewNote?: string; reviewAction?: string;
  /** マイページ用：この物件のトーク数・未読数・最後のやりとり */
  talkCount?: number; talkUnread?: number; lastTalkAt?: string;
  /** 不動産ID（掲載者と運営者だけに見える） */
  realEstateId?: string;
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
  /** 仕様書 v0.2 の詳細検索：写真ありのみ（"1"）・駐車場あり（"1"）・建物の状態 */
  hasPhoto: string; parking: string; buildingState: string;
  /** 種類のタブ（rent / share / short-term / space / sale） */
  group: string;
  /** 初期費用（敷金・礼金・その他）の上限（円）、駅徒歩の上限（分）、こだわり条件（カンマ区切り）、敷金・礼金なし */
  maxInitial: string; maxWalk: string; features: string; noDepositKey: string;
  /** 仕様書 v0.4 空き家特化検索：修繕必要・雨漏りなし・シロアリなし・水回り使える（いずれも "1"） */
  /** 契約の種類（fixed / ordinary） */
  leaseType: string;
  repair: string; noLeak: string; noTermite: string; plumbingOk: string;
};

/** トーク（掲載者と検討者のサイト内のやり取り。連絡先は開示しない）。 */
export type ChatRole = "owner" | "requester";
export type TalkStatus = "open" | "closed";
export type ChatMessage = { id: string; sender: ChatRole; text: string; createdAt: string; attachments?: { id: string; name: string; type: string; size: number }[]; attachmentsRemoved?: number };
export type ChatSession = { token: string; expiresAt: number; role: ChatRole; propertyTitle: string; counterpartName: string; status: TalkStatus };
/** 物件ページから始めたトーク（検討者側）。トークコードはこのブラウザーにだけ保存する。 */
export type StartedTalk = ChatSession & { talkId: string; talkCode: string };
/** 掲載者の一覧に出すトークの概要。 */
export type TalkSummary = { id: string; propertyId: string; name: string; status: TalkStatus; createdAt: string; messageCount: number; lastMessageAt: string; lastSender: ChatRole | "" };

/** ログイン中の会員（画面に返る情報だけ）。 */
export type IdentityStatus = "none" | "pending" | "verified" | "rejected";
export type Member = {
  id: string; email: string; emailVerified: boolean; name: string; accountType: "general" | "company";
  identityStatus: IdentityStatus;
  company: { name: string; address: string; representative: string; licenseNumber: string; status: "pending" | "verified" | "rejected" } | null;
  hasPassword: boolean; googleLinked: boolean; favorites: string[]; createdAt: string;
  /** 新着メッセージの通知メールを受け取るか */
  notifyEmail: boolean;
  /** 既読を相手に表示するか（オフにすると相手の既読も見えなくなる） */
  shareReadStatus: boolean;
  /** 公開プロフィールのID（/users/:id） */
  profileId: string;
  profile: ProfileSettings;
};
export type ProfileSettings = { nickname: string; bio: string; area: string; hidden: boolean };
/** 物件に添える掲載者へのリンク。 */
export type OwnerLink = { id: string; name: string; business: boolean };
/** 公開プロフィールページの中身。 */
export type PublicProfile = {
  profile: { id: string; name: string; business: boolean; companyName: string; licenseNumber: string; badges: string[]; since: string; area: string; bio: string };
  stats: { active: number; sold: number; reply: { total: number; within24h: number } | null };
  listings: Property[];
  /** 事業者の公式サイト・SNS（公開分だけ） */
  links?: ProfileLink[];
};
export type ProfileLink = { id: string; platform: string; url: string; displayName: string; isPublic?: boolean; sortOrder?: number; hiddenByAdmin?: boolean };
export type AuthState = { user: Member | null; googleEnabled: boolean; mailConfigured: boolean; devTools: boolean };
export type Attachment = { id: string; name: string; type: string; size: number };
/** 会員のトーク一覧の1件。 */
export type MemberTalk = TalkSummary & { propertyTitle: string; unread: number; role: ChatRole; counterpartName: string; counterpartBadges: string[]; legacy: boolean; lastMessagePreview: string; propertyImage: string };
export type ReviewCheck = { level: "error" | "warn" | "info"; message: string };

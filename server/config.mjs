import listingKinds from "../src/domain/listingKinds.json" with { type: "json" };
// サーバー全体の設定値。環境変数はここでだけ読みます。
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const production = process.argv.includes("--production") || process.env.NODE_ENV === "production";
export const port = Number.parseInt(process.env.PORT || "3000", 10) || 3000;
export const dataFile = path.resolve(process.env.DATA_FILE || path.join(root, "data", "marketplace.json"));
export const uploadsDirectory = path.join(path.dirname(dataFile), "uploads");
export const distDirectory = path.join(root, "dist");
export const adminPassword = process.env.ADMIN_PASSWORD?.trim() || (production ? "" : "demo-admin");
export const demoAdminEnabled = !production && !process.env.ADMIN_PASSWORD;

// 売買の4区分に、賃貸・シェアハウス・短期賃貸・貸地/駐車場/倉庫を加えたもの（src/domain/listingKinds.json と共通）
export const allowedCategories = new Set(listingKinds.categories.map((kind) => kind.id));
export const rentCategories = new Set(listingKinds.categories.filter((kind) => kind.group === "rent").map((kind) => kind.id));
/** 賃貸の契約の種類（fixed=定期借家／ordinary=普通借家）。 */
export const allowedLeaseTypes = new Set(listingKinds.leaseTypes.map((type) => type.id));
export const featureIds = listingKinds.features.map((feature) => feature.id);
/** 売買価格が必ず0円になる区分。 */
export const zeroPriceCategories = new Set(["free", "owner-pays"]);
export const allowedListingRoles = new Set(["owner", "authorized-agent", "business"]);
export const allowedAvailability = new Set(["open", "paused", "closed"]);
export const allowedSelectionPriorities = new Set(["reuse", "timing", "price", "other", "any"]);
export const allowedInquiryStatus = new Set(["new", "in-progress", "closed"]);
/** 物件の状態：審査待ち・掲載中・修正依頼中・掲載休止中（期限切れ）・成約済み・掲載終了・却下・掲載停止（運営）。 */
export const allowedPropertyStatus = ["pending", "public", "revision", "expired", "sold", "closed", "rejected", "hidden", "withdrawn"];

export const maxBodyBytes = 512 * 1024;
export const maxImageBytes = 3 * 1024 * 1024;
export const uploadedImagePattern = /^\/api\/uploads\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/;
export const tokenLifetimeMs = 8 * 60 * 60 * 1000;

// ---- 会員・メール（仕様書 v0.2） ----
/** メール内のリンクに使うサイトのURL（例：https://iematch.example.jp）。 */
export const appBaseUrl = (process.env.APP_BASE_URL || `http://localhost:${process.env.PORT || "3000"}`).replace(/\/$/, "");
/** メール送信（Resend の API）。未設定ならメールは送らず、運営画面の「送信メール」に保存する。 */
export const mailConfig = { resendApiKey: process.env.RESEND_API_KEY?.trim() || "", from: process.env.MAIL_FROM?.trim() || "" };
/** Google ログイン。両方設定したときだけ有効になる。 */
export const googleConfig = { clientId: process.env.GOOGLE_CLIENT_ID?.trim() || "", clientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || "" };
export const sessionLifetimeMs = 30 * 24 * 60 * 60 * 1000;
export const listingPeriodMs = 90 * 24 * 60 * 60 * 1000;
export const maxAttachmentBytes = 10 * 1024 * 1024;
export const attachmentsDirectory = path.join(path.dirname(dataFile), "attachments");

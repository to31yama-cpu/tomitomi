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

export const allowedCategories = new Set(["free", "owner-pays", "bargain", "paid-transfer"]);
/** 売買価格が必ず0円になる区分。 */
export const zeroPriceCategories = new Set(["free", "owner-pays"]);
export const allowedListingRoles = new Set(["owner", "authorized-agent", "business"]);
export const allowedAvailability = new Set(["open", "paused", "closed"]);
export const allowedSelectionPriorities = new Set(["reuse", "timing", "price", "other", "any"]);
export const allowedInquiryStatus = new Set(["new", "in-progress", "closed"]);
export const allowedPropertyStatus = ["pending", "public", "hidden", "withdrawn"];
export const allowedContactPurposes = new Set(["見学したい", "条件を聞きたい", "譲渡・購入を検討したい", "その他"]);
export const allowedContactTimings = new Set(["できるだけ早く", "1か月以内", "時期は未定"]);

export const maxBodyBytes = 512 * 1024;
export const maxImageBytes = 3 * 1024 * 1024;
export const uploadedImagePattern = /^\/api\/uploads\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/;
export const tokenLifetimeMs = 8 * 60 * 60 * 1000;
export const contactRequestLifetimeMs = 90 * 24 * 60 * 60 * 1000;

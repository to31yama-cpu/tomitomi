// 編集コード・申請コードの照合、回数制限、運営者ログイン、画像形式の判定。
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { tokenLifetimeMs } from "./config.mjs";
import { clientIp, httpError, sendJson } from "./http.mjs";
import { cleanText } from "./validation.mjs";

export function hashCode(code, salt) {
  return createHash("sha256").update(`${salt}:${code}`).digest();
}

/** 新しいコード（編集コード・申請コード）を発行し、保存用のハッシュとソルトも返す。 */
export function issueCode() {
  const code = randomBytes(5).toString("hex").toUpperCase();
  const salt = randomBytes(16).toString("hex");
  return { code, salt, hash: hashCode(code, salt).toString("hex") };
}

function verifyCode(hashHex, salt, code) {
  if (!hashHex || !salt) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = hashCode(cleanText(code, 40).toUpperCase(), salt);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export const verifyEditCode = (property, code) => verifyCode(property?.editCodeHash, property?.editCodeSalt, code);
export const verifyRequestCode = (record, code) => verifyCode(record?.requestCodeHash, record?.requestCodeSalt, code);

// ---- 回数制限（同じIPからの短時間の連続送信を抑える） ----
const requestWindows = new Map();

export function allowRequest(key, limit, windowMs) {
  const now = Date.now();
  const record = requestWindows.get(key);
  if (!record || now - record.start > windowMs) {
    requestWindows.set(key, { start: now, count: 1 });
    return true;
  }
  record.count += 1;
  return record.count <= limit;
}

export function allowOwnerEditAttempt(request, response) {
  if (allowRequest(`owner-edit:${clientIp(request)}`, 12, 15 * 60 * 1000)) return true;
  sendJson(response, 429, { error: "編集コードの確認が続けて失敗しました。15分後にもう一度お試しください。" });
  return false;
}

// ---- 運営者ログイン ----
const adminTokens = new Map();

export function passwordMatches(supplied, expectedPassword) {
  const a = createHash("sha256").update(String(supplied || "")).digest();
  const b = createHash("sha256").update(expectedPassword).digest();
  return timingSafeEqual(a, b);
}

export function issueAdminToken() {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + tokenLifetimeMs;
  adminTokens.set(token, { expiresAt });
  return { token, expiresAt };
}

export const revokeAdminToken = (token) => adminTokens.delete(token);

export function tokenFor(request) {
  const authorization = request.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const record = adminTokens.get(token);
  if (!record || record.expiresAt <= Date.now()) {
    if (token) adminTokens.delete(token);
    return null;
  }
  return token;
}

export function requireAdmin(request, response) {
  if (tokenFor(request)) return true;
  sendJson(response, 401, { error: "ログインの有効期限が切れました。もう一度ログインしてください。" });
  return false;
}

// ---- 画像 ----
/** Content-Type と先頭バイトの両方が一致する JPEG / PNG / WebP だけを受け付ける。 */
export function imageFileType(header, data) {
  const type = String(header || "").split(";")[0].trim().toLowerCase();
  if (type === "image/jpeg" && data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return { extension: "jpg", contentType: type };
  if (type === "image/png" && data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { extension: "png", contentType: type };
  if (type === "image/webp" && data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") return { extension: "webp", contentType: type };
  throw httpError("JPEG・PNG・WebPの画像ファイルを選んでください。", 415);
}

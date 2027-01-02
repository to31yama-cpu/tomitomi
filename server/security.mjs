// 編集コード・申請コードの照合、回数制限、運営者ログイン、画像形式の判定。
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { tokenLifetimeMs } from "./config.mjs";
import { clientIp, httpError, sendJson } from "./http.mjs";
import { cleanText } from "./validation.mjs";

// ---- 編集コード・申請コード ----
// 新しいコードは 16 文字（約80ビット）。紛らわしい文字（0/O, 1/I/L）を除いた英数字で、4文字ごとに「-」で区切って表示します。
// 保存するのはコードそのものではなく scrypt のハッシュだけです。以前の 10 桁コード（SHA-256）も引き続き照合できます。
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const scryptAsync = promisify(scrypt);
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

/** 入力されたコードを照合用にそろえる（大文字化、空白と「-」を除去）。 */
export const normalizeCode = (code) => cleanText(code, 60).toUpperCase().replace(/[\s\-‐－ー]/g, "");

function generateCode() {
  const bytes = randomBytes(16);
  const chars = Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
  return chars.match(/.{4}/g).join("-");
}

/** 旧方式（SHA-256）。既存データの照合にだけ使う。 */
export function hashCode(code, salt) {
  return createHash("sha256").update(`${salt}:${code}`).digest();
}

/** 新しいコードを発行し、保存用のハッシュ・ソルト・方式名も返す。 */
export async function issueCode() {
  const code = generateCode();
  const salt = randomBytes(16).toString("hex");
  const hash = (await scryptAsync(normalizeCode(code), salt, 32, SCRYPT_OPTIONS)).toString("hex");
  return { code, salt, hash, algorithm: "scrypt" };
}

async function verifyCode(hashHex, salt, algorithm, code) {
  if (!hashHex || !salt || typeof code !== "string") return false;
  const normalized = normalizeCode(code);
  if (!normalized) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = algorithm === "scrypt"
    ? await scryptAsync(normalized, salt, expected.length, SCRYPT_OPTIONS)
    : hashCode(cleanText(code, 40).toUpperCase(), salt);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export const verifyEditCode = (property, code) => verifyCode(property?.editCodeHash, property?.editCodeSalt, property?.editCodeAlgorithm, code);
export const verifyRequestCode = (record, code) => verifyCode(record?.requestCodeHash, record?.requestCodeSalt, record?.requestCodeAlgorithm, code);

/** 保存データから外すべき、コード照合用の値。 */
export const SECRET_FIELDS = ["editCodeHash", "editCodeSalt", "editCodeAlgorithm", "requestCodeHash", "requestCodeSalt", "requestCodeAlgorithm"];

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

// 編集コードの「失敗」だけを数える。正しいコードでの操作（承認・トークなど）は何度でもできる。
// IPごと（15分で12回）と物件ごと（15分で40回）の両方に上限を設け、多数のIPからの総当たりも抑える。
const OWNER_FAILURE_WINDOW_MS = 15 * 60 * 1000;
const ownerFailures = new Map();
const failureKeys = (request, targetId) => [[`ip:${clientIp(request)}`, 12], [`target:${targetId}`, 40]];

function failureCount(key) {
  const record = ownerFailures.get(key);
  return record && Date.now() - record.start <= OWNER_FAILURE_WINDOW_MS ? record.count : 0;
}

/** 失敗が上限に達していれば 429 を返して false。targetId には物件IDなどを渡す。 */
export function allowOwnerEditAttempt(request, response, targetId) {
  if (failureKeys(request, targetId).every(([key, limit]) => failureCount(key) < limit)) return true;
  sendJson(response, 429, { error: "編集コードの確認が続けて失敗しました。15分後にもう一度お試しください。" });
  return false;
}

/** 編集コードが違った（または物件が見つからなかった）ときに呼ぶ。 */
export function recordOwnerEditFailure(request, targetId) {
  const now = Date.now();
  for (const [key] of failureKeys(request, targetId)) {
    const record = ownerFailures.get(key);
    if (!record || now - record.start > OWNER_FAILURE_WINDOW_MS) ownerFailures.set(key, { start: now, count: 1 });
    else record.count += 1;
  }
}

// 古い記録を定期的に捨て、メモリが増え続けないようにする。
const LONGEST_WINDOW_MS = 60 * 60 * 1000;
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of requestWindows) if (now - record.start > LONGEST_WINDOW_MS) requestWindows.delete(key);
  for (const [key, record] of ownerFailures) if (now - record.start > OWNER_FAILURE_WINDOW_MS) ownerFailures.delete(key);
  for (const [token, record] of adminTokens) if (record.expiresAt <= now) adminTokens.delete(token);
}, 10 * 60 * 1000).unref();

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

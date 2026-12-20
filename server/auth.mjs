// 会員（メール＋パスワード／Google）とログイン状態の管理。
//   - パスワードは scrypt でハッシュ化して保存する
//   - ログイン状態は HttpOnly の Cookie（im_session）。サーバーにはトークンのハッシュだけを保存する
//   - メール認証・パスワード再設定のトークンも、ハッシュだけを保存し、期限付き・1回限り
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { production, sessionLifetimeMs } from "./config.mjs";
import { sendJson } from "./http.mjs";
import { changeStore, currentStore } from "./store.mjs";

const scryptAsync = promisify(scrypt);
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const SESSION_COOKIE = "im_session";
const sha256 = (value) => createHash("sha256").update(value).digest("hex");

export const normalizeEmail = (value) => typeof value === "string" ? value.trim().toLowerCase().slice(0, 254) : "";

/** パスワードの条件：8文字以上、英字と数字を含む。 */
export function passwordProblem(password) {
  if (typeof password !== "string" || password.length < 8) return "パスワードは8文字以上にしてください。";
  if (password.length > 200) return "パスワードが長すぎます。";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return "パスワードには英字と数字の両方を含めてください。";
  return "";
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = (await scryptAsync(password, salt, 32, SCRYPT)).toString("hex");
  return { passwordSalt: salt, passwordHash: hash };
}

export async function verifyPassword(user, password) {
  if (!user?.passwordHash || !user?.passwordSalt || typeof password !== "string") {
    await scryptAsync("dummy-password", "0".repeat(32), 32, SCRYPT); // 存在しない場合も同じくらい時間をかける
    return false;
  }
  const expected = Buffer.from(user.passwordHash, "hex");
  const actual = await scryptAsync(password, user.passwordSalt, expected.length, SCRYPT);
  return timingSafeEqual(expected, actual);
}

// ---- Cookie ----
export function readCookies(request) {
  const cookies = {};
  for (const part of String(request.headers.cookie || "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0) cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return cookies;
}

function cookieAttributes(request, maxAgeSeconds) {
  const secure = production || request.headers["x-forwarded-proto"] === "https";
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure ? "; Secure" : ""}`;
}

export function setCookie(request, response, name, value, maxAgeSeconds) {
  const existing = response.getHeader("Set-Cookie");
  const list = Array.isArray(existing) ? existing : existing ? [String(existing)] : [];
  response.setHeader("Set-Cookie", [...list, `${name}=${encodeURIComponent(value)}; ${cookieAttributes(request, maxAgeSeconds)}`]);
}

// ---- セッション ----
export async function startSession(request, response, userId) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + sessionLifetimeMs;
  await changeStore((next) => {
    const now = Date.now();
    next.sessions = next.sessions.filter((session) => session.expiresAt > now);
    next.sessions.push({ tokenHash: sha256(token), userId, expiresAt, createdAt: new Date().toISOString() });
  });
  setCookie(request, response, SESSION_COOKIE, token, Math.floor(sessionLifetimeMs / 1000));
}

export async function endSession(request, response) {
  const token = readCookies(request)[SESSION_COOKIE];
  if (token) await changeStore((next) => { next.sessions = next.sessions.filter((session) => session.tokenHash !== sha256(token)); });
  setCookie(request, response, SESSION_COOKIE, "", 0);
}

export async function endAllSessions(userId) {
  await changeStore((next) => { next.sessions = next.sessions.filter((session) => session.userId !== userId); });
}

/** ログイン中の会員（いなければ null）。退会済み・停止中は null。 */
export function currentUser(request) {
  const token = readCookies(request)[SESSION_COOKIE];
  if (!token) return null;
  const store = currentStore();
  const session = store.sessions.find((entry) => entry.tokenHash === sha256(token) && entry.expiresAt > Date.now());
  if (!session) return null;
  const user = store.users.find((entry) => entry.id === session.userId);
  return user && !user.deletedAt && !user.suspendedAt ? user : null;
}

/**
 * ログイン必須の操作。条件を満たさなければ 401/403 を返して null。
 *   emailVerified: メール認証済みであること
 *   identity: 本人確認済みであること
 */
export function requireUser(request, response, { emailVerified = false, identity = false } = {}) {
  const user = currentUser(request);
  if (!user) { sendJson(response, 401, { error: "ログインが必要です。", code: "login_required" }); return null; }
  if (emailVerified && !user.emailVerified) { sendJson(response, 403, { error: "メールアドレスの確認が必要です。届いたメールのリンクを開いてください。", code: "email_unverified" }); return null; }
  if (identity && user.identity?.status !== "verified") { sendJson(response, 403, { error: "メッセージを送るには本人確認が必要です。", code: "identity_required" }); return null; }
  return user;
}

/** 画面に返してよい会員情報（パスワードのハッシュなどは含めない）。 */
export function userView(user) {
  return {
    id: user.id, email: user.email, emailVerified: Boolean(user.emailVerified), name: user.name || "",
    accountType: user.accountType || "general",
    identityStatus: user.identity?.status || "none",
    company: user.company ? { name: user.company.name, address: user.company.address, representative: user.company.representative, licenseNumber: user.company.licenseNumber, status: user.company.status } : null,
    hasPassword: Boolean(user.passwordHash), googleLinked: Boolean(user.googleSub),
    notifyEmail: user.notifyEmail !== false,
    shareReadStatus: user.shareReadStatus !== false,
    favorites: Array.isArray(user.favorites) ? user.favorites : [],
    savedSearches: Array.isArray(user.savedSearches) ? user.savedSearches : [],
    createdAt: user.createdAt,
    profileId: user.profileId || "",
    profile: { nickname: user.profile?.nickname || "", bio: user.profile?.bio || "", area: user.profile?.area || "", hidden: Boolean(user.profile?.hidden) },
  };
}

/** 他の会員に見せる認証バッジ。 */
export function badgesOf(user) {
  if (!user) return [];
  const badges = [];
  if (user.emailVerified) badges.push("メール確認済み");
  if (user.identity?.status === "verified") badges.push("本人確認済み");
  if (user.company?.status === "verified") badges.push("宅建業者確認済み");
  return badges;
}

// ---- メール認証・パスワード再設定のトークン ----
export async function issueEmailToken(userId, purpose, lifetimeMs) {
  const token = randomBytes(32).toString("base64url");
  await changeStore((next) => {
    const now = Date.now();
    next.emailTokens = next.emailTokens.filter((entry) => entry.expiresAt > now && !(entry.userId === userId && entry.purpose === purpose));
    next.emailTokens.push({ id: randomUUID(), tokenHash: sha256(token), userId, purpose, expiresAt: now + lifetimeMs });
  });
  return token;
}

/** トークンを使う（1回限り）。有効なら userId を返す。 */
export async function consumeEmailToken(token, purpose) {
  if (typeof token !== "string" || !token) return null;
  return changeStore((next) => {
    const entry = next.emailTokens.find((item) => item.tokenHash === sha256(token) && item.purpose === purpose);
    next.emailTokens = next.emailTokens.filter((item) => item !== entry && item.expiresAt > Date.now());
    return entry && entry.expiresAt > Date.now() ? entry.userId : null;
  });
}

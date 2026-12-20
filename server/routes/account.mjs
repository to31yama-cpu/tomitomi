// 会員登録・ログイン・マイページの設定（仕様書 v0.2 の 2・11・13 章）。
import { randomBytes, randomUUID } from "node:crypto";
import { appBaseUrl, googleConfig, mailConfig, production } from "../config.mjs";
import { clientIp, readJson, sendJson } from "../http.mjs";
import { sendMail } from "../mailer.mjs";
import { allowRequest } from "../security.mjs";
import { changeStore, currentStore, newProfileId } from "../store.mjs";
import { profileInput } from "../profiles.mjs";
import { cleanSavedSearches, mergeSavedSearches } from "../savedSearches.mjs";
import { cleanText, isEmail } from "../validation.mjs";
import {
  consumeEmailToken, currentUser, endAllSessions, endSession, hashPassword, issueEmailToken, normalizeEmail, passwordProblem,
  readCookies, requireUser, setCookie, startSession, userView, verifyPassword,
} from "../auth.mjs";

const VERIFY_LIFETIME_MS = 48 * 60 * 60 * 1000;
const RESET_LIFETIME_MS = 60 * 60 * 1000;
const MAX_FAVORITES = 500;

const safeNext = (value) => typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value.slice(0, 300) : "/mypage";
const redirect = (response, location) => { response.writeHead(302, { Location: location, "Cache-Control": "no-store" }); response.end(); };
const cleanIds = (value) => Array.isArray(value) ? [...new Set(value.filter((id) => typeof id === "string" && id.length <= 100))].slice(0, MAX_FAVORITES) : [];

async function sendVerification(user) {
  const token = await issueEmailToken(user.id, "verify-email", VERIFY_LIFETIME_MS);
  await sendMail({ to: user.email, subject: "【おうち掲示板】メールアドレスの確認", text: `おうち掲示板へのご登録ありがとうございます。\n下のリンクを開いて、メールアドレスの確認を完了してください（48時間有効）。\n\n${appBaseUrl}/verify-email?token=${token}\n\n心当たりがない場合は、このメールを破棄してください。` });
}

function updateUser(userId, mutator) {
  return changeStore((next) => {
    const user = next.users.find((entry) => entry.id === userId);
    if (!user) return null;
    mutator(user, next);
    return user;
  });
}

export const accountRoutes = [
  { method: "GET", path: "/api/auth/me", handler: ({ request, response }) => {
    const user = currentUser(request);
    return sendJson(response, 200, { user: user ? userView(user) : null, googleEnabled: Boolean(googleConfig.clientId && googleConfig.clientSecret), mailConfigured: Boolean(mailConfig.resendApiKey && mailConfig.from), devTools: !production });
  } },

  { method: "POST", path: "/api/auth/signup", handler: async ({ request, response }) => {
    if (!allowRequest(`signup:${clientIp(request)}`, 10, 60 * 60 * 1000)) return sendJson(response, 429, { error: "登録の回数が多すぎます。時間をおいて再度お試しください。" });
    const body = await readJson(request);
    const email = normalizeEmail(body.email);
    if (!isEmail(email)) return sendJson(response, 400, { error: "メールアドレスの形式を確認してください。" });
    const problem = passwordProblem(body.password);
    if (problem) return sendJson(response, 400, { error: problem });
    if (body.agree !== true) return sendJson(response, 400, { error: "利用規約と個人情報の取扱いへの同意が必要です。" });
    const accountType = body.accountType === "company" ? "company" : "general";
    const passwordFields = await hashPassword(body.password);
    const user = await changeStore((next) => {
      if (next.users.some((entry) => entry.email === email && !entry.deletedAt)) return null;
      const created = { id: randomUUID(), email, emailVerified: false, name: cleanText(body.name, 40), accountType, ...passwordFields, favorites: cleanIds(body.favorites), identity: { status: "none" }, company: null, profileId: newProfileId(), createdAt: new Date().toISOString() };
      next.users.push(created);
      return created;
    });
    if (!user) return sendJson(response, 409, { error: "このメールアドレスでは登録できません。登録済みの場合はログインしてください。" });
    await startSession(request, response, user.id);
    await sendVerification(user);
    return sendJson(response, 201, { user: userView(user) });
  } },

  { method: "POST", path: "/api/auth/login", handler: async ({ request, response }) => {
    const body = await readJson(request);
    const email = normalizeEmail(body.email);
    if (!allowRequest(`login-ip:${clientIp(request)}`, 20, 15 * 60 * 1000) || !allowRequest(`login-email:${email}`, 8, 15 * 60 * 1000)) {
      return sendJson(response, 429, { error: "ログインの試行が多すぎます。15分後にもう一度お試しください。" });
    }
    const user = currentStore().users.find((entry) => entry.email === email && !entry.deletedAt);
    if (!(await verifyPassword(user, body.password)) || user.suspendedAt) return sendJson(response, 401, { error: "メールアドレスまたはパスワードが違います。" });
    await startSession(request, response, user.id);
    return sendJson(response, 200, { user: userView(user) });
  } },

  { method: "POST", path: "/api/auth/logout", handler: async ({ request, response }) => {
    await endSession(request, response);
    return sendJson(response, 200, { ok: true });
  } },

  { method: "POST", path: "/api/auth/verify-email", handler: async ({ request, response }) => {
    const body = await readJson(request);
    const userId = await consumeEmailToken(body.token, "verify-email");
    if (!userId) return sendJson(response, 400, { error: "確認リンクが無効か、期限が切れています。マイページから確認メールを再送してください。" });
    const user = await updateUser(userId, (entry) => { entry.emailVerified = true; entry.emailVerifiedAt = new Date().toISOString(); });
    return sendJson(response, 200, { user: user ? userView(user) : null });
  } },

  { method: "POST", path: "/api/auth/resend-verification", handler: async ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    if (user.emailVerified) return sendJson(response, 200, { ok: true });
    if (!allowRequest(`resend:${user.id}`, 3, 60 * 60 * 1000)) return sendJson(response, 429, { error: "再送は1時間に3回までです。" });
    await sendVerification(user);
    return sendJson(response, 200, { ok: true });
  } },

  { method: "POST", path: "/api/auth/password-reset/request", handler: async ({ request, response }) => {
    const body = await readJson(request);
    const email = normalizeEmail(body.email);
    if (!allowRequest(`reset:${clientIp(request)}`, 5, 60 * 60 * 1000)) return sendJson(response, 429, { error: "時間をおいて再度お試しください。" });
    const user = currentStore().users.find((entry) => entry.email === email && !entry.deletedAt);
    if (user) {
      const token = await issueEmailToken(user.id, "reset-password", RESET_LIFETIME_MS);
      await sendMail({ to: user.email, subject: "【おうち掲示板】パスワードの再設定", text: `下のリンクから新しいパスワードを設定してください（1時間有効）。\n\n${appBaseUrl}/reset-password?token=${token}\n\n心当たりがない場合は、このメールを破棄してください。` });
    }
    // 登録の有無は答えない
    return sendJson(response, 200, { ok: true });
  } },

  { method: "POST", path: "/api/auth/password-reset/confirm", handler: async ({ request, response }) => {
    const body = await readJson(request);
    const problem = passwordProblem(body.password);
    if (problem) return sendJson(response, 400, { error: problem });
    const userId = await consumeEmailToken(body.token, "reset-password");
    if (!userId) return sendJson(response, 400, { error: "リンクが無効か、期限が切れています。もう一度やり直してください。" });
    const fields = await hashPassword(body.password);
    await updateUser(userId, (user) => Object.assign(user, fields));
    await endAllSessions(userId);
    return sendJson(response, 200, { ok: true });
  } },

  // ---- Google ログイン（GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET を設定したときだけ） ----
  { method: "GET", path: "/api/auth/google/start", handler: ({ request, response, url }) => {
    if (!googleConfig.clientId || !googleConfig.clientSecret) return sendJson(response, 404, { error: "Googleログインは設定されていません。" });
    const state = randomBytes(24).toString("base64url");
    setCookie(request, response, "im_oauth", `${state}|${safeNext(url.searchParams.get("next"))}`, 600);
    const params = new URLSearchParams({ client_id: googleConfig.clientId, redirect_uri: `${appBaseUrl}/api/auth/google/callback`, response_type: "code", scope: "openid email profile", state, prompt: "select_account" });
    return redirect(response, `https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  } },

  { method: "GET", path: "/api/auth/google/callback", handler: async ({ request, response, url }) => {
    const [expectedState, next] = String(readCookies(request).im_oauth || "").split("|");
    setCookie(request, response, "im_oauth", "", 0);
    if (!expectedState || url.searchParams.get("state") !== expectedState || !url.searchParams.get("code")) return redirect(response, "/login?error=google");
    try {
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code: url.searchParams.get("code"), client_id: googleConfig.clientId, client_secret: googleConfig.clientSecret, redirect_uri: `${appBaseUrl}/api/auth/google/callback`, grant_type: "authorization_code" }),
      });
      const tokens = await tokenResponse.json();
      if (!tokenResponse.ok || !tokens.id_token) throw new Error("token exchange failed");
      // Google 自身に ID トークンを検証してもらう
      const infoResponse = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokens.id_token)}`);
      const info = await infoResponse.json();
      if (!infoResponse.ok || info.aud !== googleConfig.clientId || !info.sub || String(info.email_verified) !== "true") throw new Error("invalid id token");
      const email = normalizeEmail(info.email);
      // 同じメールアドレスの会員がいれば同じアカウントとして扱う（Google 側で確認済みのメールに限る）
      const user = await changeStore((store) => {
        let found = store.users.find((entry) => entry.googleSub === info.sub && !entry.deletedAt) || store.users.find((entry) => entry.email === email && !entry.deletedAt);
        if (found?.suspendedAt) return null;
        if (!found) {
          found = { id: randomUUID(), email, emailVerified: true, emailVerifiedAt: new Date().toISOString(), name: cleanText(info.name, 40), accountType: "general", favorites: [], identity: { status: "none" }, company: null, profileId: newProfileId(), createdAt: new Date().toISOString() };
          store.users.push(found);
        }
        found.googleSub = info.sub;
        if (!found.emailVerified) { found.emailVerified = true; found.emailVerifiedAt = new Date().toISOString(); }
        return found;
      });
      if (!user) return redirect(response, "/login?error=suspended");
      await startSession(request, response, user.id);
      return redirect(response, safeNext(next));
    } catch (error) {
      console.warn("Google login failed:", error?.message || error);
      return redirect(response, "/login?error=google");
    }
  } },

  // ---- お気に入り（ログイン不要。ログインしたらアカウントに引き継ぐ） ----
  { method: "POST", path: "/api/me/favorites/merge", handler: async ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const body = await readJson(request);
    const updated = await updateUser(user.id, (entry) => { entry.favorites = cleanIds([...cleanIds(body.ids), ...(entry.favorites || [])]); });
    return sendJson(response, 200, { favorites: updated.favorites });
  } },

  { method: "PUT", path: "/api/me/favorites", handler: async ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const body = await readJson(request);
    const updated = await updateUser(user.id, (entry) => { entry.favorites = cleanIds(body.ids); });
    return sendJson(response, 200, { favorites: updated.favorites });
  } },

  // ---- 保存した検索条件（ログインしなくても使え、ログインしたらアカウントに保存する） ----
  { method: "POST", path: "/api/me/saved-searches/merge", handler: async ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const body = await readJson(request);
    const updated = await updateUser(user.id, (entry) => { entry.savedSearches = mergeSavedSearches(body.searches, entry.savedSearches || []); });
    return sendJson(response, 200, { savedSearches: updated.savedSearches });
  } },

  { method: "PUT", path: "/api/me/saved-searches", handler: async ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const body = await readJson(request);
    const updated = await updateUser(user.id, (entry) => { entry.savedSearches = cleanSavedSearches(body.searches); });
    return sendJson(response, 200, { savedSearches: updated.savedSearches });
  } },

  // ---- プロフィール ----
  { method: "PATCH", path: "/api/me", handler: async ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const body = await readJson(request);
    let profile = null;
    if (body.profile && typeof body.profile === "object") {
      const checked = profileInput(body.profile, user.profile || {});
      if (checked.error) return sendJson(response, 400, { error: checked.error });
      profile = checked.profile;
    }
    const updated = await updateUser(user.id, (entry) => {
      if (profile) entry.profile = profile;
      if (typeof body.name === "string") entry.name = cleanText(body.name, 40);
      if (body.accountType === "general" || body.accountType === "company") entry.accountType = body.accountType;
      if (typeof body.notifyEmail === "boolean") entry.notifyEmail = body.notifyEmail;
      if (typeof body.shareReadStatus === "boolean") entry.shareReadStatus = body.shareReadStatus;
    });
    return sendJson(response, 200, { user: userView(updated) });
  } },

  { method: "POST", path: "/api/me/password", handler: async ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    if (!allowRequest(`password-change:${user.id}`, 8, 15 * 60 * 1000)) return sendJson(response, 429, { error: "時間をおいて再度お試しください。" });
    const body = await readJson(request);
    if (user.passwordHash && !(await verifyPassword(user, body.current))) return sendJson(response, 403, { error: "現在のパスワードが違います。" });
    const problem = passwordProblem(body.password);
    if (problem) return sendJson(response, 400, { error: problem });
    const fields = await hashPassword(body.password);
    await updateUser(user.id, (entry) => Object.assign(entry, fields));
    await endAllSessions(user.id);
    await startSession(request, response, user.id);
    return sendJson(response, 200, { ok: true });
  } },

  // ---- 本人確認（外部 eKYC を入れるまでは、申請内容を運営者が確認する） ----
  { method: "POST", path: "/api/me/identity", handler: async ({ request, response }) => {
    const user = requireUser(request, response, { emailVerified: true });
    if (!user) return;
    const body = await readJson(request);
    const legalName = cleanText(body.legalName, 60);
    const documentType = ["driver-license", "my-number-card", "other"].includes(body.documentType) ? body.documentType : "";
    if (!legalName || !documentType) return sendJson(response, 400, { error: "氏名と本人確認書類の種類を入力してください。" });
    if (user.identity?.status === "verified") return sendJson(response, 200, { user: userView(user) });
    // 書類の画像はここでは受け取らない（不要な個人情報を持たないため。eKYC 導入時に外部サービスで確認する）
    const updated = await updateUser(user.id, (entry) => { entry.identity = { status: "pending", legalName, documentType, submittedAt: new Date().toISOString() }; });
    return sendJson(response, 200, { user: userView(updated) });
  } },

  // 開発用：本人確認をすぐ完了にする（本番モードでは使えない）
  { method: "POST", path: "/api/me/identity/dev-verify", handler: async ({ request, response }) => {
    if (production) return sendJson(response, 404, { error: "APIのURLが見つかりません。" });
    const user = requireUser(request, response);
    if (!user) return;
    const updated = await updateUser(user.id, (entry) => { entry.emailVerified = true; entry.identity = { ...(entry.identity || {}), status: "verified", verifiedAt: new Date().toISOString(), verifiedBy: "dev" }; });
    return sendJson(response, 200, { user: userView(updated) });
  } },

  // ---- 宅建業者の確認申請 ----
  { method: "POST", path: "/api/me/company", handler: async ({ request, response }) => {
    const user = requireUser(request, response, { emailVerified: true });
    if (!user) return;
    const body = await readJson(request);
    const company = { name: cleanText(body.name, 120), address: cleanText(body.address, 200), representative: cleanText(body.representative, 60), licenseNumber: cleanText(body.licenseNumber, 60) };
    if (!company.name || !company.address || !company.representative || !company.licenseNumber) return sendJson(response, 400, { error: "会社名・所在地・代表者名・宅建業免許番号を入力してください。" });
    const updated = await updateUser(user.id, (entry) => { entry.accountType = "company"; entry.company = { ...company, status: "pending", submittedAt: new Date().toISOString() }; });
    return sendJson(response, 200, { user: userView(updated) });
  } },

  // ---- 退会（アカウント削除） ----
  { method: "DELETE", path: "/api/me", handler: async ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const body = await readJson(request);
    if (user.passwordHash && !(await verifyPassword(user, body.password))) return sendJson(response, 403, { error: "パスワードが違います。" });
    await changeStore((next) => {
      const entry = next.users.find((item) => item.id === user.id);
      // 個人情報を消し、掲載中の物件は掲載終了、進行中のトークは終了にする
      Object.assign(entry, { email: `deleted-${entry.id}@invalid`, name: "退会済み", passwordHash: "", passwordSalt: "", googleSub: "", favorites: [], savedSearches: [], identity: { status: "none" }, company: null, deletedAt: new Date().toISOString() });
      for (const property of next.properties) if (property.ownerUserId === user.id && !["sold", "closed", "rejected"].includes(property.status)) property.status = "closed";
      for (const talk of next.talks) if ((talk.requesterUserId === user.id || talk.ownerUserId === user.id) && talk.status === "open") { talk.status = "closed"; talk.closedAt = new Date().toISOString(); }
      next.sessions = next.sessions.filter((session) => session.userId !== user.id);
      next.profileLinks = (next.profileLinks || []).filter((link) => link.userId !== user.id);
    });
    await endSession(request, response);
    return sendJson(response, 200, { ok: true });
  } },
];

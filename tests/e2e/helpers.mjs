// E2Eテストの共通部品（run.mjs が起動したサーバーに対して使う）
export const base = process.env.E2E_BASE_URL || "http://127.0.0.1:5173";
const adminPassword = process.env.E2E_ADMIN_PASSWORD || "";
export const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");

/** ブラウザーを開く。外部のサイト（フォントなど）には通信しない */
export async function openBrowser(options = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
  const page = await context.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e)));
  return { browser, context, page, errors, close: () => browser.close() };
}

let adminToken = "";
export async function admin(method, path, body) {
  if (!adminToken) adminToken = (await (await fetch(base + "/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify({ password: adminPassword }) })).json()).token;
  const r = await fetch(base + path, { method, headers: { Authorization: "Bearer " + adminToken, "Content-Type": "application/json", Origin: base }, body: body ? JSON.stringify(body) : undefined });
  return r.json();
}

/** Cookie を覚えて API を呼ぶ利用者 */
export function client() {
  let cookie = "";
  const j = async (method, path, body) => {
    const h = { Origin: base }; if (body !== undefined) h["Content-Type"] = "application/json"; if (cookie) h.Cookie = cookie;
    const r = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
    for (const c of r.headers.getSetCookie?.() || []) { const [pair] = c.split(";"); const [k, v] = pair.split("="); if (k === "im_session") cookie = v ? `im_session=${v}` : ""; }
    let data = null; try { data = await r.json(); } catch { /* 本文なし */ }
    return { status: r.status, data };
  };
  return { j, get session() { return cookie.split("=")[1] || ""; } };
}

let seq = 0;
/** 会員を作る（verified=true ならメール確認と本人確認まで済ませる＝掲載できる会員） */
export async function member(name = "テスト会員", verified = true) {
  const email = `e2e-${Date.now()}-${seq++}@example.com`;
  const c = client();
  await c.j("POST", "/api/auth/signup", { email, password: "password123", name, agree: true });
  if (verified) {
    const d = await admin("GET", "/api/admin/data");
    const token = d.outbox.find((m) => m.to === email).text.match(/token=([\w-]+)/)[1];
    await c.j("POST", "/api/auth/verify-email", { token });
    await admin("POST", `/api/admin/users/${d.users.find((u) => u.email === email).id}/identity`, { decision: "verified" });
  }
  return Object.assign(c, { email });
}

/** ブラウザーにログイン状態を入れる */
export async function signIn(context, c) { await context.addCookies([{ name: "im_session", value: c.session, url: base }]); }

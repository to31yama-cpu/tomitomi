// URL・資料からの取り込み（仕様書 v0.2 の 4・5 章「物件URLからの情報取り込み」）。
//
// 方針（docs/legal-review.md）：
// - 不動産ポータル（SUUMO・アットホーム・LIFULL HOME'S など）のページは自動では取得しない。
//   各サイトの規約で、許諾のない複製・転載が禁止されているため。ポータルの物件は、掲載者が
//   自分のページの文章を貼り付け、写真は手元のファイルから載せる（画面側で案内する）。
// - それ以外（自社サイトなど）は、掲載者が「自分が作成した、または権利者の許諾を得た情報」と
//   確認した場合だけ取得する。robots.txt で拒否されているページは取得しない。
// - 外部へ取りに行くため、社内ネットワークなどへのアクセス（SSRF）を防ぐ：公開IPのみ、
//   リダイレクトのたびに再確認、時間・大きさの上限、HTML と画像以外は受け取らない。
import { randomUUID } from "node:crypto";
import { lookup } from "node:dns/promises";
import { mkdir, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import path from "node:path";
import { uploadsDirectory } from "../config.mjs";
import { readJson, sendJson } from "../http.mjs";
import { requireUser } from "../auth.mjs";
import { allowRequest } from "../security.mjs";
import { stripImageMetadata } from "../imageMetadata.mjs";

const USER_AGENT = "AkimatchImporter/1.0 (+https://akimatch.example/import)";
const PAGE_LIMIT = 2 * 1024 * 1024;
const IMAGE_LIMIT = 10 * 1024 * 1024;
const MAX_IMAGES = 20;
const TIMEOUT_MS = 8000;

/** 自動取得しないポータル（規約で許諾のない複製・転載が禁止されているもの）。サブドメインも含む。 */
export const PORTAL_HOSTS = ["suumo.jp", "athome.co.jp", "homes.co.jp", "realestate.yahoo.co.jp", "chintai.net", "homemate.co.jp", "sumaity.com", "smocca.jp", "reins.or.jp", "rakumachi.jp", "kenbiya.com", "fudousan.or.jp",
  // ポータルの画像配信用のドメイン
  "suumo.com", "athome.jp", "homes.jp", "lifull.com", "lifull.jp"];
export const isPortalHost = (host) => PORTAL_HOSTS.some((portal) => host === portal || host.endsWith(`.${portal}`));

/** 自動テスト専用：IMPORT_ALLOW_PRIVATE_FOR_TESTS=1 のときだけ手元のサーバーから取り込める。本番では絶対に設定しない。 */
const allowPrivate = () => process.env.IMPORT_ALLOW_PRIVATE_FOR_TESTS === "1";

function privateAddress(address) {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v6 = address.toLowerCase();
  if (v6.startsWith("::ffff:")) return privateAddress(v6.slice(7));
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe8") || v6.startsWith("fe9") || v6.startsWith("fea") || v6.startsWith("feb") || v6.startsWith("ff");
}

class ImportError extends Error { constructor(message, code = "failed", status = 422) { super(message); this.code = code; this.status = status; } }

/** URL を検査する（http/https・ポータルでない・公開IP）。 */
async function checkUrl(raw, { allowPortal = false } = {}) {
  let url;
  try { url = new URL(String(raw || "").trim()); } catch { throw new ImportError("URLの形式を確認してください。", "invalid", 400); }
  if (!["http:", "https:"].includes(url.protocol)) throw new ImportError("http または https のURLを入力してください。", "invalid", 400);
  if (url.username || url.password) throw new ImportError("このURLは取り込めません。", "invalid", 400);
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!allowPortal && isPortalHost(host)) throw new ImportError("不動産ポータルサイトのページは、自動では取り込めません。", "portal");
  if (url.port && !["80", "443", ""].includes(url.port) && !allowPrivate()) throw new ImportError("このURLは取り込めません。", "invalid", 400);
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => { throw new ImportError("ページが見つかりませんでした。URLを確認してください。", "notfound"); });
  if (!allowPrivate() && addresses.some((entry) => privateAddress(entry.address))) throw new ImportError("このURLは取り込めません。", "invalid", 400);
  return url;
}

/** 上限つきで取得する。リダイレクトは手動でたどり、そのたびに URL を検査する。 */
async function fetchLimited(rawUrl, { limit, accept, allowPortal = false }) {
  let url = await checkUrl(rawUrl, { allowPortal });
  for (let hop = 0; hop < 4; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response;
    try { response = await fetch(url, { redirect: "manual", signal: controller.signal, headers: { "User-Agent": USER_AGENT, Accept: accept } }); }
    catch { clearTimeout(timer); throw new ImportError("ページを読み込めませんでした（時間切れ・接続できない）。", "unreachable"); }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      clearTimeout(timer);
      const next = response.headers.get("location");
      if (!next) throw new ImportError("ページを読み込めませんでした。", "unreachable");
      url = await checkUrl(new URL(next, url).toString(), { allowPortal });
      continue;
    }
    if (!response.ok) { clearTimeout(timer); throw new ImportError(`ページを読み込めませんでした（${response.status}）。`, "unreachable"); }
    const declared = Number(response.headers.get("content-length") || 0);
    if (declared > limit) { clearTimeout(timer); throw new ImportError("ファイルが大きすぎます。", "too-large"); }
    const chunks = []; let size = 0;
    try {
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > limit) { controller.abort(); throw new ImportError("ファイルが大きすぎます。", "too-large"); }
        chunks.push(chunk);
      }
    } catch (error) { clearTimeout(timer); if (error instanceof ImportError) throw error; throw new ImportError("ページを読み込めませんでした。", "unreachable"); }
    clearTimeout(timer);
    return { url, type: String(response.headers.get("content-type") || "").toLowerCase(), data: Buffer.concat(chunks) };
  }
  throw new ImportError("転送が多すぎるため読み込めませんでした。", "unreachable");
}

/** robots.txt で、このページの取得が拒否されていないか（読めなければ許可とみなす）。 */
export function robotsAllows(robotsText, pathName, agent = "AkimatchImporter") {
  const groups = []; let current = null; let lastWasAgent = false;
  for (const rawLine of String(robotsText).split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, "").trim();
    const match = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!match) continue;
    const key = match[1].toLowerCase(); const value = match[2].trim();
    if (key === "user-agent") { if (!lastWasAgent || !current) { current = { agents: [], rules: [] }; groups.push(current); } current.agents.push(value.toLowerCase()); lastWasAgent = true; continue; }
    lastWasAgent = false;
    if (current && (key === "allow" || key === "disallow")) current.rules.push({ allow: key === "allow", path: value });
  }
  const mine = groups.filter((group) => group.agents.some((name) => name !== "*" && agent.toLowerCase().includes(name)));
  const rules = (mine.length ? mine : groups.filter((group) => group.agents.includes("*"))).flatMap((group) => group.rules).filter((rule) => rule.path);
  let best = null;
  for (const rule of rules) {
    const pattern = new RegExp("^" + rule.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    if (pattern.test(pathName) && (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow))) best = rule;
  }
  return !best || best.allow;
}

const decodeEntities = (text) => text.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i")); return m ? decodeEntities(m[1] ?? m[2] ?? m[3] ?? "") : ""; };

/** HTML から、タイトル・説明・本文（表は「項目：値」の行に）・画像URL を取り出す。 */
export function extractFromHtml(html, baseUrl) {
  const meta = (name) => { const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)\\s*=\\s*["']${name}["'][^>]*>`, "i"))?.[0]; return tag ? attr(tag, "content").trim() : ""; };
  const title = meta("og:title") || decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim();
  const description = meta("og:description") || meta("description");
  const jsonLd = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join("\n");
  const body = html
    .replace(/<(script|style|noscript|svg|iframe|template)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(header|footer|nav)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(th|dt)>\s*<(td|dd)[^>]*>/gi, "：")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|tr|h[1-6]|dd|dt|section|table)>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const text = decodeEntities(body).split("\n").map((line) => line.replace(/[ \t　]+/g, " ").trim()).filter(Boolean).join("\n").slice(0, 20000);
  const images = [];
  const add = (src) => {
    if (!src) return;
    try {
      const url = new URL(src, baseUrl);
      if (!["http:", "https:"].includes(url.protocol)) return;
      if (!/\.(jpe?g|png|webp)(\?|$)/i.test(url.pathname + url.search) && !/image|photo|img/i.test(url.pathname)) return;
      if (/logo|icon|sprite|banner|button|btn|spacer|blank|loading|avatar|badge|qr/i.test(url.pathname)) return;
      if (!images.includes(url.toString())) images.push(url.toString());
    } catch { /* 読めないURLは無視 */ }
  };
  add(meta("og:image"));
  for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
    const width = Number(attr(tag, "width")) || 0; const height = Number(attr(tag, "height")) || 0;
    if ((width && width < 120) || (height && height < 90)) continue;
    add(attr(tag, "data-src") || attr(tag, "src"));
  }
  for (const m of jsonLd.matchAll(/"image"\s*:\s*(\[[^\]]*\]|"[^"]+")/g)) for (const src of m[1].match(/"([^"]+)"/g) || []) add(src.slice(1, -1));
  return { title, description, text, images: images.slice(0, MAX_IMAGES * 2) };
}

function imageType(data) {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "jpg";
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") return "webp";
  return "";
}

const fail = (response, error) => error instanceof ImportError
  ? sendJson(response, error.status, { error: error.message, code: error.code })
  : sendJson(response, 500, { error: "取り込みに失敗しました。" });

export const importRoutes = [
  // ページから物件情報を取り出す（保存はしない。画面側で読み取り・確認してから下書きに入れる）
  { method: "POST", path: "/api/import/page", handler: async ({ request, response }) => {
    const user = requireUser(request, response, { emailVerified: true });
    if (!user) return;
    if (!allowRequest(`import-page:${user.id}`, 20, 60 * 60 * 1000)) return sendJson(response, 429, { error: "取り込みの回数が多すぎます。1時間後にもう一度お試しください。" });
    const body = await readJson(request);
    if (body.rightsConfirmed !== true) return sendJson(response, 400, { error: "取り込む情報と写真の権利について確認してください。", code: "rights" });
    try {
      const target = await checkUrl(body.url);
      // robots.txt で拒否されているページは取得しない
      try {
        const robots = await fetchLimited(new URL("/robots.txt", target).toString(), { limit: 512 * 1024, accept: "text/plain" });
        if (!robotsAllows(robots.data.toString("utf8"), target.pathname + target.search)) throw new ImportError("このページは、サイトの設定（robots.txt）で自動取得が許可されていません。", "robots");
      } catch (error) { if (error instanceof ImportError && error.code === "robots") throw error; }
      const page = await fetchLimited(target.toString(), { limit: PAGE_LIMIT, accept: "text/html,application/xhtml+xml" });
      if (!/html|xml/.test(page.type)) throw new ImportError("物件ページ（HTML）のURLを入力してください。", "not-html");
      const charset = page.type.match(/charset=([\w-]+)/)?.[1] || page.data.toString("latin1", 0, 2048).match(/charset=["']?([\w-]+)/i)?.[1] || "utf-8";
      let html;
      try { html = new TextDecoder(charset.toLowerCase() === "shift_jis" ? "shift_jis" : charset).decode(page.data); } catch { html = page.data.toString("utf8"); }
      return sendJson(response, 200, { source: page.url.toString(), ...extractFromHtml(html, page.url) });
    } catch (error) { return fail(response, error); }
  } },

  // 選んだ写真を取り込み、こちらのサーバーに保存する（撮影場所などの付加情報は削除）
  { method: "POST", path: "/api/import/images", handler: async ({ request, response }) => {
    const user = requireUser(request, response, { emailVerified: true });
    if (!user) return;
    if (!allowRequest(`import-images:${user.id}`, 60, 60 * 60 * 1000)) return sendJson(response, 429, { error: "取り込みの回数が多すぎます。1時間後にもう一度お試しください。" });
    const body = await readJson(request);
    if (body.rightsConfirmed !== true) return sendJson(response, 400, { error: "取り込む写真の権利について確認してください。", code: "rights" });
    const urls = (Array.isArray(body.urls) ? body.urls : []).map(String).slice(0, MAX_IMAGES);
    const saved = []; const failed = [];
    await mkdir(uploadsDirectory, { recursive: true });
    for (const url of urls) {
      try {
        const file = await fetchLimited(url, { limit: IMAGE_LIMIT, accept: "image/jpeg,image/png,image/webp" });
        const extension = imageType(file.data);
        if (!extension) throw new ImportError("画像ではありません。", "not-image");
        const cleaned = stripImageMetadata(file.data, extension);
        const fileName = `${randomUUID()}.${extension}`;
        await writeFile(path.join(uploadsDirectory, fileName), cleaned, { flag: "wx", mode: 0o600 });
        saved.push({ source: url, url: `/api/uploads/${fileName}` });
      } catch (error) { failed.push({ source: url, error: error instanceof ImportError ? error.message : "取り込めませんでした。" }); }
    }
    return sendJson(response, 200, { saved, failed });
  } },
];

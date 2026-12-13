import { createServer } from "node:http";
import { randomBytes, randomUUID, createHash, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, mkdir, readFile, readdir, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import specialNoteDefinitions from "./src/specialNoteTags.json" with { type: "json" };

const root = path.dirname(fileURLToPath(import.meta.url));
const production = process.argv.includes("--production") || process.env.NODE_ENV === "production";
const port = Number.parseInt(process.env.PORT || "3000", 10) || 3000;
const dataFile = path.resolve(process.env.DATA_FILE || path.join(root, "data", "marketplace.json"));
const uploadsDirectory = path.join(path.dirname(dataFile), "uploads");
const distDirectory = path.join(root, "dist");
const allowedCategories = new Set(["free", "bargain", "paid-transfer"]);
const allowedListingRoles = new Set(["owner", "authorized-agent", "business"]);
const allowedAvailability = new Set(["open", "paused", "closed"]);
const allowedSelectionPriorities = new Set(["reuse", "timing", "price", "other", "any"]);
const allowedInquiryStatus = new Set(["new", "in-progress", "closed"]);
const maxBodyBytes = 512 * 1024;
const maxImageBytes = 3 * 1024 * 1024;
const uploadedImagePattern = /^\/api\/uploads\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/;
const tokenLifetimeMs = 8 * 60 * 60 * 1000;
const adminPassword = process.env.ADMIN_PASSWORD?.trim() || (production ? "" : "demo-admin");
const adminTokens = new Map();
const requestWindows = new Map();

const emptyStore = () => ({ version: 1, properties: [], inquiries: [], wishes: [], reports: [], contactRequests: [] });

async function loadStore() {
  try {
    const parsed = JSON.parse(await readFile(dataFile, "utf8"));
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.properties) || !Array.isArray(parsed.inquiries) || !Array.isArray(parsed.wishes) || !Array.isArray(parsed.reports)) {
      throw new Error("Saved marketplace data has an unexpected shape.");
    }
    return { version: 1, properties: parsed.properties, inquiries: parsed.inquiries, wishes: parsed.wishes, reports: parsed.reports, contactRequests: Array.isArray(parsed.contactRequests) ? parsed.contactRequests : [] };
  } catch (error) {
    if (error?.code === "ENOENT") return emptyStore();
    if (error instanceof SyntaxError || error?.message?.includes("unexpected shape")) {
      const backup = `${dataFile}.invalid-${Date.now()}`;
      try { await rename(dataFile, backup); console.error(`Saved data was malformed; preserved a copy at ${path.basename(backup)}.`); } catch { /* keep startup recoverable */ }
      return emptyStore();
    }
    throw error;
  }
}

let store = await loadStore();
let changeQueue = Promise.resolve();

async function cleanupOrphanUploads(candidateUrls) {
  let urls = candidateUrls;
  if (!urls) {
    let names;
    try { names = await readdir(uploadsDirectory); }
    catch (error) { if (error?.code === "ENOENT") return; throw error; }
    urls = names.map((name) => `/api/uploads/${name}`);
  }
  const referenced = new Set(store.properties.flatMap((property) => Array.isArray(property.images) ? property.images : []));
  for (const url of urls) {
    const match = uploadedImagePattern.exec(url);
    if (!match || referenced.has(url)) continue;
    try { await unlink(path.join(uploadsDirectory, match[1])); }
    catch (error) { if (error?.code !== "ENOENT") console.warn("Unable to remove an unused uploaded image:", error?.message || error); }
  }
}

async function persistSnapshot(snapshot) {
  await mkdir(path.dirname(dataFile), { recursive: true });
  const temporaryFile = `${dataFile}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(temporaryFile, JSON.stringify(snapshot, null, 2), { encoding: "utf8", mode: 0o600 });
  await rename(temporaryFile, dataFile);
}

function changeStore(mutator) {
  const operation = changeQueue.then(async () => {
    const next = structuredClone(store);
    const result = mutator(next);
    await persistSnapshot(next);
    store = next;
    return result;
  });
  changeQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

function sendJson(response, status, value) {
  const body = JSON.stringify(value);
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body), "Cache-Control": "no-store" });
  response.end(body);
}

function cleanText(value, limit = 1000) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, limit);
}

function cleanImages(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 6).map((image) => cleanText(image, 2000)).filter((image) => {
    if (uploadedImagePattern.test(image)) return true;
    try { return new URL(image).protocol === "https:"; } catch { return false; }
  });
}

const specialNoteIds = specialNoteDefinitions.map((tag) => tag.id);
const specialNoteById = new Map(specialNoteDefinitions.map((tag) => [tag.id, tag]));
const specialNoteByText = new Map(specialNoteDefinitions.flatMap((tag) => [[tag.label, tag.id], ...tag.legacy.map((word) => [word, tag.id])]));

// Lenient: used for stored records written before tags existed (legacy "相続・私道" strings).
function normalizeSpecialNoteTags(tags, legacyText) {
  const found = new Set();
  const take = (value) => {
    if (typeof value !== "string") return;
    const text = value.trim();
    const id = specialNoteById.has(text) ? text : specialNoteByText.get(text);
    if (id) found.add(id);
  };
  if (Array.isArray(tags)) tags.forEach(take);
  if (found.size === 0 && typeof legacyText === "string") legacyText.split(/[・、,，/／\s]+/).forEach(take);
  return specialNoteIds.filter((id) => found.has(id));
}

// Strict: used for new input from owners. Unknown values are rejected rather than silently dropped.
function validateSpecialNoteTags(value) {
  if (!Array.isArray(value) || value.length > specialNoteIds.length || value.some((tag) => typeof tag !== "string" || !specialNoteById.has(tag))) {
    throw Object.assign(new Error("特記事項は一覧から選択してください。"), { status: 400 });
  }
  return specialNoteIds.filter((id) => value.includes(id));
}

function withSpecialNotes(property) {
  const specialNoteTags = normalizeSpecialNoteTags(property.specialNoteTags, property.specialNotes);
  const legacyTakeover = property.category === "paid-takeover";
  const category = legacyTakeover ? "bargain" : property.category;
  const ownerContribution = category === "bargain" && Number.isFinite(Number(property.ownerContribution)) && Number(property.ownerContribution) >= 0
    ? Number(property.ownerContribution)
    : category === "bargain" && legacyTakeover && Number.isFinite(Number(property.price)) && Number(property.price) >= 0 ? Number(property.price) : 0;
  return { ...property, category, price: legacyTakeover ? 0 : property.price, ownerContribution, specialNoteTags, specialNotes: specialNoteTags.map((id) => specialNoteById.get(id).label).join("・") };
}

function propertyInput(input, existing = {}) {
  const source = input && typeof input === "object" ? input : {};
  const rawCategory = cleanText(source.category ?? existing.category, 30);
  const legacyTakeover = rawCategory === "paid-takeover";
  const category = legacyTakeover ? "bargain" : rawCategory;
  const listingRole = cleanText(source.listingRole ?? existing.listingRole ?? "owner", 30);
  const price = legacyTakeover ? 0 : category === "free" ? 0 : Number(source.price ?? existing.price);
  const requestedOwnerContribution = legacyTakeover
    ? Number(source.ownerContribution ?? source.price ?? existing.ownerContribution ?? existing.price)
    : Number(source.ownerContribution ?? existing.ownerContribution ?? 0);
  const ownerContribution = category === "bargain" ? requestedOwnerContribution : 0;
  const email = cleanText(source.contactEmail ?? existing.contactEmail, 254);
  if (!allowedCategories.has(category)) throw Object.assign(new Error("掲載区分を選択してください。"), { status: 400 });
  if (!allowedListingRoles.has(listingRole)) throw Object.assign(new Error("掲載者の立場を選択してください。"), { status: 400 });
  if (!Number.isFinite(price) || price < 0) throw Object.assign(new Error("希望価格を確認してください。"), { status: 400 });
  if (!Number.isFinite(ownerContribution) || ownerContribution < 0) throw Object.assign(new Error("所有者の費用負担額を確認してください。"), { status: 400 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Object.assign(new Error("メールアドレスの形式を確認してください。"), { status: 400 });
  if (!cleanText(source.title ?? existing.title, 120)) throw Object.assign(new Error("物件タイトルを入力してください。"), { status: 400 });
  if (!cleanText(source.prefecture ?? existing.prefecture, 20) || !cleanText(source.municipality ?? existing.municipality, 80)) throw Object.assign(new Error("所在地を入力してください。"), { status: 400 });
  if (!cleanText(source.contactName ?? existing.contactName, 120) || !cleanText(source.contactPhone ?? existing.contactPhone, 60)) throw Object.assign(new Error("掲載者の連絡先を入力してください。"), { status: 400 });
  const textFields = [
    ["title", 120], ["prefecture", 20], ["municipality", 80], ["propertyType", 60], ["floorPlan", 60],
    ["structure", 100], ["builtYear", 60], ["buildingArea", 40], ["landArea", 40], ["condition", 4000],
    ["occupancy", 50], ["parking", 500], ["utilities", 800], ["access", 800], ["repairs", 1500],
    ["notes", 3000], ["rights", 1000], ["disclosure", 1500], ["contactName", 120], ["contactEmail", 254],
    ["contactPhone", 60], ["handover", 100], ["zoning", 300], ["taxAmount", 100], ["preferredUse", 1000],
  ];
  const result = {};
  for (const [key, limit] of textFields) result[key] = cleanText(source[key] ?? existing[key] ?? "", limit);
  result.category = category;
  result.listingRole = listingRole;
  result.price = price;
  result.ownerContribution = ownerContribution;
  result.images = cleanImages(source.images ?? existing.images);
  result.availability = allowedAvailability.has(source.availability) ? source.availability : (existing.availability || "open");
  const selectionPriority = cleanText(source.selectionPriority ?? existing.selectionPriority ?? "any", 20);
  result.selectionPriority = allowedSelectionPriorities.has(selectionPriority) ? selectionPriority : "any";
  result.specialNoteTags = source.specialNoteTags !== undefined
    ? validateSpecialNoteTags(source.specialNoteTags)
    : normalizeSpecialNoteTags(existing.specialNoteTags, typeof source.specialNotes === "string" ? source.specialNotes : existing.specialNotes);
  result.specialNotes = result.specialNoteTags.map((id) => specialNoteById.get(id).label).join("・");
  return result;
}

function publicProperty(property) {
  const { editCodeHash, editCodeSalt, contactName, contactEmail, contactPhone, ...rest } = withSpecialNotes(property);
  return { ...rest, contactName: "", contactEmail: "", contactPhone: "", editCode: "" };
}

function adminProperty(property) {
  const { editCodeHash, editCodeSalt, ...rest } = withSpecialNotes(property);
  return { ...rest, editCode: "" };
}

function hashCode(code, salt) {
  return createHash("sha256").update(`${salt}:${code}`).digest();
}

function verifyEditCode(property, code) {
  if (!property?.editCodeHash || !property?.editCodeSalt) return false;
  const expected = Buffer.from(property.editCodeHash, "hex");
  const actual = hashCode(cleanText(code, 40).toUpperCase(), property.editCodeSalt);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function allowRequest(key, limit, windowMs) {
  const now = Date.now();
  const record = requestWindows.get(key);
  if (!record || now - record.start > windowMs) {
    requestWindows.set(key, { start: now, count: 1 });
    return true;
  }
  record.count += 1;
  return record.count <= limit;
}

function allowOwnerEditAttempt(request, response) {
  const ip = request.socket.remoteAddress || "unknown";
  if (allowRequest(`owner-edit:${ip}`, 12, 15 * 60 * 1000)) return true;
  sendJson(response, 429, { error: "編集コードの確認が続けて失敗しました。15分後にもう一度お試しください。" });
  return false;
}

function sameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === request.headers.host; } catch { return false; }
}

async function readBuffer(request, limit = maxBodyBytes) {
  let bytes = 0;
  const chunks = [];
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > limit) throw Object.assign(new Error("送信内容が大きすぎます。"), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(request, limit = maxBodyBytes) {
  const body = await readBuffer(request, limit);
  if (body.length === 0) return {};
  try { return JSON.parse(body.toString("utf8")); }
  catch { throw Object.assign(new Error("JSON形式の送信内容を読み取れませんでした。"), { status: 400 }); }
}

function imageFileType(header, data) {
  const type = String(header || "").split(";")[0].trim().toLowerCase();
  if (type === "image/jpeg" && data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return { extension: "jpg", contentType: type };
  if (type === "image/png" && data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { extension: "png", contentType: type };
  if (type === "image/webp" && data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") return { extension: "webp", contentType: type };
  throw Object.assign(new Error("JPEG・PNG・WebPの画像ファイルを選んでください。"), { status: 415 });
}

function tokenFor(request) {
  const authorization = request.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const record = adminTokens.get(token);
  if (!record || record.expiresAt <= Date.now()) {
    if (token) adminTokens.delete(token);
    return null;
  }
  return token;
}

function requireAdmin(request, response) {
  if (tokenFor(request)) return true;
  sendJson(response, 401, { error: "ログインの有効期限が切れました。もう一度ログインしてください。" });
  return false;
}

const allowedContactPurposes = new Set(["見学したい", "条件を聞きたい", "譲渡・購入を検討したい", "その他"]);
const allowedContactTimings = new Set(["できるだけ早く", "1か月以内", "時期は未定"]);
const contactRequestLifetimeMs = 90 * 24 * 60 * 60 * 1000;

function verifyRequestCode(record, code) {
  if (!record?.requestCodeHash || !record?.requestCodeSalt) return false;
  const expected = Buffer.from(record.requestCodeHash, "hex");
  const actual = hashCode(cleanText(code, 40).toUpperCase(), record.requestCodeSalt);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function ownerContactRequestView(record) {
  // 承認前は申請者の連絡先を掲載者にも見せない。承認で双方の連絡先が開示される。
  const view = { id: record.id, propertyId: record.propertyId, name: record.name, purpose: record.purpose, timing: record.timing, status: record.status, createdAt: record.createdAt };
  if (record.status === "approved") { view.email = record.email; view.phone = record.phone; }
  return view;
}

async function handleApi(request, response, url) {
  const method = request.method || "GET";
  const pathname = url.pathname;
  const writeRequest = !["GET", "HEAD", "OPTIONS"].includes(method);
  if (writeRequest && !sameOrigin(request)) return sendJson(response, 403, { error: "この送信元からの更新は受け付けていません。" });
  if (pathname === "/api/health" && method === "GET") {
    return sendJson(response, 200, { ok: true, mode: production ? "production" : "development", adminLoginConfigured: Boolean(adminPassword), demoAdminEnabled: !production && !process.env.ADMIN_PASSWORD, storage: "json-file" });
  }
  if (pathname === "/api/properties" && method === "GET") {
    const properties = store.properties.filter((property) => property.status === "public").map(publicProperty);
    return sendJson(response, 200, { properties });
  }
  const uploadedImageMatch = pathname.match(/^\/api\/uploads\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/);
  if (uploadedImageMatch && method === "GET") {
    const fileName = uploadedImageMatch[1];
    const filePath = path.join(uploadsDirectory, fileName);
    try { await access(filePath); }
    catch { return sendJson(response, 404, { error: "画像が見つかりません。" }); }
    const type = fileName.endsWith(".jpg") ? "image/jpeg" : fileName.endsWith(".png") ? "image/png" : "image/webp";
    response.writeHead(200, { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" });
    createReadStream(filePath).pipe(response);
    return;
  }
  if (pathname === "/api/uploads" && method === "POST") {
    const ip = request.socket.remoteAddress || "unknown";
    if (!allowRequest(`image-upload:${ip}`, 12, 15 * 60 * 1000)) return sendJson(response, 429, { error: "画像の送信回数が多すぎます。15分後にもう一度お試しください。" });
    const data = await readBuffer(request, maxImageBytes);
    if (data.length === 0) return sendJson(response, 400, { error: "画像ファイルを選んでください。" });
    const fileType = imageFileType(request.headers["content-type"], data);
    const fileName = `${randomUUID()}.${fileType.extension}`;
    await mkdir(uploadsDirectory, { recursive: true });
    await writeFile(path.join(uploadsDirectory, fileName), data, { flag: "wx", mode: 0o600 });
    return sendJson(response, 201, { url: `/api/uploads/${fileName}` });
  }
  if (pathname === "/api/admin/login" && method === "POST") {
    const ip = request.socket.remoteAddress || "unknown";
    if (!allowRequest(`login:${ip}`, 8, 15 * 60 * 1000)) return sendJson(response, 429, { error: "ログイン試行が多すぎます。15分後にもう一度お試しください。" });
    const body = await readJson(request);
    if (!adminPassword) return sendJson(response, 503, { error: "管理者パスワードが未設定です。環境変数 ADMIN_PASSWORD を設定してください。" });
    const supplied = createHash("sha256").update(String(body.password || "")).digest();
    const expected = createHash("sha256").update(adminPassword).digest();
    if (!timingSafeEqual(supplied, expected)) return sendJson(response, 401, { error: "パスワードが違います。" });
    const token = randomBytes(32).toString("base64url");
    const expiresAt = Date.now() + tokenLifetimeMs;
    adminTokens.set(token, { expiresAt });
    return sendJson(response, 200, { token, expiresAt });
  }
  if (pathname === "/api/admin/logout" && method === "POST") {
    const token = tokenFor(request);
    if (token) adminTokens.delete(token);
    return sendJson(response, 200, { ok: true });
  }
  if (pathname.startsWith("/api/admin/") && !requireAdmin(request, response)) return;
  if (pathname === "/api/admin/data" && method === "GET") {
    return sendJson(response, 200, {
      properties: store.properties.map(adminProperty),
      inquiries: store.inquiries,
      wishes: store.wishes,
      reports: store.reports,
      contactRequests: (store.contactRequests || []).map(ownerContactRequestView),
    });
  }
  if (pathname === "/api/admin/reset" && method === "POST") {
    await changeStore((next) => { next.properties = []; next.inquiries = []; next.wishes = []; next.reports = []; next.contactRequests = []; });
    await cleanupOrphanUploads();
    return sendJson(response, 200, { ok: true });
  }
  if (pathname === "/api/properties" && method === "POST") {
    if (!allowRequest(`submission:${request.socket.remoteAddress || "unknown"}`, 30, 10 * 60 * 1000)) return sendJson(response, 429, { error: "送信回数が多すぎます。時間をおいて再度お試しください。" });
    const body = await readJson(request);
    const property = propertyInput(body);
    const editCode = randomBytes(5).toString("hex").toUpperCase();
    const salt = randomBytes(16).toString("hex");
    const record = { ...property, id: randomUUID(), status: "pending", isSample: false, editCode: "", editCodeSalt: salt, editCodeHash: hashCode(editCode, salt).toString("hex"), createdAt: new Date().toISOString(), views: 0 };
    await changeStore((next) => { next.properties.unshift(record); });
    return sendJson(response, 201, { property: adminProperty(record), editCode });
  }
  if (pathname === "/api/inquiries" && method === "POST") {
    if (!allowRequest(`submission:${request.socket.remoteAddress || "unknown"}`, 30, 10 * 60 * 1000)) return sendJson(response, 429, { error: "送信回数が多すぎます。時間をおいて再度お試しください。" });
    const body = await readJson(request);
    const email = cleanText(body.email, 254);
    const phone = cleanText(body.phone, 60);
    const name = cleanText(body.name, 120);
    const message = cleanText(body.message, 4000);
    if (!name || (!email && !phone) || !message || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return sendJson(response, 400, { error: "お名前・連絡先・お問い合わせ内容を確認してください。" });
    const record = { id: randomUUID(), propertyId: cleanText(body.propertyId, 100), propertyTitle: cleanText(body.propertyTitle, 200), name, email, phone, message, status: "new", createdAt: new Date().toISOString(), kind: ["property", "wish-application", "general"].includes(body.kind) ? body.kind : "general" };
    await changeStore((next) => { next.inquiries.unshift(record); });
    return sendJson(response, 201, { inquiry: record });
  }
  if (pathname === "/api/wishes" && method === "POST") {
    if (!allowRequest(`submission:${request.socket.remoteAddress || "unknown"}`, 30, 10 * 60 * 1000)) return sendJson(response, 429, { error: "送信回数が多すぎます。時間をおいて再度お試しください。" });
    const body = await readJson(request);
    const email = cleanText(body.email, 254);
    const phone = cleanText(body.phone, 60);
    const name = cleanText(body.name, 120);
    if (!name || (!email && !phone) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return sendJson(response, 400, { error: "お名前とメールアドレスまたは電話番号を確認してください。" });
    const record = { id: randomUUID(), name, email, phone, prefecture: cleanText(body.prefecture, 20), municipality: cleanText(body.municipality, 80), category: cleanText(body.category, 40), budget: cleanText(body.budget, 120), message: cleanText(body.message, 3000), createdAt: new Date().toISOString(), status: "new" };
    await changeStore((next) => { next.wishes.unshift(record); });
    return sendJson(response, 201, { wish: record });
  }
  if (pathname === "/api/reports" && method === "POST") {
    if (!allowRequest(`submission:${request.socket.remoteAddress || "unknown"}`, 30, 10 * 60 * 1000)) return sendJson(response, 429, { error: "送信回数が多すぎます。時間をおいて再度お試しください。" });
    const body = await readJson(request);
    const propertyId = cleanText(body.propertyId, 100);
    const reason = cleanText(body.reason, 120);
    if (!propertyId || !reason) return sendJson(response, 400, { error: "物件と報告理由を確認してください。" });
    const record = { id: randomUUID(), propertyId, reason, message: cleanText(body.message, 2000), createdAt: new Date().toISOString(), handled: false };
    await changeStore((next) => { next.reports.unshift(record); });
    return sendJson(response, 201, { report: record });
  }
  const contactCreateMatch = pathname.match(/^\/api\/properties\/([^/]+)\/contact-requests$/);
  if (contactCreateMatch && method === "POST") {
    if (!allowRequest(`contact-request:${request.socket.remoteAddress || "unknown"}`, 10, 10 * 60 * 1000)) return sendJson(response, 429, { error: "申請回数が多すぎます。時間をおいて再度お試しください。" });
    const propertyId = decodeURIComponent(contactCreateMatch[1]);
    const property = store.properties.find((entry) => entry.id === propertyId && entry.status === "public");
    if (!property) return sendJson(response, 404, { error: "物件が見つかりません。" });
    if ((property.availability || "open") !== "open") return sendJson(response, 409, { error: "現在、この物件は連絡先開示の申請を受け付けていません。" });
    const body = await readJson(request);
    const name = cleanText(body.name, 120);
    const email = cleanText(body.email, 254);
    const phone = cleanText(body.phone, 60);
    const purpose = cleanText(body.purpose, 40);
    const timing = cleanText(body.timing, 40);
    if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(response, 400, { error: "お名前とメールアドレスを確認してください。" });
    if (!allowedContactPurposes.has(purpose) || !allowedContactTimings.has(timing)) return sendJson(response, 400, { error: "連絡の目的と時期を選択してください。" });
    const requestCode = randomBytes(5).toString("hex").toUpperCase();
    const salt = randomBytes(16).toString("hex");
    const record = { id: randomUUID(), propertyId, name, email, phone, purpose, timing, status: "pending", createdAt: new Date().toISOString(), decidedAt: "", requestCodeSalt: salt, requestCodeHash: hashCode(requestCode, salt).toString("hex") };
    await changeStore((next) => { next.contactRequests = Array.isArray(next.contactRequests) ? next.contactRequests : []; next.contactRequests.unshift(record); });
    return sendJson(response, 201, { requestId: record.id, requestCode, status: record.status });
  }
  const contactStatusMatch = pathname.match(/^\/api\/contact-requests\/([^/]+)\/status$/);
  if (contactStatusMatch && method === "POST") {
    if (!allowRequest(`contact-status:${request.socket.remoteAddress || "unknown"}`, 30, 15 * 60 * 1000)) return sendJson(response, 429, { error: "確認回数が多すぎます。15分後にもう一度お試しください。" });
    const body = await readJson(request);
    const record = (store.contactRequests || []).find((entry) => entry.id === decodeURIComponent(contactStatusMatch[1]));
    if (!record || !verifyRequestCode(record, body.requestCode)) return sendJson(response, 403, { error: "申請コードが一致しません。" });
    const property = store.properties.find((entry) => entry.id === record.propertyId);
    const expired = record.status === "pending" && Date.now() - Date.parse(record.createdAt) > contactRequestLifetimeMs;
    const result = { status: expired ? "declined" : record.status, propertyTitle: property?.title || "" };
    if (record.status === "approved" && property) result.contact = { name: property.contactName || "", email: property.contactEmail || "", phone: property.contactPhone || "" };
    return sendJson(response, 200, result);
  }
  const contactListMatch = pathname.match(/^\/api\/properties\/([^/]+)\/contact-requests\/list$/);
  if (contactListMatch && method === "POST") {
    if (!allowOwnerEditAttempt(request, response)) return;
    const body = await readJson(request);
    const propertyId = decodeURIComponent(contactListMatch[1]);
    const property = store.properties.find((entry) => entry.id === propertyId);
    if (!property) return sendJson(response, 404, { error: "物件が見つかりません。" });
    if (!verifyEditCode(property, body.editCode)) return sendJson(response, 403, { error: "編集コードが一致しません。" });
    const requests = (store.contactRequests || []).filter((entry) => entry.propertyId === propertyId).map(ownerContactRequestView);
    return sendJson(response, 200, { requests });
  }
  const contactDecisionMatch = pathname.match(/^\/api\/properties\/([^/]+)\/contact-requests\/([^/]+)\/decision$/);
  if (contactDecisionMatch && method === "POST") {
    if (!allowOwnerEditAttempt(request, response)) return;
    const body = await readJson(request);
    const propertyId = decodeURIComponent(contactDecisionMatch[1]);
    const requestId = decodeURIComponent(contactDecisionMatch[2]);
    const property = store.properties.find((entry) => entry.id === propertyId);
    if (!property) return sendJson(response, 404, { error: "物件が見つかりません。" });
    if (!verifyEditCode(property, body.editCode)) return sendJson(response, 403, { error: "編集コードが一致しません。" });
    if (!["approved", "declined"].includes(body.decision)) return sendJson(response, 400, { error: "承認または見送りを選択してください。" });
    const updated = await changeStore((next) => {
      next.contactRequests = Array.isArray(next.contactRequests) ? next.contactRequests : [];
      const record = next.contactRequests.find((entry) => entry.id === requestId && entry.propertyId === propertyId);
      if (!record) return null;
      if (record.status === "pending") { record.status = body.decision; record.decidedAt = new Date().toISOString(); }
      return record;
    });
    if (!updated) return sendJson(response, 404, { error: "申請が見つかりません。" });
    return sendJson(response, 200, { request: ownerContactRequestView(updated) });
  }
  const ownerVerifyMatch = pathname.match(/^\/api\/properties\/([^/]+)\/verify$/);
  if (ownerVerifyMatch && method === "POST") {
    if (!allowOwnerEditAttempt(request, response)) return;
    const body = await readJson(request);
    const id = decodeURIComponent(ownerVerifyMatch[1]);
    const property = store.properties.find((entry) => entry.id === id);
    if (!property) return sendJson(response, 404, { error: "物件が見つかりません。" });
    if (!verifyEditCode(property, body.editCode)) return sendJson(response, 403, { error: "編集コードが一致しません。" });
    return sendJson(response, 200, { property: adminProperty(property) });
  }
  const ownerMatch = pathname.match(/^\/api\/properties\/([^/]+)$/);
  if (ownerMatch && method === "PATCH") {
    if (!allowOwnerEditAttempt(request, response)) return;
    const body = await readJson(request);
    const id = decodeURIComponent(ownerMatch[1]);
    const existing = store.properties.find((property) => property.id === id);
    if (!existing) return sendJson(response, 404, { error: "物件が見つかりません。" });
    if (!verifyEditCode(existing, body.editCode)) return sendJson(response, 403, { error: "編集コードが一致しません。" });
    const updates = propertyInput(body.property || {}, existing);
    const updated = await changeStore((next) => {
      const index = next.properties.findIndex((property) => property.id === id);
      const current = next.properties[index];
      const status = body.status === "withdrawn" ? "withdrawn" : "pending";
      next.properties[index] = { ...current, ...updates, status };
      return next.properties[index];
    });
    await cleanupOrphanUploads(existing.images || []);
    return sendJson(response, 200, { property: adminProperty(updated) });
  }
  const propertyAdminMatch = pathname.match(/^\/api\/admin\/properties\/([^/]+)$/);
  if (propertyAdminMatch && method === "PATCH") {
    const body = await readJson(request);
    const id = decodeURIComponent(propertyAdminMatch[1]);
    const updated = await changeStore((next) => {
      const property = next.properties.find((entry) => entry.id === id);
      if (!property) return null;
      if (["pending", "public", "hidden", "withdrawn"].includes(body.status)) property.status = body.status;
      if (allowedAvailability.has(body.availability)) property.availability = body.availability;
      return property;
    });
    return updated ? sendJson(response, 200, { property: adminProperty(updated) }) : sendJson(response, 404, { error: "物件が見つかりません。" });
  }
  if (propertyAdminMatch && method === "DELETE") {
    const id = decodeURIComponent(propertyAdminMatch[1]);
    const removed = await changeStore((next) => {
      const index = next.properties.findIndex((entry) => entry.id === id);
      return index >= 0 ? next.properties.splice(index, 1)[0] : null;
    });
    if (removed) await cleanupOrphanUploads(removed.images || []);
    return removed ? sendJson(response, 200, { ok: true }) : sendJson(response, 404, { error: "物件が見つかりません。" });
  }
  const adminStatusMatch = pathname.match(/^\/api\/admin\/(inquiries|wishes|reports)\/([^/]+)$/);
  if (adminStatusMatch && method === "PATCH") {
    const [, collection, rawId] = adminStatusMatch;
    const id = decodeURIComponent(rawId);
    const body = await readJson(request);
    const updated = await changeStore((next) => {
      const row = next[collection].find((entry) => entry.id === id);
      if (!row) return null;
      if (collection === "reports" && typeof body.handled === "boolean") row.handled = body.handled;
      if (collection !== "reports" && allowedInquiryStatus.has(body.status)) row.status = body.status;
      return row;
    });
    return updated ? sendJson(response, 200, { [collection.slice(0, -1)]: updated }) : sendJson(response, 404, { error: "データが見つかりません。" });
  }
  return sendJson(response, 404, { error: "APIのURLが見つかりません。" });
}

function contentType(filePath) {
  return ({ ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".json": "application/json; charset=utf-8", ".woff2": "font/woff2" })[path.extname(filePath).toLowerCase()] || "application/octet-stream";
}

async function serveProductionFile(request, response, url) {
  let requested = decodeURIComponent(url.pathname);
  if (requested === "/") requested = "/index.html";
  const candidate = path.resolve(distDirectory, `.${requested}`);
  if (!candidate.startsWith(distDirectory + path.sep) && candidate !== path.join(distDirectory, "index.html")) return sendJson(response, 400, { error: "不正なパスです。" });
  let filePath = candidate;
  try { await access(filePath); }
  catch {
    if (path.extname(requested)) return sendJson(response, 404, { error: "ファイルが見つかりません。" });
    filePath = path.join(distDirectory, "index.html");
  }
  response.writeHead(200, { "Content-Type": contentType(filePath), "Cache-Control": filePath.endsWith("index.html") ? "no-cache" : "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" });
  createReadStream(filePath).pipe(response);
}

let vite = null;
const server = createServer(async (request, response) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) await handleApi(request, response, url);
    else if (production) await serveProductionFile(request, response, url);
    else vite.middlewares(request, response, (error) => {
      if (error) { console.error(error); if (!response.headersSent) sendJson(response, 500, { error: "画面の表示に失敗しました。" }); }
      else if (!response.writableEnded) sendJson(response, 404, { error: "ページが見つかりません。" });
    });
  } catch (error) {
    console.error("Request failed:", error?.message || error);
    if (!response.headersSent) sendJson(response, error?.status || 500, { error: error?.status ? error.message : "処理に失敗しました。時間をおいて再度お試しください。" });
    else response.destroy();
  }
});

// Share the app's HTTP server for HMR so the WebSocket goes through the same proxied port as the page.
if (!production) vite = await createViteServer({ server: { middlewareMode: true, hmr: { server } }, appType: "spa" });

server.listen(port, "0.0.0.0", () => {
  console.log(`Marketplace ${production ? "production" : "development"} server listening on port ${port}`);
  if (!production && !process.env.ADMIN_PASSWORD) console.log("Development admin password: demo-admin (set ADMIN_PASSWORD in .env to change it)");
  console.log(`Marketplace data file: ${path.relative(root, dataFile) || path.basename(dataFile)}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    server.close();
    await vite?.close();
    await changeQueue;
    process.exit(0);
  });
}


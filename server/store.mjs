// JSONファイルに保存するデータストア。書き込みは1件ずつ順番に行い、一時ファイル経由で置き換えます。
import { randomBytes } from "node:crypto";
import { mkdir, readFile, readdir, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataFile, uploadedImagePattern, uploadsDirectory } from "./config.mjs";
import { decryptText, encryptText } from "./encryption.mjs";

const COLLECTIONS = ["users", "sessions", "emailTokens", "outbox", "auditLog", "attachments", "profileLinks"];
const emptyStore = () => ({ version: 1, properties: [], inquiries: [], wishes: [], reports: [], talks: [], chatMessages: [], ...Object.fromEntries(COLLECTIONS.map((key) => [key, []])) });

/** 旧方式（連絡先開示の申請）の記録をトークに変換する。見送り済みは終了したトーク、それ以外は進行中のトークになる。連絡先は引き継がない。 */
function talkFromContactRequest(record) {
  const { email, phone, purpose, timing, decidedAt, status, ...rest } = record;
  return { ...rest, status: status === "declined" ? "closed" : "open", closedAt: status === "declined" ? decidedAt || "" : "" };
}

async function loadStore() {
  try {
    const parsed = JSON.parse(decryptText(await readFile(dataFile, "utf8")));
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.properties) || !Array.isArray(parsed.inquiries) || !Array.isArray(parsed.wishes) || !Array.isArray(parsed.reports)) {
      throw new Error("Saved marketplace data has an unexpected shape.");
    }
    return {
      version: 1, properties: parsed.properties, inquiries: parsed.inquiries, wishes: parsed.wishes, reports: parsed.reports,
      talks: Array.isArray(parsed.talks) ? parsed.talks : Array.isArray(parsed.contactRequests) ? parsed.contactRequests.map(talkFromContactRequest) : [],
      chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages.map(({ requestId, ...message }) => ({ talkId: message.talkId ?? requestId, ...message })) : [],
      // 会員・ログイン・メール・操作履歴・添付ファイル（仕様書 v0.2 で追加）
      ...Object.fromEntries(COLLECTIONS.map((key) => [key, Array.isArray(parsed[key]) ? parsed[key] : []])),
    };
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

/** 公開プロフィールのID（会員の内部IDとは別の、推測できない値）。 */
export const newProfileId = () => randomBytes(9).toString("base64url");
// 以前からの会員にも、公開プロフィールのIDを付けて保存しておく（リンクが再起動で変わらないように）
if (store.users.some((user) => !user.profileId)) {
  for (const user of store.users) if (!user.profileId) user.profileId = newProfileId();
  await persistSnapshot(store);
}

/** 現在のデータ（読み取り専用として扱うこと。変更は changeStore で）。 */
export const currentStore = () => store;

/** 実行中の書き込みがすべて終わるまで待つ（終了処理用）。 */
export const whenIdle = () => changeQueue;

async function persistSnapshot(snapshot) {
  await mkdir(path.dirname(dataFile), { recursive: true });
  const temporaryFile = `${dataFile}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(temporaryFile, encryptText(JSON.stringify(snapshot)), { encoding: "utf8", mode: 0o600 });
  await rename(temporaryFile, dataFile);
}

/** データのコピーを mutator で書き換え、保存に成功したら差し替える。mutator の戻り値を返す。 */
export function changeStore(mutator) {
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

/** どの物件からも参照されなくなったアップロード画像を削除する。引数なしなら全件を点検。 */
export async function cleanupOrphanUploads(candidateUrls) {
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

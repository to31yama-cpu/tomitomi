// 保存ファイルの暗号化（AES-256-GCM）。データファイルだけが漏れても、連絡先やメッセージを読めないようにします。
//   鍵は環境変数 DATA_ENCRYPTION_KEY（32バイトを base64 で表したもの）を優先します。
//   未設定なら、データファイルと同じフォルダーに secret.key を作って使います（権限 600）。
//   本番では鍵をデータとは別の場所（ホスティング先の環境変数など）で管理してください。
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { dataFile, production } from "./config.mjs";

const FORMAT = "iematch-encrypted-v1";
const keyFile = path.join(path.dirname(dataFile), "secret.key");

async function loadKey() {
  const fromEnv = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (fromEnv) {
    const key = Buffer.from(fromEnv, "base64");
    if (key.length !== 32) throw new Error("DATA_ENCRYPTION_KEY must be 32 bytes encoded in base64 (e.g. `openssl rand -base64 32`).");
    return key;
  }
  try {
    const key = Buffer.from((await readFile(keyFile, "utf8")).trim(), "base64");
    if (key.length === 32) return key;
    throw new Error(`${path.basename(keyFile)} is not a valid 32-byte key.`);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  const key = randomBytes(32);
  await mkdir(path.dirname(keyFile), { recursive: true });
  await writeFile(keyFile, key.toString("base64") + "\n", { flag: "wx", mode: 0o600 });
  if (production) console.warn(`DATA_ENCRYPTION_KEY is not set; created ${path.basename(keyFile)} next to the data file. Set DATA_ENCRYPTION_KEY to keep the key separate from the data.`);
  return key;
}

const key = await loadKey();

/** 文字列を暗号化して、保存用のJSON文字列にする。 */
export function encryptText(plain) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return JSON.stringify({ format: FORMAT, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") });
}

/** 保存ファイルの中身を読む。暗号化前の古い形式（平文JSON）もそのまま読める。 */
export function decryptText(stored) {
  const parsed = JSON.parse(stored);
  if (!parsed || parsed.format !== FORMAT) return stored;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(parsed.iv, "base64"));
    decipher.setAuthTag(Buffer.from(parsed.tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(parsed.data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("The data file could not be decrypted. Check that DATA_ENCRYPTION_KEY (or secret.key) is the key the data was saved with.");
  }
}

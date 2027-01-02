// HTTPの入出力まわりの小さな関数。
import { maxBodyBytes } from "./config.mjs";

export function sendJson(response, status, value) {
  const body = JSON.stringify(value);
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body), "Cache-Control": "no-store" });
  response.end(body);
}

/** status 付きのエラーを作る。投げるとAPIの共通処理が status と message をそのまま返す。 */
export const httpError = (message, status) => Object.assign(new Error(message), { status });

export const clientIp = (request) => request.socket.remoteAddress || "unknown";

export function sameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === request.headers.host; } catch { return false; }
}

export async function readBuffer(request, limit = maxBodyBytes) {
  let bytes = 0;
  const chunks = [];
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > limit) throw httpError("送信内容が大きすぎます。", 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function readJson(request, limit = maxBodyBytes) {
  const body = await readBuffer(request, limit);
  if (body.length === 0) return {};
  try { return JSON.parse(body.toString("utf8")); }
  catch { throw httpError("JSON形式の送信内容を読み取れませんでした。", 400); }
}

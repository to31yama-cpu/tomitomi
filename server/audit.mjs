// 運営者の操作履歴（仕様書 v0.2 の 15 章）。
import { randomUUID } from "node:crypto";

const AUDIT_LIMIT = 2000;

/** changeStore の中から呼ぶ。 */
export function appendAudit(store, { actor, action, target, detail = "" }) {
  store.auditLog = Array.isArray(store.auditLog) ? store.auditLog : [];
  store.auditLog.unshift({ id: randomUUID(), at: new Date().toISOString(), actor, action, target, detail: String(detail).slice(0, 500) });
  store.auditLog.length = Math.min(store.auditLog.length, AUDIT_LIMIT);
}

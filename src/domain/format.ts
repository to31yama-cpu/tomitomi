// IDや日時、金額表示などの小さな汎用関数。
export const makeId = () => (globalThis.crypto && "randomUUID" in globalThis.crypto ? globalThis.crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
export const now = () => new Date().toISOString();
export const money = (n: number) => n === 0 ? "0円" : new Intl.NumberFormat("ja-JP").format(n) + "円";

// すべての応答に付けるセキュリティ用ヘッダー。vercel.json にも同じ内容を書いています（変えるときは両方）。
import { production } from "./config.mjs";

// 画面が読み込んでよい場所を限定する（外部スクリプトの埋め込みや、別サイトへのデータ送信を防ぐ）。
// 開発モードは Vite の即時反映（インラインスクリプト・WebSocket）を使うため付けません。
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' https: data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  ...(production ? { "Content-Security-Policy": contentSecurityPolicy } : {}),
};

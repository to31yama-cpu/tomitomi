// メール送信。RESEND_API_KEY と MAIL_FROM があれば Resend で送り、なければ送らずに「送信メール」（outbox）に保存する。
// 試作では送信内容を運営画面で確認できます。本番では必ず送信サービスを設定してください。
import { randomUUID } from "node:crypto";
import { mailConfig, production } from "./config.mjs";
import { changeStore } from "./store.mjs";

const OUTBOX_LIMIT = 300;

export async function sendMail({ to, subject, text }) {
  let delivered = false; let error = "";
  if (mailConfig.resendApiKey && mailConfig.from) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${mailConfig.resendApiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: mailConfig.from, to: [to], subject, text }),
      });
      delivered = response.ok;
      if (!response.ok) error = `HTTP ${response.status}`;
    } catch (reason) { error = reason?.message || "send failed"; }
  }
  if (!delivered && !production) console.log(`[mail] to=${to} subject=${subject}\n${text}\n`);
  await changeStore((next) => {
    // 送信できた場合は本文（認証リンクなど）を残さない
    next.outbox.unshift({ id: randomUUID(), to, subject, text: delivered ? "" : text, createdAt: new Date().toISOString(), delivered, error });
    next.outbox.length = Math.min(next.outbox.length, OUTBOX_LIMIT);
  });
  return delivered;
}

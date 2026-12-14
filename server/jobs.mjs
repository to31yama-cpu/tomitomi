// 定期処理：掲載期限（90日）の管理と期限通知（30日前・7日前・当日）。起動時と1時間ごとに実行する。
import { appBaseUrl, listingPeriodMs } from "./config.mjs";
import { sendMail } from "./mailer.mjs";
import { changeStore, currentStore } from "./store.mjs";

const DAY = 24 * 60 * 60 * 1000;
const REMINDERS = [{ key: "30d", days: 30, subject: "掲載期限まで30日です", body: "掲載を続ける場合は、マイページから更新してください（無料）。" }, { key: "7d", days: 7, subject: "掲載期限まで7日です", body: "マイページの「掲載を更新」から、さらに90日間掲載できます（無料）。" }, { key: "0d", days: 0, subject: "掲載期限になりました", body: "掲載は休止になりました。マイページから更新すると再び掲載されます（無料）。" }];

export async function runListingJobs(now = Date.now()) {
  const store = currentStore();
  const mails = [];
  await changeStore((next) => {
    for (const property of next.properties) {
      if (property.status !== "public" || property.isSample) continue;
      // 期限のない古い掲載には、今から90日の期限を付ける
      if (!property.expiresAt) { property.expiresAt = new Date(now + listingPeriodMs).toISOString(); continue; }
      const daysLeft = Math.ceil((Date.parse(property.expiresAt) - now) / DAY);
      property.reminders = property.reminders || {};
      const owner = property.ownerUserId ? next.users.find((user) => user.id === property.ownerUserId && !user.deletedAt) : null;
      // まだ送っていない通知のうち、いちばん期限に近いものだけを送る（まとめて何通も送らない）
      const due = REMINDERS.filter((reminder) => !property.reminders[reminder.key] && (reminder.days > 0 ? daysLeft <= reminder.days : daysLeft <= 0));
      for (const reminder of due) property.reminders[reminder.key] = new Date(now).toISOString();
      const latest = due.at(-1);
      if (latest && owner?.emailVerified) mails.push({ to: owner.email, subject: `【アキマッチ】${latest.subject}：${property.title}`, text: `「${property.title}」の${latest.subject}（期限：${new Date(property.expiresAt).toLocaleDateString("ja-JP")}）。\n${latest.body}\n\n${appBaseUrl}/mypage` });
      if (daysLeft <= 0) property.status = "expired";
    }
  });
  for (const mail of mails) await sendMail(mail);
  return { checked: store.properties.length, mailed: mails.length };
}

export function startJobs() {
  const run = () => runListingJobs().catch((error) => console.error("Listing job failed:", error?.message || error));
  setTimeout(run, 2000).unref();
  setInterval(run, 60 * 60 * 1000).unref();
}

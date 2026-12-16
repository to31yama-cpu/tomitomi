// 定期処理：掲載期限（90日）の管理と期限通知（30日前・7日前・当日）。起動時と1時間ごとに実行する。
import { appBaseUrl, listingPeriodMs } from "./config.mjs";
import { sendMail } from "./mailer.mjs";
import { changeStore, cleanupOrphanUploads, currentStore } from "./store.mjs";
import { effectiveStatus } from "./validation.mjs";
import { appendAudit } from "./audit.mjs";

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
      if (latest && owner?.emailVerified) mails.push({ to: owner.email, subject: `【おうち掲示板】${latest.subject}：${property.title}`, text: `「${property.title}」の${latest.subject}（期限：${new Date(property.expiresAt).toLocaleDateString("ja-JP")}）。\n${latest.body}\n\n${appBaseUrl}/mypage` });
      if (daysLeft <= 0) property.status = "expired";
    }
  });
  for (const mail of mails) await sendMail(mail);
  return { checked: store.properties.length, mailed: mails.length };
}

/*
 * 保存期間（未決定事項の 7・8・13 の推奨案）：
 * - 掲載休止中のまま180日たった物件は「掲載終了」にする
 * - 終了したトークの添付ファイルは1年、トーク自体（メッセージを含む）は2年で削除する
 * - 掲載終了・掲載見送り・成約済みの物件は1年で削除する（その物件のトークが残っている間は残す）
 * - 成約済みは90日だけ一覧に表示する（public.mjs）
 */
export const RETENTION = { expiredToClosedDays: 180, attachmentsDays: 365, talksDays: 730, propertiesDays: 365 };
const ended = (property) => property.closedAt || property.soldAt || [...(property.reviewHistory || [])].reverse()[0]?.at || property.createdAt;

export async function runRetentionJobs(now = Date.now()) {
  const older = (iso, days) => iso && now - Date.parse(iso) > days * DAY;
  const removedImages = [];
  const result = await changeStore((next) => {
    let closed = 0, attachmentsRemoved = 0, talksRemoved = 0, propertiesRemoved = 0;
    for (const property of next.properties) {
      if (property.isSample || effectiveStatus(property, now) !== "expired") continue;
      if (older(property.expiresAt, RETENTION.expiredToClosedDays)) {
        property.status = "closed"; property.closedAt = new Date(now).toISOString();
        property.reviewHistory = [...(property.reviewHistory || []), { at: property.closedAt, action: "auto-closed", by: "admin", note: "掲載休止から180日" }];
        closed += 1;
      }
    }
    const talks = next.talks || [];
    const oldTalks = new Set(talks.filter((talk) => talk.status === "closed" && older(talk.closedAt, RETENTION.talksDays)).map((talk) => talk.id));
    const attachmentTalks = new Set(talks.filter((talk) => talk.status === "closed" && older(talk.closedAt, RETENTION.attachmentsDays)).map((talk) => talk.id));
    const before = (next.attachments || []).length;
    next.attachments = (next.attachments || []).filter((entry) => !attachmentTalks.has(entry.talkId) && !oldTalks.has(entry.talkId));
    attachmentsRemoved = before - next.attachments.length;
    for (const message of next.chatMessages || []) {
      if (attachmentTalks.has(message.talkId) && message.attachments?.length) { message.attachmentsRemoved = message.attachments.length; message.attachments = []; }
    }
    next.talks = talks.filter((talk) => !oldTalks.has(talk.id));
    next.chatMessages = (next.chatMessages || []).filter((message) => !oldTalks.has(message.talkId));
    talksRemoved = oldTalks.size;
    const withTalks = new Set(next.talks.map((talk) => talk.propertyId));
    next.properties = next.properties.filter((property) => {
      const done = ["closed", "rejected", "withdrawn", "sold"].includes(property.status);
      if (property.isSample || !done || withTalks.has(property.id) || !older(ended(property), RETENTION.propertiesDays)) return true;
      removedImages.push(...(property.images || []));
      propertiesRemoved += 1;
      return false;
    });
    if (closed || attachmentsRemoved || talksRemoved || propertiesRemoved) {
      appendAudit(next, { actor: "system", action: "retention", target: "", detail: JSON.stringify({ closed, attachmentsRemoved, talksRemoved, propertiesRemoved }) });
    }
    return { closed, attachmentsRemoved, talksRemoved, propertiesRemoved };
  });
  if (removedImages.length) await cleanupOrphanUploads(removedImages);
  return result;
}

export function startJobs() {
  const run = () => runListingJobs().then(() => runRetentionJobs()).catch((error) => console.error("Listing job failed:", error?.message || error));
  setTimeout(run, 2000).unref();
  setInterval(run, 60 * 60 * 1000).unref();
}

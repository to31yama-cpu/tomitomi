// マイページ＞通知：新しいメッセージ・審査の結果・掲載期限・本人確認のお知らせ。メールでも同じ内容が届く。
import { useEffect, useState } from "react";
import { getNotifications, markNotificationsSeen, type SiteNotification } from "../../lib/api";

const KIND_LABEL: Record<SiteNotification["kind"], string> = { talk: "トーク", review: "掲載", expiry: "掲載期限", account: "アカウント" };
const when = (at: string) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? "" : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

export function MyNotifications({ go }: { go: (to: string) => void }) {
  const [items, setItems] = useState<SiteNotification[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    getNotifications().then((result) => { if (!alive) return; setItems(result.notifications); if (result.unread) void markNotificationsSeen().catch(() => undefined); })
      .catch((reason) => { if (alive) setError(reason instanceof Error ? reason.message : "読み込めませんでした。"); });
    return () => { alive = false; };
  }, []);
  if (error) return <div className="error-box">{error}</div>;
  if (!items) return <p className="muted">読み込んでいます…</p>;
  if (!items.length) return <div className="empty-state compact-empty"><b>新しいお知らせはありません。</b><p>メッセージが届いたときや、掲載の審査・掲載期限のお知らせがここに出ます。メールでもお知らせします。</p></div>;
  return <ul className="notice-list" aria-label="通知">
    {items.map((item) => <li key={item.id} className={"notice-item" + (item.unread ? " is-unread" : "") + (item.important ? " is-important" : "")}>
      <a href={item.link} onClick={(e) => { e.preventDefault(); go(item.link); }}>
        <span className="notice-kind">{KIND_LABEL[item.kind]}</span>
        <span className="notice-body"><b>{item.title}</b><small>{item.text}</small></span>
        <time dateTime={item.at}>{when(item.at)}</time>
      </a>
    </li>)}
  </ul>;
}

import { useEffect, useRef } from "react";
import { LuShieldCheck, LuX } from "react-icons/lu";

/**
 * 「安全に取引するために」。トーク画面の盾のボタンから開く。
 * 個人どうしの不動産のやり取りで起きやすいトラブルの例と、困ったときの報告の方法。
 * 法的な判断はしない（「〜の可能性があります」「確かめてください」にとどめる）。
 */
const TIPS: { title: string; text: string }[] = [
  { title: "契約前にお金を払わない", text: "「先に手付金を」「予約金を振り込んで」と急がせる相手には注意してください。お金のやり取りは、物件と書類を確かめてからにしましょう。" },
  { title: "所有者と名義を確かめる", text: "登記事項証明書（法務局で誰でも取得できます）で、名義が掲載者と同じか確かめてください。違う場合は、所有者との関係を聞きましょう。" },
  { title: "現地を見てから決める", text: "写真だけで決めず、内見や現地の確認をしてから判断してください。境界・雨漏り・残置物は、とくにトラブルになりやすい点です。" },
  { title: "個人情報は必要なときだけ", text: "住所・電話番号・口座番号などは、取引が進んで必要になってから伝えてください。" },
  { title: "困ったら専門家に", text: "契約書の内容や登記の手続きは、司法書士・宅地建物取引士などの専門家に相談できます。" },
];

export function SafetyButton({ onOpen, dot = false }: { onOpen: () => void; dot?: boolean }) {
  return <button type="button" className="safety-button" onClick={onOpen} aria-label="安全に取引するために" title="安全に取引するために">
    <LuShieldCheck className="icon" aria-hidden="true"/>{dot && <span className="safety-dot" aria-hidden="true"/>}
  </button>;
}

export function SafetyDialog({ open, onClose, go }: { open: boolean; onClose: () => void; go: (to: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal?.();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog ref={ref} className="safety-dialog" aria-labelledby="safety-title" onClose={onClose} onClick={(event) => { if (event.target === ref.current) onClose(); }}>
    <div className="safety-dialog-head">
      <LuShieldCheck className="icon" aria-hidden="true"/>
      <h2 id="safety-title">安全に取引するために</h2>
      <button type="button" className="icon-button" aria-label="閉じる" title="閉じる" onClick={onClose}><LuX className="icon" aria-hidden="true"/></button>
    </div>
    <ul className="safety-tips">{TIPS.map((tip) => <li key={tip.title}><b>{tip.title}</b><span>{tip.text}</span></li>)}</ul>
    <div className="safety-report">
      <p>不審なメッセージは、メッセージの横の「報告」から運営者に知らせてください。物件の内容がおかしいときは、物件ページの「この掲載を報告する」から報告できます。</p>
      <button type="button" className="button button-outline button-small" onClick={() => { onClose(); go("/buyers"); }}>買う人・譲り受ける人へのガイド</button>
    </div>
  </dialog>;
}

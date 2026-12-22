import { useEffect, useRef } from "react";
import { LuShieldCheck, LuX } from "react-icons/lu";
import { RENT_ONLY_MODE } from "../domain/scope";

/**
 * 「安全に取引するために」。トーク画面の盾のボタンから開く。
 * 個人どうしの不動産のやり取りで起きやすいトラブルの例と、困ったときの報告の方法。
 * 法的な判断はしない（「〜の可能性があります」「確かめてください」にとどめる）。
 */
const RENT_TIPS: { title: string; text: string }[] = [
  { title: "契約前にお金を払わない", text: "「先に敷金を」「予約金を振り込んで」と急がせる相手には注意してください。お金のやり取りは、家と書類を確かめてからにしましょう。" },
  { title: "貸す人と名義を確かめる", text: "登記事項証明書（法務局で誰でも取得できます）で、名義が貸主と同じか確かめてください。違う場合や共有の場合は、貸すことの了承があるかを聞きましょう。" },
  { title: "契約の種類と期間を書面で確かめる", text: "定期借家か普通借家かで、期間が終わったあとの扱いが違います。掲載の表示だけで決めず、契約書と説明の書面で確かめてください。" },
  { title: "修繕とDIYの約束を書き残す", text: "だれが直すか、どこまで変えてよいか、退去時に元に戻すかは、とくに行き違いになりやすい点です。口約束にせず書面に残しましょう。" },
  { title: "現地を見てから決める", text: "写真だけで決めず、内見をしてから判断してください。雨漏り・水回り・残置物も一緒に見ておくと安心です。" },
  { title: "困ったら専門家に", text: "契約書の内容や手続きは、弁護士・司法書士・宅地建物取引士などの専門家や、お住まいの地域の消費生活センターに相談できます。" },
];
const TIPS: { title: string; text: string }[] = RENT_ONLY_MODE ? RENT_TIPS : [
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
      <button type="button" className="button button-outline button-small" onClick={() => { onClose(); go("/buyers"); }}>{RENT_ONLY_MODE ? "家を借りたい人へのガイド" : "買う人・譲り受ける人へのガイド"}</button>
    </div>
  </dialog>;
}

import { LuCheck } from "react-icons/lu";
import { DOC_CHECKLIST } from "../../domain/constants";
import type { AddPropertyResult } from "../../app/useMarketplace";

/** 送信完了。編集コードは一度だけ表示する。 */
export function SubmitDone({ done, provisional, onNew }: { done: AddPropertyResult; provisional: boolean; onNew: () => void }) {
  return <div className="form-card success-page">
    <div className="success-icon"><LuCheck className="icon" aria-hidden="true"/></div><h2>{provisional ? "仮掲載として受け付けました" : "掲載申請を受け付けました"}</h2>
    <p>物件は「審査待ち」として受け付けました。自動チェックと運営者の確認のあと公開され、結果はメールでお知らせします。掲載期間は公開から90日間です（更新は無料）。</p>
    {provisional && <p>写真・面積・建物の状態などを追加すると、本公開の準備が整います。マイページから追加できます。</p>}
    <div className="doc-checklist">
      <b>必要書類チェックリスト（本番運用時に想定）</b>
      <ul>{DOC_CHECKLIST.map((d) => <li key={d}>{d}</li>)}</ul>
      <small>試作では書類の提出は受け付けません。本番運用前に運営体制・確認方法を整えてください。</small>
    </div>
    <div className="button-row">
      <button className="button button-dark" onClick={() => window.location.assign("/mypage?tab=listings")}>マイページで管理する</button>
      <button className="button button-outline" onClick={onNew}>別の物件を掲載する</button>
    </div>
  </div>;
}

import { DOC_CHECKLIST } from "../../domain/constants";
import type { AddPropertyResult } from "../../app/useMarketplace";

/** 送信完了。編集コードは一度だけ表示する。 */
export function SubmitDone({ done, provisional, onNew }: { done: AddPropertyResult; provisional: boolean; onNew: () => void }) {
  return <div className="form-card success-page">
    <div className="success-icon">✓</div><h2>{provisional ? "仮掲載として受け付けました" : "掲載申請を受け付けました"}</h2>
    <p>{done.storedOnServer ? "物件は審査待ちの状態で試作サーバーに保存されました。運営者の確認後に公開されます。メール通知は行われません。" : "サーバーに接続できなかったため、申請内容はこのブラウザー内だけに保存されました。運営者には届いていません。"}</p>
    {provisional && <p>写真・面積・建物の状態などを追加すると、本公開の準備が整います。下の「掲載内容を管理する」から追加できます。</p>}
    {!done.storedOnServer && done.error && <div className="error-box" role="status">{done.error}</div>}
    <div className="edit-code"><small>掲載者用 編集コード（再表示できません）</small><strong>{done.code}</strong><span>このコードで掲載内容の修正・写真の追加ができます。安全な場所に保管してください。</span></div>
    <div className="doc-checklist">
      <b>必要書類チェックリスト（本番運用時に想定）</b>
      <ul>{DOC_CHECKLIST.map((d) => <li key={d}>{d}</li>)}</ul>
      <small>試作では書類の提出は受け付けません。本番運用前に運営体制・確認方法を整えてください。</small>
    </div>
    <div className="button-row">
      <button className="button button-dark" onClick={() => window.location.assign("/manage/" + done.id)}>掲載内容を管理する　→</button>
      <button className="button button-outline" onClick={onNew}>別の物件を掲載する</button>
    </div>
  </div>;
}

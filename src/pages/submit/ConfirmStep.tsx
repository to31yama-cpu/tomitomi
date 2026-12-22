import { useState } from "react";
import { leaseSummary, LEASE_PLAN_NOTE, needsLease } from "../../domain/lease";
import { CAT, CATEGORY_HINTS, SALE_ONLY } from "../../domain/constants";
import { CompletenessEditor } from "../../components/Completeness";
import { CONFIRM_ROWS, categoryOf, isRentDraft, dealSuggestionOf, missingForProvisional, missingForPublic, missingRecommended, validateDraftForSubmit, toSubmission } from "../../domain/listingDraft";
import type { Category } from "../../domain/types";
import { ErrorBox, type DraftProps } from "./shared";
import { BuyerPreview } from "./BuyerPreview";

const CATEGORY_OPTIONS = SALE_ONLY.map((value) => ({ value, label: `${CAT[value]}（${CATEGORY_HINTS[value]}）` }));

/** 3方式共通の内容確認。取引条件の補助判定を掲載者が確定し、不足項目を確認してから送信する。 */
export function ConfirmStep({ draft, update, onBack, onSubmit, submitting }: DraftProps & { onBack: () => void; onSubmit: () => void; submitting: boolean }) {
  const [error, setError] = useState("");
  const suggestion = dealSuggestionOf(draft);
  const category = categoryOf(draft);
  const blockers = missingForProvisional(draft);
  const forPublic = missingForPublic(draft);
  const recommended = missingRecommended(draft).filter((label) => !forPublic.includes(label));
  const rows = CONFIRM_ROWS.map((row) => ({ label: row.label, value: row.value(draft) })).filter((row) => row.value.trim());

  const send = () => {
    const err = validateDraftForSubmit(draft) || (!draft.consent ? "同意にチェックを入れてください。" : "");
    if (err) { setError(err); return; }
    setError(""); onSubmit();
  };

  return <div className="form-card confirm-step">
    <section><div className="form-section-head"><h2>内容確認</h2><p>送信すると「掲載審査」に進み、運営者の確認後に公開されます。</p></div>
      <ErrorBox message={error}/>
      <BuyerPreview draft={draft}/>

      {isRentDraft(draft) ? <div className="deal-suggestion"><small>契約の種類</small><b>{needsLease(category) ? leaseSummary(draft) || "未選択" : CAT[category as Category]}</b>{needsLease(category) && <p>{LEASE_PLAN_NOTE}</p>}<p>初期費用（敷金・礼金・その他）と入居時の支払いの目安を、一覧と物件ページに表示します。</p></div>
      : <div className="deal-suggestion">
        <small>取引条件の判定（補助）</small>
        {suggestion ? <><b>{suggestion.kind}</b><p>{suggestion.reason}</p></> : <p>希望価格を入力すると自動で判定します。</p>}
        <label className="field"><span className="field-label">掲載する区分<b>必須</b></span>
          <select value={category} onChange={(e) => update({ category: e.target.value as Category })}>
            {!category && <option value="">選んでください</option>}
            {CATEGORY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}{suggestion?.category === option.value ? "　← 判定" : ""}</option>)}
          </select>
          <small>判定は目安です。実際の条件に合わせて変更できます。</small>
        </label>
      </div>}

      {blockers.length > 0
        ? <div className="missing-box is-blocking"><b>仮掲載に必要な項目が足りません</b><ul>{blockers.map((label) => <li key={label}>{label}</li>)}</ul></div>
        : <div className="missing-box">
          <b>{forPublic.length ? "仮掲載として送信できます" : "本公開に必要な項目がそろっています"}</b>
          {forPublic.length > 0 && <p>本公開までに入れてほしい項目：{forPublic.join("、")}</p>}
          {(forPublic.length > 0 || recommended.length > 0) && <p className="muted">送信後も「掲載内容の管理」から追加・修正できます。</p>}
        </div>}
      <CompletenessEditor property={toSubmission(draft)}/>

      <div className="confirm-list">{rows.map((row) => <div key={row.label}><small>{row.label}</small><b>{row.value}</b></div>)}</div>
      <label className="consent"><input type="checkbox" checked={draft.consent} onChange={(e) => update({ consent: e.target.checked })}/><span>所有者本人、または掲載の許可を得て掲載していることを確認しました。写真と文章は自分で撮影・作成したもの、または使用の許可を得たもので、他の不動産サイト等から無断で転載していません。掲載内容と権利関係を確認し、入力内容と写真が試作サーバーに保存されること、連絡先は運営者だけが確認し検討者には表示されないこと、検討者とのやり取りはサイト内のトークで行うことに同意します。{isRentDraft(draft) ? "契約の種類・期間などは自分の予定として掲載し、実際の契約は当事者間で内容を確かめて結びます。" : ""}運営者は媒介・代理・交渉・契約締結を行いません。</span></label>
    </section>
    <div className="wizard-nav">
      <button className="button button-outline" onClick={onBack}>入力に戻る</button>
      <button className="button button-dark" disabled={submitting || blockers.length > 0} onClick={send}>{submitting ? "保存しています…" : "掲載審査に送信する"}</button>
    </div>
    <p className="tiny muted">申請内容は試作サーバーへ送信され、管理者が確認します。連絡はメール等で自動送信されません。サーバーに接続できない場合のみ、このブラウザー内に保存されます。</p>
  </div>;
}

// 物件を掲載する（/submit）。
//   掲載者を選択 → 入力方法を選択 → 入力（通常入力／会話形式／簡単掲載）→ 内容確認 → 掲載審査 → 公開
// 3つの入力方法は同じ下書き（ListingDraft）を読み書きし、自動保存されます。
import { useEffect, useState } from "react";
import type { AddPropertyResult } from "../../app/useMarketplace";
import { Breadcrumbs, PageIntro } from "../../components/ui";
import { draftForScope, EMPTY_DRAFT, isRentDraft, missingForPublic, normalizeDraft, toSubmission, type EntryMethod, type ListingDraft, type PosterType } from "../../domain/listingDraft";
import { clearDraft, loadDraft, saveDraft } from "../../lib/storage";
import { MethodChooser, MethodTabs, PosterChooser } from "./Choosers";
import { ConfirmStep } from "./ConfirmStep";
import { ConversationForm } from "./ConversationForm";
import { ImportForm } from "./ImportForm";
import { BulkImport } from "./BulkImport";
import { QuickForm } from "./QuickForm";
import { StandardForm } from "./StandardForm";
import { SubmitDone } from "./SubmitDone";
import { BuyerPreview } from "./BuyerPreview";

type Stage = "poster" | "method" | "input" | "confirm";
const STAGES: Stage[] = ["poster", "method", "input", "confirm"];
const FLOW = ["掲載者", "入力方法", "入力", "内容確認", "審査・公開"];
const FLOW_INDEX: Record<Stage, number> = { poster: 0, method: 1, input: 2, confirm: 3 };

/**
 * 今いる段階は URL（/submit?step=method など）で持つ。ブラウザーの「戻る」で前の段階に戻れ、
 * 再読み込みしても同じ段階が開く。まだ選んでいない項目がある段階には進めない。
 */
function resolveStage(search: string, draft: ListingDraft): Stage {
  const requested = new URLSearchParams(search).get("step") as Stage | null;
  const furthest: Stage = !draft.posterType ? "poster" : !draft.entryMethod ? "method" : "input";
  if (!requested || !STAGES.includes(requested)) return furthest;
  return FLOW_INDEX[requested] <= Math.max(FLOW_INDEX[furthest], draft.entryMethod ? FLOW_INDEX.confirm : 0) ? requested : furthest;
}

export function SubmitPage({ go, search, onSubmit, onUploadImage, toast }: { go: (to: string) => void; search: string; onSubmit: (value: Record<string, unknown>) => Promise<AddPropertyResult>; onUploadImage: (file: File) => Promise<string>; toast: (value: string) => void }) {
  const [draft, setDraft] = useState<ListingDraft>(() => draftForScope(normalizeDraft(loadDraft())));
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ result: AddPropertyResult; provisional: boolean } | null>(null);

  useEffect(() => { if (!done) saveDraft(draft); }, [draft, done]);
  const update = (patch: Partial<ListingDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const stage = resolveStage(search, draft);
  const moveTo = (next: Stage) => go(`/submit?step=${next}`);
  // /submit を開いたときは、いまの段階を URL に書き込んでおく（「戻る」でこの段階に戻れるように）
  useEffect(() => {
    if (!new URLSearchParams(search).has("step")) window.history.replaceState(window.history.state, "", `/submit?step=${stage}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickPoster = (posterType: PosterType) => {
    update({ posterType, listingRole: posterType === "company" ? "business" : draft.listingRole === "business" ? "owner" : draft.listingRole, entryMethod: posterType === "company" ? "form" : draft.entryMethod });
    moveTo("method");
  };
  const pickMethod = (entryMethod: EntryMethod) => { update({ entryMethod }); moveTo("input"); };

  const submit = async () => {
    setSubmitting(true);
    try {
      const provisional = missingForPublic(draft).length > 0;
      const result = await onSubmit(toSubmission(draft));
      if (!result.storedOnServer) { toast(result.error || "送信できませんでした。"); window.alert(result.error || "送信できませんでした。時間をおいて再度お試しください。"); return; }
      clearDraft(); setDone({ result, provisional });
      toast("掲載を申請しました。");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally { setSubmitting(false); }
  };
  const startOver = () => { setDraft({ ...EMPTY_DRAFT }); setDone(null); moveTo("poster"); };

  const flowIndex = done ? 4 : FLOW_INDEX[stage];
  const formProps = { draft, update, onUploadImage, onNext: () => moveTo("confirm") };

  return <div className="wrap page-wrap narrow">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "物件を掲載する" }]} />
    <PageIntro kicker="" title="物件を掲載する" text="入力方法を選べます（簡単掲載・会話形式・通常入力・URLや資料からの取り込み）。写真なしでも掲載でき、運営者が内容を確認してから公開します。"/>
    <ol className="submit-flow" aria-label="掲載の流れ">{FLOW.map((label, i) => {
      const target = STAGES[i];
      const canGoBack = !done && target !== undefined && i < flowIndex;
      return <li key={label} className={i === flowIndex ? "is-current" : i < flowIndex ? "is-done" : ""} aria-current={i === flowIndex ? "step" : undefined}>
        {canGoBack ? <button type="button" onClick={() => moveTo(target)} title={`「${label}」に戻る`}>{label}</button> : label}
      </li>;
    })}</ol>
    {done ? <SubmitDone done={done.result} provisional={done.provisional} onNew={startOver}/>
      : stage === "poster" ? <PosterChooser selected={draft.posterType} onPick={pickPoster}/>
      : stage === "method" && draft.posterType ? <MethodChooser posterType={draft.posterType} selected={draft.entryMethod} onPick={pickMethod} onBack={() => moveTo("poster")}/>
      : stage === "confirm" ? <ConfirmStep draft={draft} update={update} submitting={submitting} onBack={() => moveTo("input")} onSubmit={() => void submit()}/>
      : <>
        <div className="submit-toolbar">
          <MethodTabs posterType={draft.posterType || "general"} current={draft.entryMethod || "form"} onPick={(entryMethod) => update({ entryMethod })}/>
          <button type="button" className="button button-outline button-small" onClick={() => moveTo("method")}>入力方法の選択に戻る</button>
        </div>
        {(draft.entryMethod === "quick" || draft.entryMethod === "form" || !draft.entryMethod) && <details className="buyer-preview-toggle"><summary>{isRentDraft(draft) ? "借りる人" : "買い手"}からの見え方を見る</summary><BuyerPreview draft={draft} compact/></details>}
        {draft.entryMethod === "quick" ? <QuickForm {...formProps}/>
          : draft.entryMethod === "chat" ? <ConversationForm {...formProps}/>
          : draft.entryMethod === "url" ? <ImportForm {...formProps}/>
          : draft.entryMethod === "csv" ? <BulkImport go={go}/>
          : <StandardForm {...formProps} onSaveDraft={() => { saveDraft(draft); toast("下書きを保存しました。"); }}/>}
      </>}
  </div>;
}

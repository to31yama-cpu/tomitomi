// 物件を掲載する（/submit）。
//   掲載者を選択 → 入力方法を選択 → 入力（通常入力／会話形式／簡単掲載）→ 内容確認 → 掲載審査 → 公開
// 3つの入力方法は同じ下書き（ListingDraft）を読み書きし、自動保存されます。
import { useEffect, useState } from "react";
import type { AddPropertyResult } from "../../app/useMarketplace";
import { Breadcrumbs, PageIntro } from "../../components/ui";
import { EMPTY_DRAFT, missingForPublic, normalizeDraft, toSubmission, type EntryMethod, type ListingDraft, type PosterType } from "../../domain/listingDraft";
import { clearDraft, loadDraft, saveDraft } from "../../lib/storage";
import { MethodChooser, MethodTabs, PosterChooser } from "./Choosers";
import { ConfirmStep } from "./ConfirmStep";
import { ConversationForm } from "./ConversationForm";
import { QuickForm } from "./QuickForm";
import { StandardForm } from "./StandardForm";
import { SubmitDone } from "./SubmitDone";

type Stage = "poster" | "method" | "input" | "confirm";
const FLOW = ["掲載者", "入力方法", "入力", "内容確認", "審査・公開"];
const FLOW_INDEX: Record<Stage, number> = { poster: 0, method: 1, input: 2, confirm: 3 };

export function SubmitPage({ go, onSubmit, onUploadImage, toast }: { go: (to: string) => void; onSubmit: (value: Record<string, unknown>) => Promise<AddPropertyResult>; onUploadImage: (file: File) => Promise<string>; toast: (value: string) => void }) {
  const [draft, setDraft] = useState<ListingDraft>(() => normalizeDraft(loadDraft()));
  const [stage, setStage] = useState<Stage>(() => draft.posterType ? (draft.entryMethod ? "input" : "method") : "poster");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ result: AddPropertyResult; provisional: boolean } | null>(null);

  useEffect(() => { if (!done) saveDraft(draft); }, [draft, done]);
  const update = (patch: Partial<ListingDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const moveTo = (next: Stage) => { setStage(next); window.scrollTo({ top: 0, behavior: "smooth" }); };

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
      clearDraft(); setDone({ result, provisional });
      toast(result.storedOnServer ? "掲載申請をサーバーに保存しました。" : "このブラウザー内に申請内容を保存しました。");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally { setSubmitting(false); }
  };
  const startOver = () => { setDraft({ ...EMPTY_DRAFT }); setDone(null); setStage("poster"); };

  const flowIndex = done ? 4 : FLOW_INDEX[stage];
  const formProps = { draft, update, onUploadImage, onNext: () => moveTo("confirm") };

  return <div className="wrap page-wrap narrow">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "物件を掲載する" }]} />
    <PageIntro kicker="FOR OWNERS" title="空き家情報を掲載する" text="3つの入力方法から選べます。写真なしでも掲載でき、運営者が内容を確認してから公開します。"/>
    <ol className="submit-flow" aria-label="掲載の流れ">{FLOW.map((label, i) => <li key={label} className={i === flowIndex ? "is-current" : i < flowIndex ? "is-done" : ""}>{label}</li>)}</ol>
    {done ? <SubmitDone done={done.result} provisional={done.provisional} onNew={startOver}/>
      : stage === "poster" ? <PosterChooser selected={draft.posterType} onPick={pickPoster}/>
      : stage === "method" && draft.posterType ? <MethodChooser posterType={draft.posterType} selected={draft.entryMethod} onPick={pickMethod} onBack={() => moveTo("poster")}/>
      : stage === "confirm" ? <ConfirmStep draft={draft} update={update} submitting={submitting} onBack={() => moveTo("input")} onSubmit={() => void submit()}/>
      : <>
        <div className="submit-toolbar">
          <MethodTabs posterType={draft.posterType || "general"} current={draft.entryMethod || "form"} onPick={(entryMethod) => update({ entryMethod })}/>
          <button type="button" className="text-link" onClick={() => moveTo("method")}>入力方法を選び直す</button>
        </div>
        {draft.entryMethod === "quick" ? <QuickForm {...formProps}/>
          : draft.entryMethod === "chat" ? <ConversationForm {...formProps}/>
          : <StandardForm {...formProps} onSaveDraft={() => { saveDraft(draft); toast("下書きを保存しました。"); }}/>}
      </>}
  </div>;
}

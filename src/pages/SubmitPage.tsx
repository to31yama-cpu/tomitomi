import type { AddPropertyResult } from "../app/useMarketplace";
import { Breadcrumbs, PageIntro } from "../components/ui";
import { SubmitWizard } from "./SubmitWizard";

/** 物件を掲載する（/submit）。中身の段階式フォームは SubmitWizard。 */
export function SubmitPage({ go, onSubmit, onUploadImage, toast }: { go: (to: string) => void; onSubmit: (value: Record<string, unknown>) => Promise<AddPropertyResult>; onUploadImage: (file: File) => Promise<string>; toast: (value: string) => void }) {
  return <div className="wrap page-wrap narrow"><Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "物件を掲載する" }]} /><PageIntro kicker="FOR OWNERS" title="空き家情報を掲載する" text="段階式フォームで物件情報をご登録ください。運営者が内容を確認してから公開します。"/><SubmitWizard onSubmit={onSubmit} onUploadImage={onUploadImage} toast={toast}/></div>;
}

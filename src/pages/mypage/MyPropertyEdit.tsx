import { useEffect, useState } from "react";
import type { Auth } from "../../app/useAuth";
import { ListingFieldsEdit } from "../../components/ListingFieldsEdit";
import { LoginRequired } from "../../components/LoginRequired";
import { Breadcrumbs, PageIntro, StatusBadge } from "../../components/ui";
import type { Property } from "../../domain/types";
import { listMyProperties, updateMyProperty } from "../../lib/api";

/** マイページから自分の物件を編集する。掲載中の物件の小さな変更はそのまま公開を続け、大きな変更は再審査になる。 */
export function MyPropertyEdit({ id, go, auth, onUploadImage, toast }: { id: string; go: (to: string) => void; auth: Auth; onUploadImage: (file: File) => Promise<string>; toast: (message: string) => void }) {
  const [property, setProperty] = useState<Property | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (auth.user) listMyProperties().then((all) => setProperty(all.find((item) => item.id === id) ?? null)).catch(() => setProperty(null)); }, [auth.user?.id, id]);
  if (auth.ready && !auth.user) return <div className="wrap page-wrap narrow"><LoginRequired auth={auth} go={go} next={`/mypage/properties/${encodeURIComponent(id)}`} purpose="物件の編集"/></div>;
  if (property === undefined) return <div className="wrap page-wrap narrow"><p className="muted">読み込んでいます…</p></div>;
  if (property === null) return <div className="wrap page-wrap narrow"><div className="error-box">物件が見つかりません。</div></div>;
  const save = async (data: Partial<Property>) => {
    setSaving(true); setError("");
    try { const saved = await updateMyProperty(id, data); setProperty(saved); toast("変更を保存しました。運営者の確認後に公開されます。"); go("/mypage?tab=listings"); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "保存できませんでした。"); }
    finally { setSaving(false); }
  };
  return <div className="wrap page-wrap narrow">
    <Breadcrumbs go={go} items={[{ label: "マイページ", to: "/mypage" }, { label: "物件の編集" }]} />
    <PageIntro kicker="EDIT" title={property.title} text={property.status === "public" ? "説明・写真・面積などの変更は、掲載を続けたまま反映され、あとで運営者が確認します。所在地・物件種別・契約の種類の変更、初期費用の値上げ、家賃の大きな変更（3割を超える）は、もう一度審査を受けてから公開されます。" : "保存すると、運営者の確認（審査）を受けてから公開されます。"}><span className="status-line">現在の状態：<StatusBadge status={property.status}/></span></PageIntro>
    {property.reviewNote && property.status === "revision" && <div className="review-note"><b>運営者からの修正のお願い</b><p>{property.reviewNote}</p></div>}
    {error && <div className="error-box" role="alert">{error}</div>}
    <ListingFieldsEdit initial={property} onSave={(data) => void save(data)} onUploadImage={onUploadImage} saving={saving}/>
  </div>;
}

import { LuClipboardPaste, LuLink } from "react-icons/lu";
import { useState } from "react";
import { ImageUploadField, MAX_PHOTOS } from "../../components/ImageUploadField";
import { ApiRequestError, importImages, importPage, type ImportedPage } from "../../lib/api";
import { categoryOf, missingForProvisional, type ListingDraft } from "../../domain/listingDraft";
import { parseForScope, type Finding } from "../../domain/listingParser";
import { suggestDescription, suggestTitle } from "../../domain/listingWriter";
import { ErrorBox, type DraftProps } from "./shared";
import { RENT_ONLY_MODE } from "../../domain/scope";

/*
 * URL・資料から取り込み（仕様書 v0.2 の 4・5 章）。
 * - 自社サイトなどの物件ページ：URL を入れると、条件の表と写真を読み取る（サーバーが取得。robots.txt を守る）。
 * - SUUMO・アットホームなどのポータル：規約で許諾のない転載が禁止されているため自動取得はしない。
 *   自分（自社）が作成した掲載なら、ページの文章を貼り付けてもらい、写真は手元の元データをアップロードしてもらう。
 * - 販売図面や手元の資料：文章を貼り付ける。
 * どの経路でも、取り込む情報と写真の権利の確認を必須にし、取り込み元は運営者だけが見られる形で残す。
 */
const PRICE_WORD = RENT_ONLY_MODE ? "家賃" : "価格";
type Tab = "url" | "paste";
type Preview = { source: string; title: string; description: string; findings: Finding[]; patch: Partial<ListingDraft>; images: string[] };

const PORTAL_NOTE = "SUUMO・アットホーム・LIFULL HOME'S などのポータルサイトは、規約で許諾のない複製・転載が禁止されているため、ページを自動では読み込みません。ご自身（自社）で作成した掲載であれば、そのページの物件情報の部分をコピーして下の欄に貼り付けてください。写真は、ポータルの画像ではなく、お手元の元データをアップロードしてください。";

export function ImportForm({ draft, update, onUploadImage, onNext }: DraftProps & { onUploadImage: (file: File) => Promise<string>; onNext: () => void }) {
  const [tab, setTab] = useState<Tab>("url");
  const [rights, setRights] = useState(false);
  const [url, setUrl] = useState("");
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [portalHit, setPortalHit] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [applied, setApplied] = useState<{ fields: number; photos: number; failedPhotos: number } | null>(null);

  const read = (text: string, page?: ImportedPage) => {
    const combined = [page?.text || text, page?.description ? `物件紹介：${page.description}` : ""].filter(Boolean).join("\n");
    const { patch, findings } = parseForScope(combined, draft);
    if (!findings.length) { setError(`物件情報を読み取れませんでした。${PRICE_WORD}・所在地・面積などが書かれた部分を貼り付けてください。`); return; }
    const images = page?.images || [];
    setPreview({ source: page?.source || "", title: page?.title || "", description: page?.description || "", findings, patch, images });
    setPicked(new Set(images.slice(0, MAX_PHOTOS)));
    setApplied(null);
  };

  const fetchUrl = async () => {
    setError(""); setPortalHit(false);
    if (!rights) { setError("取り込む情報と写真の権利について確認し、チェックを入れてください。"); return; }
    if (!/^https?:\/\//i.test(url.trim())) { setError("「https://」から始まるURLを入力してください。"); return; }
    setBusy(true);
    try { read("", await importPage(url.trim())); }
    catch (reason) {
      if (reason instanceof ApiRequestError && (reason.code === "portal" || reason.code === "robots")) { setPortalHit(true); setTab("paste"); setError(""); }
      else setError(reason instanceof Error ? reason.message : "読み込めませんでした。");
    } finally { setBusy(false); }
  };

  const readPasted = () => {
    setError("");
    if (!rights) { setError("取り込む情報と写真の権利について確認し、チェックを入れてください。"); return; }
    if (!pasted.trim()) { setError("物件情報の文章を貼り付けてください。"); return; }
    read(pasted);
  };

  /** 読み取った内容を下書きに入れる（選んだ写真はこちらのサーバーに保存する） */
  const apply = async () => {
    if (!preview) return;
    setBusy(true); setError("");
    try {
      let images = draft.images;
      let failedPhotos = 0;
      const remote = preview.images.filter((src) => picked.has(src)).slice(0, Math.max(0, MAX_PHOTOS - images.length));
      if (remote.length) {
        const result = await importImages(remote);
        images = [...images, ...result.saved.map((item) => item.url)];
        failedPhotos = result.failed.length;
      }
      const next = { ...draft, ...preview.patch, images } as ListingDraft;
      const specialNoteTags = preview.patch.specialNoteTags ? [...new Set([...draft.specialNoteTags, ...preview.patch.specialNoteTags])] : draft.specialNoteTags;
      update({
        ...preview.patch, images, specialNoteTags, category: "",
        title: draft.title.trim() || suggestTitle({ ...next, appeal: "" }),
        description: preview.patch.description || draft.description || suggestDescription({ ...next, appeal: "" }),
        importSource: preview.source || (tab === "paste" ? "文章の貼り付け" : ""),
      });
      setApplied({ fields: preview.findings.length, photos: remote.length - failedPhotos, failedPhotos });
      setPreview(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "取り込めませんでした。"); }
    finally { setBusy(false); }
  };

  const missing = missingForProvisional(draft);
  const toggle = (src: string) => setPicked((all) => { const next = new Set(all); if (next.has(src)) next.delete(src); else if (next.size < MAX_PHOTOS) next.add(src); return next; });

  return <div className="form-card import-form">
    <div className="form-section-head"><h2>URL・資料から取り込む</h2><p>物件ページのURLや、ポータル・図面の文章から条件を読み取り、下書きを作ります。読み取った内容は送信前に必ず確認してください。</p></div>

    <label className="consent import-rights"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)}/>
      <span>取り込む物件情報と写真は、自分（自社）が作成・撮影したもの、または権利者から転載の許諾を得たものです。他人の掲載や写真は取り込みません。</span></label>

    <div className="method-tabs import-tabs" role="tablist" aria-label="取り込み方法">
      <button type="button" role="tab" aria-selected={tab === "url"} className={tab === "url" ? "is-current" : ""} onClick={() => setTab("url")}><LuLink className="icon" aria-hidden="true"/>URLから</button>
      <button type="button" role="tab" aria-selected={tab === "paste"} className={tab === "paste" ? "is-current" : ""} onClick={() => setTab("paste")}><LuClipboardPaste className="icon" aria-hidden="true"/>文章を貼り付け</button>
    </div>

    {tab === "url" ? <div className="import-step">
      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); void fetchUrl(); }}>
        <input type="url" inputMode="url" value={url} placeholder="https://（自社サイトの物件ページ）" onChange={(e) => setUrl(e.target.value)} aria-label="物件ページのURL"/>
        <button className="button button-dark" disabled={busy}>{busy ? "読み込み中…" : "読み取る"}</button>
      </form>
      <small className="muted">自社サイトなどの物件ページから、{PRICE_WORD}・所在地・面積などの表と写真を読み取ります。ポータルサイトのURLの場合は、文章の貼り付けをご案内します。</small>
    </div> : <div className="import-step">
      {portalHit && <div className="notice-box" role="status"><b>このページは自動では読み込めません</b><p>{PORTAL_NOTE}</p></div>}
      {!portalHit && <small className="muted">ポータルの掲載ページや図面の、物件情報（{PRICE_WORD}・所在地・間取り・面積・築年月など）の部分をまとめてコピーして貼り付けてください。</small>}
      <textarea rows={8} value={pasted} onChange={(e) => setPasted(e.target.value)} aria-label="物件情報の文章" placeholder={(RENT_ONLY_MODE ? "例）\n賃料　3.5万円\n敷金　1か月\n契約の種類　定期借家\n契約期間　3年\n" : "例）\n価格　980万円\n") + "所在地　茨城県笠間市平町1234-5\n間取り　4DK\n建物面積　86.5m²\n土地面積　320.12m²\n築年月　1985年3月"}/>
      <div className="convo-actions"><button type="button" className="button button-dark" onClick={readPasted}>読み取る</button></div>
    </div>}
    <ErrorBox message={error}/>

    {preview && <div className="import-preview">
      <h3>読み取った内容</h3>
      {preview.source && <p className="tiny muted">取り込み元：{preview.source}</p>}
      <ul className="convo-findings">{preview.findings.map((f) => <li key={f.key}><span>{f.label}</span><b>{f.value || "—"}</b></li>)}</ul>
      {preview.images.length > 0 && <>
        <h3>写真（{picked.size}/{Math.min(preview.images.length, MAX_PHOTOS)}枚を選択）</h3>
        <p className="tiny muted">取り込む写真を選んでください。人の顔・車のナンバー・表札が写った写真や、他社が撮影した写真は外してください。</p>
        <div className="import-images">{preview.images.map((src) => <label key={src} className={picked.has(src) ? "is-picked" : ""}>
          <input type="checkbox" checked={picked.has(src)} onChange={() => toggle(src)}/>
          <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.parentElement?.classList.add("is-broken"); }}/>
          <span className="import-image-name">{decodeURIComponent(src.split("/").pop() || "").slice(0, 24)}</span>
        </label>)}</div>
      </>}
      <div className="convo-actions"><button type="button" className="button button-outline" onClick={() => setPreview(null)}>やり直す</button><button type="button" className="button button-dark" disabled={busy} onClick={() => void apply()}>{busy ? "取り込み中…" : "この内容で下書きに入れる"}</button></div>
    </div>}

    {applied && <div className="success-box import-done" role="status">
      <b>下書きに入れました（{applied.fields}項目{applied.photos ? `・写真${applied.photos}枚` : ""}）</b>
      {applied.failedPhotos > 0 && <p>写真{applied.failedPhotos}枚は取り込めませんでした。必要ならお手元の写真をアップロードしてください。</p>}
      {missing.length > 0 ? <p>まだ足りない項目：{missing.join("・")}。「通常入力」で入れてから確認へ進んでください。</p> : !categoryOf(draft) ? <p>譲渡のかたち（区分）を確認画面で選んでください。</p> : <p>タイトルと紹介文の下書きも作りました。内容を確認して送信しましょう。</p>}
    </div>}

    <div className="import-photos">
      <h3>お手元の写真を追加</h3>
      <ImageUploadField images={draft.images} onChange={(images) => update({ images })} onUpload={onUploadImage} labels={draft.imageLabels} onLabelsChange={(imageLabels) => update({ imageLabels })} hasBuilding={!["土地", "空き地", "駐車場", "倉庫", "資材置き場", "畑・農地"].includes(draft.propertyType)}/>
    </div>

    <div className="wizard-nav">
      <button type="button" className="button button-outline" onClick={() => update({ entryMethod: "form" })}>通常入力で細かく直す</button>
      <button type="button" className="button button-dark" disabled={!applied && !draft.municipality} onClick={onNext}>内容確認へ</button>
    </div>
  </div>;
}

import { LuCircle, LuCircleCheck } from "react-icons/lu";
import { useRef, useState } from "react";
import { isAllowedImageReference } from "../domain/images";
import { PHOTO_GUIDE, PHOTO_LABELS, photoLabelOf } from "../domain/photoGuide";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
/** 選べる元の写真の大きさ（スマホの写真をそのまま選べるように。送る前に縮小する） */
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
const MAX_LONG_SIDE = 2000;
/** 1物件の写真の上限（未決定事項4の推奨案）。server/validation.mjs の cleanImages と合わせる */
export const MAX_PHOTOS = 20;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * 長い辺が2000pxを超える写真や3MBを超える写真を、ブラウザーの中で縮小してJPEGにする（未決定事項4の推奨案）。
 * 縮小できない環境ではそのまま返す（サーバー側でも大きさを検査し、撮影場所などの付加情報を削除する）。
 */
async function shrinkImage(file: File): Promise<File> {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_LONG_SIDE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= MAX_IMAGE_BYTES) { bitmap.close?.(); return file; }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch { return file; }
}

/** 写真の中身のハッシュ（同じ写真の見分け用）。使えない環境では空文字。 */
async function fileHash(file: File): Promise<string> {
  try {
    if (!globalThis.crypto?.subtle) return "";
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  } catch { return ""; }
}

export function ImageUploadField({ images, onChange, onUpload, disabled = false, labels, onLabelsChange, hasBuilding = true }: {
  images: string[];
  onChange: (images: string[]) => void;
  onUpload: (file: File) => Promise<string>;
  disabled?: boolean;
  /** 撮影ガイド：写真ごとの撮影場所（渡したときだけ表示） */
  labels?: Record<string, string>;
  onLabelsChange?: (labels: Record<string, string>) => void;
  hasBuilding?: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  /** この画面で登録した写真の中身（ハッシュ）→URL。同じ写真の重複登録を防ぐ */
  const hashes = useRef(new Map<string, string>());
  const [error, setError] = useState("");

  const chooseFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    setError("");
    if (!files.length) return;
    if (images.length + files.length > MAX_PHOTOS) { setError(`写真は合計${MAX_PHOTOS}枚までです。先に不要な写真を削除してください。`); return; }
    setUploading(true);
    try {
      let next = [...images];
      let skipped = 0;
      for (const file of files) {
        const hash = await fileHash(file);
        const known = hash ? hashes.current.get(hash) : undefined;
        if (known && next.includes(known)) { skipped += 1; continue; }
        if (!ACCEPTED_TYPES.has(file.type)) throw new Error("JPEG・PNG・WebP形式の画像を選んでください。");
        if (file.size > MAX_SOURCE_BYTES) throw new Error("画像は1枚20MB以下にしてください。");
        const prepared = await shrinkImage(file);
        if (prepared.size > MAX_IMAGE_BYTES) throw new Error("画像を小さくできませんでした。1枚3MB以下の画像を選んでください。");
        const url = await onUpload(prepared);
        if (!isAllowedImageReference(url)) throw new Error("アップロード先から正しい画像URLを受け取れませんでした。");
        if (next.includes(url)) { skipped += 1; continue; }
        if (hash) hashes.current.set(hash, url);
        next = [...next, url];
        onChange(next);
      }
      if (skipped) setError(`同じ写真がすでに登録されているため、${skipped}枚は追加しませんでした。`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "画像をアップロードできませんでした。");
    } finally {
      setUploading(false);
    }
  };

  return <div className="image-upload-panel">
    <div className="image-upload-controls">
      <label className="button button-outline image-upload-button">
        {uploading ? "アップロードしています…" : "画像を選んでアップロード"}
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={disabled || uploading || images.length >= MAX_PHOTOS} onChange={(event) => void chooseFiles(event)}/>
      </label>
      <span className="tiny muted">JPEG・PNG・WebP、合計{MAX_PHOTOS}枚まで（大きな写真は自動で縮小）</span>
    </div>
    <p className="tiny muted">1枚目は建物の外観がおすすめです（一覧で最初に表示されます）。大きな写真は自動で縮小し、撮影場所などの情報は削除します。人の顔・車のナンバー・表札や住所表示・書類が写った写真は使わないでください。画像は掲載が公開されると閲覧者にも表示されます。</p>
    {labels && onLabelsChange && <PhotoGuide labels={labels} images={images} hasBuilding={hasBuilding}/>}
    {error && <div className="error-box" role="alert">{error}</div>}
    {images.length > 0 && <div className="image-upload-previews">{images.map((image, index) => <div className="image-upload-preview" key={`${image}-${index}`}>
      <img src={image} alt={`掲載写真 ${index + 1}`} loading="lazy"/>
      {labels && onLabelsChange && <select className="photo-label-select" aria-label={`写真${index + 1}の撮影場所`} value={labels[image] ? photoLabelOf(labels[image]) : ""} onChange={(e) => onLabelsChange({ ...labels, [image]: e.target.value })}><option value="">どこの写真？</option>{PHOTO_LABELS.map((label) => <option key={label}>{label}</option>)}</select>}
      <button type="button" className="button button-outline" disabled={disabled || uploading} onClick={() => { onChange(images.filter((_, itemIndex) => itemIndex !== index)); if (labels && onLabelsChange) { const rest = { ...labels }; delete rest[image]; onLabelsChange(rest); } }}>写真{index + 1}を削除</button>
    </div>)}</div>}
  </div>;
}


/** 撮影ガイド：撮っておくと伝わりやすい場所と、撮影済み（写真に場所を付けたもの）のチェック。 */
function PhotoGuide({ labels, images, hasBuilding }: { labels: Record<string, string>; images: string[]; hasBuilding: boolean }) {
  const counts = new Map<string, number>();
  for (const image of images) { const label = labels[image] ? photoLabelOf(labels[image]) : ""; if (label) counts.set(label, (counts.get(label) || 0) + 1); }
  const taken = new Set(counts.keys());
  const items = PHOTO_GUIDE.filter((item) => hasBuilding || !item.building);
  const done = items.filter((item) => taken.has(item.label)).length;
  return <div className="photo-guide" id="photo-guide" aria-label="撮影ガイド">
    <div className="photo-guide-head"><b>撮影ガイド</b><span>{done} / {items.length} 撮影済み</span></div>
    <ul>{items.map((item) => <li key={item.label} className={taken.has(item.label) ? "is-done" : ""}><span aria-hidden="true">{taken.has(item.label) ? <LuCircleCheck className="icon" aria-hidden="true"/> : <LuCircle className="icon" aria-hidden="true"/>}</span>{item.label}{counts.get(item.label) ? <b className="photo-count">{counts.get(item.label)}</b> : null}{item.hint && <small>{item.hint}</small>}</li>)}</ul>
    <small className="muted">写真を選んだら、写真の下で「どこの写真？」を選ぶとチェックが付きます。全部そろっていなくても掲載できます。</small>
  </div>;
}

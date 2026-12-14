import { useState } from "react";
import { isAllowedImageReference } from "../domain/images";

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

export function ImageUploadField({ images, onChange, onUpload, disabled = false }: {
  images: string[];
  onChange: (images: string[]) => void;
  onUpload: (file: File) => Promise<string>;
  disabled?: boolean;
}) {
  const [uploading, setUploading] = useState(false);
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
      for (const file of files) {
        if (!ACCEPTED_TYPES.has(file.type)) throw new Error("JPEG・PNG・WebP形式の画像を選んでください。");
        if (file.size > MAX_SOURCE_BYTES) throw new Error("画像は1枚20MB以下にしてください。");
        const prepared = await shrinkImage(file);
        if (prepared.size > MAX_IMAGE_BYTES) throw new Error("画像を小さくできませんでした。1枚3MB以下の画像を選んでください。");
        const url = await onUpload(prepared);
        if (!isAllowedImageReference(url)) throw new Error("アップロード先から正しい画像URLを受け取れませんでした。");
        next = [...next, url];
        onChange(next);
      }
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
    {error && <div className="error-box" role="alert">{error}</div>}
    {images.length > 0 && <div className="image-upload-previews">{images.map((image, index) => <div className="image-upload-preview" key={`${image}-${index}`}>
      <img src={image} alt={`掲載写真 ${index + 1}`} loading="lazy"/>
      <button type="button" className="button button-outline" disabled={disabled || uploading} onClick={() => onChange(images.filter((_, itemIndex) => itemIndex !== index))}>写真{index + 1}を削除</button>
    </div>)}</div>}
  </div>;
}


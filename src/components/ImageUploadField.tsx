import { useState } from "react";
import { isAllowedImageReference } from "../domain/images";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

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
    if (images.length + files.length > 6) { setError("写真は合計6枚までです。先に不要な写真を削除してください。"); return; }
    setUploading(true);
    try {
      let next = [...images];
      for (const file of files) {
        if (!ACCEPTED_TYPES.has(file.type)) throw new Error("JPEG・PNG・WebP形式の画像を選んでください。");
        if (file.size > MAX_IMAGE_BYTES) throw new Error("画像は1枚3MB以下にしてください。");
        const url = await onUpload(file);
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
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={disabled || uploading || images.length >= 6} onChange={(event) => void chooseFiles(event)}/>
      </label>
      <span className="tiny muted">JPEG・PNG・WebP、1枚3MB以下、合計6枚まで</span>
    </div>
    <p className="tiny muted">画像は試作サーバーに保存され、掲載が公開されると閲覧者にも表示されます。人物、住所表示、書類など個人情報が写った写真はアップロードしないでください。</p>
    {error && <div className="error-box" role="alert">{error}</div>}
    {images.length > 0 && <div className="image-upload-previews">{images.map((image, index) => <div className="image-upload-preview" key={`${image}-${index}`}>
      <img src={image} alt={`掲載写真 ${index + 1}`} loading="lazy"/>
      <button type="button" className="button button-outline" disabled={disabled || uploading} onClick={() => onChange(images.filter((_, itemIndex) => itemIndex !== index))}>写真{index + 1}を削除</button>
    </div>)}</div>}
  </div>;
}


import { LuEye } from "react-icons/lu";
import type { Property } from "../../domain/types";
import { isRentDraft, toSubmission, type ListingDraft } from "../../domain/listingDraft";
import { PropertyRow } from "../../components/PropertyCard";

/** 入力中の下書きを、一覧に載ったときの形（買い手からの見え方）にする。公開前の表示用で、保存はしない。 */
export function previewPropertyOf(draft: ListingDraft): Property {
  const now = new Date().toISOString();
  return {
    ...(toSubmission(draft) as Partial<Property>),
    id: "preview", status: "public", availability: "open", views: 0, likes: 0,
    createdAt: now, publishedAt: now, isSample: false,
  } as Property;
}

/**
 * 「買い手からの見え方」。一覧のカードと同じ部品で、いま入力している内容を表示する。
 * 写真・価格・間取り・建物面積・築年数が、買い手が最初に目にする情報。
 */
export function BuyerPreview({ draft, compact = false }: { draft: ListingDraft; compact?: boolean }) {
  const property = previewPropertyOf(draft);
  const missing = [
    !draft.images.length && "写真",
    !draft.floorPlan.trim() && "間取り",
    !draft.buildingArea.trim() && !draft.landArea.trim() && "広さ",
    !draft.builtYear.trim() && "築年",
    isRentDraft(draft) && !draft.buildingState && "建物の状態",
  ].filter(Boolean) as string[];
  // 場所と金額がそろうまでは、誤解のない形（「0円」などと出さない）で案内だけ出す
  const ready = Boolean(draft.prefecture && draft.municipality.trim() && draft.priceText.trim());
  return <section className={"buyer-preview" + (compact ? " is-compact" : "")} aria-labelledby="buyer-preview-title">
    <h3 id="buyer-preview-title"><LuEye className="icon" aria-hidden="true"/>{isRentDraft(draft) ? "借りる人" : "買い手"}からの見え方</h3>
    {ready ? <>
      <p className="buyer-preview-note">一覧ではこのように表示されます（入力に合わせて変わります）。</p>
      <ul className="board-list buyer-preview-card" inert>
        <PropertyRow property={property} go={() => undefined} favorite={false} toggleFavorite={() => undefined}/>
      </ul>
    </> : <p className="buyer-preview-note">場所（都道府県・市区町村）と金額を入れると、一覧での見え方がここに出ます。</p>}
    {missing.length > 0 && <p className="buyer-preview-hint">{missing.join("・")}を入れると、一覧で伝わる情報が増えます。あとから足すこともできます。</p>}
  </section>;
}

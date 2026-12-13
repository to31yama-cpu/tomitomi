// 掲載フォーム各画面で共通の小さな部品と選択肢。
import { useEffect, useRef, type ReactNode } from "react";
import type { ListingDraft } from "../../domain/listingDraft";

export type DraftProps = { draft: ListingDraft; update: (patch: Partial<ListingDraft>) => void };

export const PROPERTY_TYPES = ["戸建て", "古民家", "土地", "空き地", "マンション", "店舗", "倉庫", "その他"];
export const OCCUPANCY_OPTIONS = ["空き家", "居住中", "賃貸中", "その他"];
export const PRICE_EXAMPLES = ["0円", "50万円", "100万円", "500万円", "1,500万円"];

export function Section({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <section><div className="form-section-head"><h2>{title}</h2><p>{subtitle}</p></div>{children}</section>;
}

/** 「0円」「100万円」などをタップで入れられる候補ボタン。 */
export function PriceChips({ onPick }: { onPick: (value: string) => void }) {
  return <div className="price-chips" aria-label="入力例">{PRICE_EXAMPLES.map((value) => <button type="button" key={value} onClick={() => onPick(value)}>{value}</button>)}</div>;
}

/** エラー表示。出たときに画面内へスクロールする（スマホで下のボタンを押したときに見落とさないように）。 */
export function ErrorBox({ message }: { message: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => { if (message) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [message]);
  return message ? <div className="error-box" role="alert" ref={ref}>{message}</div> : null;
}

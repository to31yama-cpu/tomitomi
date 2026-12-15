import { initialCost, isRent, kindOf, shortYen } from "../domain/rent";
import type { Property } from "../domain/types";

/** 金額の表示：細身の数字に山吹の下線（サイトでいちばん目立たせる要素）。賃貸は「／月」を添える。 */
export function Price({ property, size = "md", withInitial = false }: { property: Pick<Property, "category" | "price" | "rentUnit"> & Partial<Pick<Property, "deposit" | "keyMoney" | "otherInitialCost">>; size?: "sm" | "md" | "lg"; withInitial?: boolean }) {
  const text = shortYen(Math.max(0, Number(property.price) || 0));
  const match = text.match(/^([\d.,]+)(.*)$/);
  const rent = isRent(property.category);
  const per = rent ? `／${property.rentUnit || kindOf(property.category)?.unit || "月"}` : "";
  return <span className={`price-display is-${size}`} aria-label={`${text}${per.replace("／", "毎")}`}>
    <b className="price-num">{match?.[1] ?? text}</b><span className="price-unit">{match?.[2] ?? ""}</span>{per && <span className="price-per">{per}</span>}
    {withInitial && rent && <span className="price-initial">初期費用 {shortYen(initialCost(property as Property))}</span>}
  </span>;
}

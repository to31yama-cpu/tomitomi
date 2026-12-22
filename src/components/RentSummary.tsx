import { featureLabel, initialCost, isRent, noDepositKey, shortYen, walkMinutesOf } from "../domain/rent";
import { needsLease } from "../domain/lease";
import type { Property } from "../domain/types";

/** 一覧カード・掲示板の行で使う、賃貸の要点（初期費用・敷礼0・徒歩・こだわり条件）。 */
export function RentSummary({ property, limit = 3 }: { property: Property; limit?: number }) {
  const walk = walkMinutesOf(property);
  const features = (property.features || []).map(featureLabel).filter(Boolean);
  const rent = isRent(property.category);
  if (!rent && !walk && !features.length) return null;
  return <div className="rent-summary">
    {rent && (noDepositKey(property) ? <span className="rent-badge is-zero">敷金・礼金0</span> : <span className="rent-badge">初期費用 {shortYen(initialCost(property))}</span>)}
    {needsLease(property.category) && property.contractTerm && <span className="rent-badge is-sub">期間 {property.contractTerm}</span>}
    {rent && Number(property.managementFee) > 0 && <span className="rent-badge is-sub">共益費 {shortYen(Number(property.managementFee))}</span>}
    {walk !== null && <span className="rent-badge is-sub">徒歩{walk}分</span>}
    {features.slice(0, limit).map((label) => <span key={label} className="feature-chip">{label}</span>)}
    {features.length > limit && <span className="feature-chip is-more">+{features.length - limit}</span>}
  </div>;
}

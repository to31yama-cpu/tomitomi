import { LuEye, LuHeart, LuInfo } from "react-icons/lu";
import { isUnknownValue } from "../domain/unknown";
import type { MouseEvent, ReactNode } from "react";
import { CAT, LEGAL, SAMPLE_TEXT, STATUS_LABELS } from "../domain/constants";
import type { Availability, Category, Status } from "../domain/types";

export function Link({ to, go, children, className = "" }: { to: string; go: (to: string) => void; children: ReactNode; className?: string }) {
  return <a href={to} className={className} onClick={(e) => { if (!e.metaKey && !e.ctrlKey && e.button === 0) { e.preventDefault(); go(to); } }}>{children}</a>;
}



type BreadcrumbItem = { label: string; to?: string };

export function Breadcrumbs({ items, go }: { items: BreadcrumbItem[]; go?: (to: string) => void }) {
  return <nav className="breadcrumb" aria-label="パンくずリスト"><ol>
    {items.map((item, index) => {
      const current = index === items.length - 1;
      const follow = (event: MouseEvent<HTMLAnchorElement>) => {
        if (!go || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        go(item.to!);
      };
      return <li key={index}>{item.to && !current
        ? <a href={item.to} onClick={follow}>{item.label}</a>
        : <span aria-current={current ? "page" : undefined}>{item.label}</span>}</li>;
    })}
  </ol></nav>;
}

export function LegalNotice({ small = false }: { small?: boolean }) { return <div className={"legal-note" + (small ? " legal-note-small" : "")}><strong>取引に関するご注意</strong><span>{LEGAL}</span></div>; }
export function SampleNote() { return <div className="sample-note"><span><LuInfo className="icon" aria-hidden="true"/></span>{SAMPLE_TEXT}</div>; }
export function CategoryTag({ category }: { category: Category }) { return <span className={"tag tag-" + category}>{CAT[category]}</span>; }
/** 英字の大文字だけの見出しラベル（「MY PAGE」など）は飾りなので出さない。日本語の補足ラベルだけ表示する。 */
const showKicker = (kicker: string) => Boolean(kicker) && !/^[A-Z0-9 &]+$/.test(kicker);
export function SectionTitle({ kicker, title, text }: { kicker: string; title: string; text?: string }) { return <div className="section-title">{showKicker(kicker) && <div className="kicker">{kicker}</div>}<h2>{title}</h2>{text && <p>{text}</p>}</div>; }
export function Field({ label, required, children, hint }: { label: string; required?: boolean; children: ReactNode; hint?: string }) { return <label className="field"><span className="field-label">{label}{required && <b>必須</b>}</span>{children}{hint && <small>{hint}</small>}</label>; }
export function PageIntro({ kicker, title, text, children }: { kicker: string; title: string; text: string; children?: ReactNode }) { return <div className="page-intro">{showKicker(kicker) && <div className="kicker">{kicker}</div>}<h1>{title}</h1><p>{text}</p>{children}</div>; }
export function StatusBadge({ status }: { status: Status }) { return <span className={"status status-" + status}>{STATUS_LABELS[status] ?? status}</span>; }
export function AvailabilityBadge({ availability }: { availability?: Availability }) { const value = availability || "open"; const labels: Record<Availability, string> = { open: "問い合わせ受付中", paused: "受付一時停止", closed: "受付終了" }; return <span className={"availability-badge availability-" + value}>{labels[value]}</span>; }
export function FormSection({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) { return <section className="form-section"><div className="form-section-head"><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{children}</section>; }
/** 閲覧数と「気になる」の数。サンプルは架空の数なので「サンプル値」と添える。 */
export function PropertyStats({ views, likes, className = "", sample = false }: { views?: number; likes?: number; className?: string; sample?: boolean }) {
  return <span className={"property-stats " + className} title={sample ? "掲載例のため架空の数です" : undefined}><span aria-label={`閲覧数 ${views ?? 0}`} title={`閲覧数 ${views ?? 0}`}><LuEye className="icon" aria-hidden="true"/>{views ?? 0}</span><span aria-label={`「気になる」の数 ${likes ?? 0}`} title={`「気になる」の数 ${likes ?? 0}`}><LuHeart className="icon" aria-hidden="true"/>{likes ?? 0}</span>{sample && <small className="stats-sample">サンプル値</small>}</span>;
}
export function Info({ label, value }: { label: string; value: string }) {
  if (isUnknownValue(value)) return <div className="info-item is-unknown"><small>{label}</small><b><span className="unknown-value" title="掲載者も把握していない項目です。トークで相談・確認できます。">わからない</span></b><em>掲載者も未確認。トークで相談できます</em></div>;
  // 記載のない項目は出さない（載っている情報だけを見せる）
  if (!value || !value.trim()) return null;
  return <div className="info-item"><small>{label}</small><b>{value}</b></div>;
}

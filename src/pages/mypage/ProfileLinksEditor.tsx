// マイページ＞アカウント：公式サイト・SNSリンクの設定（事業者アカウントだけ）。登録順がプロフィールでの並び順になる。
import { LuChevronDown, LuChevronUp } from "react-icons/lu";
import { useEffect, useState } from "react";
import definitions from "../../domain/profileLinks.json";
import type { ProfileLink } from "../../domain/types";
import { getMyLinks, saveMyLinks } from "../../lib/api";
import { LinkIcon } from "../../components/LinkIcon";

const PLATFORMS = definitions.platforms;
type Row = ProfileLink & { key: string };
let seq = 0;
const newRow = (): Row => ({ key: `new-${++seq}`, id: "", platform: "website", url: "", displayName: "", isPublic: true });

/** 選んだサービスとURLのドメインが合っているか（合わなければ注意を出すだけで、保存はできる）。 */
function domainNote(row: Row): string {
  const platform = PLATFORMS.find((p) => p.id === row.platform);
  if (!platform?.domains.length || !row.url.trim()) return "";
  try {
    const host = new URL(row.url.trim()).hostname.toLowerCase().replace(/^www\.|^m\./, "");
    return platform.domains.some((d) => host === d || host.endsWith("." + d)) ? "" : `${platform.label}のURL（${platform.domains[0]}）ではないようです。`;
  } catch { return ""; }
}
const urlProblem = (value: string) => {
  const text = value.trim();
  if (!text) return "";
  try { const url = new URL(text); return url.protocol === "https:" || url.protocol === "http:" ? "" : "https:// から始まるURLを入力してください。"; } catch { return "https:// から始まるURLを入力してください。"; }
};

export function ProfileLinksEditor({ isBusiness, toast }: { isBusiness: boolean; toast: (message: string) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!isBusiness) return;
    getMyLinks().then((result) => setRows(result.links.map((link) => ({ ...link, key: link.id })))).catch(() => setRows([]));
  }, [isBusiness]);

  if (!isBusiness) return <div className="form-card" id="profile-links">
    <div className="form-section-head"><h2>公式サイト・SNS</h2><p>会社のホームページやInstagramなどをプロフィールに載せられるのは、事業者アカウントだけです。個人の方は、連絡先を出さずにトークでやり取りする決まりのため登録できません。</p></div>
  </div>;
  if (!rows) return <div className="form-card"><p className="muted">読み込んでいます…</p></div>;

  const update = (key: string, patch: Partial<Row>) => setRows(rows.map((row) => row.key === key ? { ...row, ...patch } : row));
  const move = (index: number, delta: number) => { const next = [...rows]; const [row] = next.splice(index, 1); next.splice(index + delta, 0, row); setRows(next); };
  const save = async () => {
    const bad = rows.find((row) => !row.url.trim() || urlProblem(row.url));
    if (bad) { setError(bad.url.trim() ? urlProblem(bad.url) : "URLが空の行があります。不要なら削除してください。"); return; }
    setSaving(true); setError("");
    try {
      const result = await saveMyLinks(rows.map(({ key, ...link }) => { void key; return link; }));
      setRows(result.links.map((link) => ({ ...link, key: link.id }))); setWarnings(result.warnings);
      toast("公式サイト・SNSを保存しました。");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "保存できませんでした。"); }
    finally { setSaving(false); }
  };

  return <div className="form-card" id="profile-links">
    <div className="form-section-head"><h2>公式サイト・SNS</h2><p>公開プロフィールに表示されます（{definitions.max}件まで）。上にあるものから順に並びます。</p></div>
    {rows.length === 0 && <p className="muted small">まだ登録がありません。</p>}
    <ul className="link-editor">{rows.map((row, index) => <li key={row.key} className={row.hiddenByAdmin ? "is-hidden" : ""}>
      <div className="link-editor-top">
        <LinkIcon platform={row.platform}/>
        <select aria-label={`${index + 1}件目のサービス`} value={row.platform} onChange={(e) => update(row.key, { platform: e.target.value })}>{PLATFORMS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
        <span className="link-editor-order">
          <button type="button" aria-label="上へ" disabled={index === 0} onClick={() => move(index, -1)}><LuChevronUp className="icon" aria-hidden="true"/></button>
          <button type="button" aria-label="下へ" disabled={index === rows.length - 1} onClick={() => move(index, 1)}><LuChevronDown className="icon" aria-hidden="true"/></button>
        </span>
      </div>
      <input aria-label={`${index + 1}件目のURL`} inputMode="url" value={row.url} onChange={(e) => update(row.key, { url: e.target.value })} placeholder="https://"/>
      {urlProblem(row.url) && <small className="link-editor-error">{urlProblem(row.url)}</small>}
      {!urlProblem(row.url) && domainNote(row) && <small className="link-editor-warn">{domainNote(row)}</small>}
      <input aria-label={`${index + 1}件目の表示名`} maxLength={40} value={row.displayName} onChange={(e) => update(row.key, { displayName: e.target.value })} placeholder="表示名（任意）例：施工事例のInstagram"/>
      <div className="link-editor-bottom">
        <label className="filter-check"><input type="checkbox" checked={row.isPublic !== false} onChange={(e) => update(row.key, { isPublic: e.target.checked })}/>公開する</label>
        {row.hiddenByAdmin && <small className="link-editor-error">運営者が非表示にしています</small>}
        <button type="button" className="text-link" onClick={() => setRows(rows.filter((r) => r.key !== row.key))}>削除</button>
      </div>
    </li>)}</ul>
    {rows.length < definitions.max && <button type="button" className="button button-outline" onClick={() => setRows([...rows, newRow()])}>＋ リンクを追加</button>}
    {error && <div className="error-box" role="alert">{error}</div>}
    {warnings.length > 0 && <ul className="link-editor-warnings">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
    <div className="wizard-nav"><button className="button button-dark" disabled={saving} onClick={() => void save()}>{saving ? "保存しています…" : "保存"}</button></div>
  </div>;
}

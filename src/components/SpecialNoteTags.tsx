import { SPECIAL_NOTE_DISCLAIMER, SPECIAL_NOTE_GROUPS, SPECIAL_NOTE_TAGS, specialNoteGroupOf, specialNoteLabel, specialNoteLabels } from "../domain/specialNotes";
import { RENT_ONLY_MODE } from "../domain/scope";

/** 貸す掲載では意味が合わないタグ（選択肢に出さない。すでに付いているものは外せるように残す） */
const SALE_TAGS = new Set(["demolition", "no-rebuild", "boundary-unconfirmed", "immediate", "handover-consult", "for-investment", "for-rental"]);

export function SpecialNoteTagPicker({ value, onChange, legend = "問題点・特徴タグ（当てはまるものを選択）", hint = true }: { value: string[]; onChange: (next: string[]) => void; legend?: string; hint?: boolean }) {
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : SPECIAL_NOTE_TAGS.map((t) => t.id).filter((t) => t === id || value.includes(t)));
  return <fieldset className="note-picker">
    <legend>{legend}</legend>
    {SPECIAL_NOTE_GROUPS.map((group) => <div key={group.id} className="note-picker-group">
      <b className="note-picker-group-label">{group.label}</b>
      <div className="note-picker-options">
        {SPECIAL_NOTE_TAGS.filter((tag) => tag.group === group.id && (!RENT_ONLY_MODE || !SALE_TAGS.has(tag.id) || value.includes(tag.id))).map((tag) => <label key={tag.id} className={"note-option" + (value.includes(tag.id) ? " is-checked" : "")}>
          <input type="checkbox" checked={value.includes(tag.id)} onChange={() => toggle(tag.id)}/>
          <span>{tag.label}</span>
        </label>)}
      </div>
    </div>)}
    {hint && <small className="note-hint">{SPECIAL_NOTE_DISCLAIMER}</small>}
  </fieldset>;
}

export function SpecialNoteBadges({ tags, limit, compact = false }: { tags: string[]; limit?: number; compact?: boolean }) {
  // 「DIY向け」などの向いている使い方は問題点ではないので、要確認の札は付けず後ろに並べる
  const labels = [...specialNoteLabels(tags.filter((id) => specialNoteGroupOf(id) !== "use")), ...specialNoteLabels(tags.filter((id) => specialNoteGroupOf(id) === "use"))];
  const useLabels = new Set(specialNoteLabels(tags.filter((id) => specialNoteGroupOf(id) === "use")));
  if (!labels.length) return null;
  const shown = limit ? labels.slice(0, limit) : labels;
  const rest = labels.length - shown.length;
  return <ul className={"note-badges" + (compact ? " is-compact" : "")} aria-label="特記事項（掲載者申告・要確認）">
    {labels.some((label) => !useLabels.has(label)) && <li className="note-badge-lead">要確認</li>}
    {shown.map((label) => <li key={label} className={"note-badge" + (useLabels.has(label) ? " is-use" : "")}>{label}</li>)}
    {rest > 0 && <li className="note-badge note-badge-more">ほか{rest}件</li>}
  </ul>;
}

/** 物件ページの「問題点タグ」：種類ごとにまとめて表示（掲載者の申告と回答から。運営者・AIの判断ではない）。 */
export function ProblemTagGroups({ tags }: { tags: string[] }) {
  if (!tags.length) return null;
  return <div className="problem-tag-groups">{SPECIAL_NOTE_GROUPS.map((group) => {
    const ids = tags.filter((id) => specialNoteGroupOf(id) === group.id);
    if (!ids.length) return null;
    return <div key={group.id} className={"problem-tag-group is-" + group.id}><b>{group.label}</b><ul>{ids.map((id) => <li key={id}>{specialNoteLabel(id)}</li>)}</ul></div>;
  })}</div>;
}

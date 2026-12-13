import { SPECIAL_NOTE_DISCLAIMER, SPECIAL_NOTE_TAGS, specialNoteLabels } from "../domain/specialNotes";

export function SpecialNoteTagPicker({ value, onChange, legend = "特記事項（該当するものを選択）", hint = true }: { value: string[]; onChange: (next: string[]) => void; legend?: string; hint?: boolean }) {
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : SPECIAL_NOTE_TAGS.map((t) => t.id).filter((t) => t === id || value.includes(t)));
  return <fieldset className="note-picker">
    <legend>{legend}</legend>
    <div className="note-picker-options">
      {SPECIAL_NOTE_TAGS.map((tag) => <label key={tag.id} className={"note-option" + (value.includes(tag.id) ? " is-checked" : "")}>
        <input type="checkbox" checked={value.includes(tag.id)} onChange={() => toggle(tag.id)}/>
        <span>{tag.label}</span>
      </label>)}
    </div>
    {hint && <small className="note-hint">{SPECIAL_NOTE_DISCLAIMER}</small>}
  </fieldset>;
}

export function SpecialNoteBadges({ tags, limit, compact = false }: { tags: string[]; limit?: number; compact?: boolean }) {
  const labels = specialNoteLabels(tags);
  if (!labels.length) return null;
  const shown = limit ? labels.slice(0, limit) : labels;
  const rest = labels.length - shown.length;
  return <ul className={"note-badges" + (compact ? " is-compact" : "")} aria-label="特記事項（掲載者申告・要確認）">
    <li className="note-badge-lead">要確認</li>
    {shown.map((label) => <li key={label} className="note-badge">{label}</li>)}
    {rest > 0 && <li className="note-badge note-badge-more">ほか{rest}件</li>}
  </ul>;
}

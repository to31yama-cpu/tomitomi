import { useEffect, useRef, useState } from "react";
import { LuBookmark, LuBookmarkCheck, LuPencil, LuSearch, LuTrash2, LuX } from "react-icons/lu";
import type { Property } from "../domain/types";
import { applyFilters, filtersFromSearch } from "../domain/filters";
import { autoName, cleanName, createSavedSearch, describeFilters, findSaved, newSince, SAVED_SEARCH_LIMIT, sortLabel, type SavedSearch } from "../domain/savedSearch";

/** 一覧と同じ数え方（公開中・受付停止中・成約済みを含む一覧の表示対象） */
export type IsListed = (p: Property) => boolean;

/**
 * 「この条件を保存」ボタン。押すと名前を付ける小さな画面が開く。
 * 保存済みの条件なら「保存済み」と出し、名前の確認と削除ができる。
 */
export function SaveSearchButton({ query, searches, setSearches, toast, className = "" }: {
  query: string; searches: SavedSearch[]; setSearches: (values: SavedSearch[]) => void; toast: (value: string) => void; className?: string;
}) {
  const saved = findSaved(searches, query);
  const filters = filtersFromSearch(query);
  const parts = describeFilters(filters);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const panelId = "save-search-panel-" + className.replace(/\W+/g, "-");
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (open) { setName(saved?.name ?? autoName(filters)); window.setTimeout(() => inputRef.current?.select(), 0); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    const onClick = (event: MouseEvent) => { if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false); };
    window.addEventListener("keydown", onKey); window.addEventListener("mousedown", onClick);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onClick); };
  }, [open]);

  const full = !saved && searches.length >= SAVED_SEARCH_LIMIT;
  const save = () => {
    if (saved) {
      setSearches(searches.map((item) => item.id === saved.id ? { ...item, name: cleanName(name) || item.name, query } : item));
      toast("保存した条件の名前を変えました。"); setOpen(false); return;
    }
    if (full) return;
    setSearches([createSavedSearch(query, name), ...searches]);
    toast("検索条件を保存しました。「気になる」のページからいつでも開けます。"); setOpen(false);
  };
  const remove = () => { if (!saved) return; setSearches(searches.filter((item) => item.id !== saved.id)); toast("保存した条件を削除しました。"); setOpen(false); };

  return <div className={"save-search " + className} ref={wrapRef}>
    <button type="button" className={"button button-full " + (saved ? "button-saved" : "button-outline")} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
      {saved ? <LuBookmarkCheck className="icon" aria-hidden="true"/> : <LuBookmark className="icon" aria-hidden="true"/>}
      {saved ? "この条件は保存済み" : "この条件を保存"}
    </button>
    {open && <div className="save-search-panel" id={panelId} role="dialog" aria-label={saved ? "保存した条件" : "検索条件を保存"}>
      <div className="save-search-panel-head"><b>{saved ? "保存した条件" : "検索条件を保存"}</b><button type="button" className="icon-button" aria-label="閉じる" title="閉じる" onClick={() => setOpen(false)}><LuX className="icon" aria-hidden="true"/></button></div>
      <ConditionChips parts={parts} sort={sortLabel(filters)}/>
      {full ? <p className="save-search-note">保存できるのは{SAVED_SEARCH_LIMIT}件までです。「気になる」のページで、使わない条件を削除してください。</p>
        : <form onSubmit={(event) => { event.preventDefault(); save(); }}>
          <label className="save-search-name"><span>名前</span><input ref={inputRef} value={name} maxLength={40} onChange={(event) => setName(event.target.value)} placeholder={autoName(filters)}/></label>
          <div className="save-search-actions">
            <button type="submit" className="button button-dark button-small">{saved ? "名前を変える" : "保存する"}</button>
            {saved && <button type="button" className="button button-outline button-small" onClick={remove}><LuTrash2 className="icon" aria-hidden="true"/>削除</button>}
          </div>
        </form>}
      <p className="save-search-note">このブラウザーに保存されます。次に開いたとき、前回から増えた物件を「新着」として数えます。</p>
    </div>}
  </div>;
}

export function ConditionChips({ parts, sort = "" }: { parts: string[]; sort?: string }) {
  if (!parts.length && !sort) return <p className="condition-chips is-empty">条件の指定なし（すべての物件）</p>;
  return <ul className="condition-chips" aria-label="条件">{parts.map((part) => <li key={part}>{part}</li>)}{sort && <li className="is-sort">{sort}</li>}</ul>;
}

/** 一覧ページの絞り込み欄に置く、保存した条件への近道（上位5件） */
export function SavedSearchShortcuts({ searches, properties, isListed, go, current }: {
  searches: SavedSearch[]; properties: Property[]; isListed: IsListed; go: (to: string) => void; current: string;
}) {
  if (!searches.length) return null;
  const active = findSaved(searches, current)?.id;
  return <nav className="saved-shortcuts" aria-label="保存した条件">
    <div className="saved-shortcuts-head"><b>保存した条件</b><button type="button" className="text-link" onClick={() => go("/favorites#saved-searches")}>すべて（{searches.length}）</button></div>
    <ul>{searches.slice(0, 5).map((item) => {
      const fresh = newSince(applyFilters(properties, filtersFromSearch(item.query), isListed), item).length;
      return <li key={item.id}><button type="button" className={item.id === active ? "is-active" : ""} aria-current={item.id === active ? "true" : undefined} onClick={() => go("/listings" + item.query)}>
        <span>{item.name}</span>{fresh > 0 && <small className="new-badge">新着{fresh}</small>}
      </button></li>;
    })}</ul>
  </nav>;
}

/** 「気になる」ページの、保存した条件の一覧（開く・名前を変える・削除） */
export function SavedSearchList({ searches, setSearches, properties, isListed, go }: {
  searches: SavedSearch[]; setSearches: (values: SavedSearch[]) => void; properties: Property[]; isListed: IsListed; go: (to: string) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  if (!searches.length) return <div className="empty-state compact-empty">「探す」で条件を選んで「この条件を保存」を押すと、ここからいつでも同じ条件で開けます。<button className="button button-outline" onClick={() => go("/listings")}><LuSearch className="icon" aria-hidden="true"/>物件を探す</button></div>;
  const rename = (id: string) => { const value = cleanName(draft); if (value) setSearches(searches.map((item) => item.id === id ? { ...item, name: value } : item)); setEditing(null); };
  return <ul className="saved-list">{searches.map((item) => {
    const filters = filtersFromSearch(item.query);
    const rows = applyFilters(properties, filters, isListed);
    const fresh = newSince(rows, item).length;
    const saved = new Date(item.createdAt);
    return <li key={item.id} className="saved-item">
      <div className="saved-item-main">
        {editing === item.id
          ? <form className="saved-item-rename" onSubmit={(event) => { event.preventDefault(); rename(item.id); }}>
            <input aria-label="条件の名前" value={draft} maxLength={40} autoFocus onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") setEditing(null); }}/>
            <button type="submit" className="button button-dark button-small">決定</button>
            <button type="button" className="button button-outline button-small" onClick={() => setEditing(null)}>やめる</button>
          </form>
          : <h3>{item.name}{fresh > 0 && <span className="new-badge">新着{fresh}件</span>}</h3>}
        <ConditionChips parts={describeFilters(filters)} sort={sortLabel(filters)}/>
        <p className="saved-item-meta">いま {rows.length}件が該当{Number.isNaN(saved.getTime()) ? "" : `・${saved.toLocaleDateString("ja-JP", { month: "long", day: "numeric" })}に保存`}</p>
      </div>
      <div className="saved-item-actions">
        <button type="button" className="button button-dark button-small" onClick={() => go("/listings" + item.query)}>{fresh > 0 ? `新着${fresh}件を見る` : "この条件で探す"}</button>
        <button type="button" className="icon-button" aria-label={`「${item.name}」の名前を変える`} title="名前を変える" onClick={() => { setEditing(item.id); setDraft(item.name); }}><LuPencil className="icon" aria-hidden="true"/></button>
        <button type="button" className="icon-button" aria-label={`「${item.name}」を削除`} title="削除" onClick={() => setSearches(searches.filter((row) => row.id !== item.id))}><LuTrash2 className="icon" aria-hidden="true"/></button>
      </div>
    </li>;
  })}</ul>;
}

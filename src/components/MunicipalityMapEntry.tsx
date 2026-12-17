import { LuExternalLink } from "react-icons/lu";
export function MunicipalityMapEntry({ prefecture, municipality, options, onSelect }: { prefecture: string; municipality: string; options: string[]; onSelect: (municipality: string) => void }) {
  const area = [prefecture, municipality].filter(Boolean).join(" ") || "日本";
  const mapUrl = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(area);
  const selectId = "map-municipality";
  // 結果を先に見せるため、ふだんは閉じておく（市町村を選んでいるときだけ開く）
  return <details className="map-entry municipality-map" open={Boolean(municipality) || undefined}>
    <summary className="municipality-map-head">
      <b id="map-entry-title">市町村から地図で探す</b>
      <small>{prefecture || "全国"}{municipality ? ` / ${municipality}` : ""}</small>
    </summary>
    <div className="municipality-map-row">
      <label htmlFor={selectId} className="sr-only">市町村を選択</label>
      <select id={selectId} value={options.includes(municipality) ? municipality : ""} onChange={(e) => onSelect(e.target.value)} disabled={!options.length}>
        <option value="">{options.length ? "市町村を選択（すべて）" : "都道府県を選ぶと市町村を選べます"}</option>
        {options.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
      <a className="button button-outline button-small" href={mapUrl} target="_blank" rel="noreferrer">{area}の地図を開く<LuExternalLink className="icon" aria-hidden="true"/><span className="sr-only">（外部サイト・新しいタブ）</span></a>
    </div>
    <small className="municipality-map-note">外部地図サービスで市町村の範囲を表示するリンクです。正確な住所・物件の位置（ピン）・測量地図ではありません。物件の所在地は公開していません。</small>
  </details>;
}

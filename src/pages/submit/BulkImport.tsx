import { LuCircleCheck, LuCircleX, LuTriangleAlert } from "react-icons/lu";
import { useState } from "react";
import { importImages, submitBulk } from "../../lib/api";
import { TARGET_LABELS, decodeCsv, guessTarget, parseCsv, rowSubmission, rowToDraft, templateCsv, type RowResult, type Target } from "../../domain/csvImport";
import { formatYen, parsePriceText } from "../../domain/price";
import { ErrorBox } from "./shared";
import { ACTIVE_GROUPS, ONLY_GROUP, RENT_ONLY_MODE } from "../../domain/scope";
import type { ListingDraft } from "../../domain/listingDraft";

/*
 * CSVで一括登録（不動産会社向け）。
 * ポータル各社の入稿形式は加盟店向けで公開されていないため、決まった形式は求めない。
 * 業務システムや Excel から書き出した CSV の見出しを自動で対応づけ、合わない列だけ選び直してもらう。
 * 登録した物件は、1件ずつの掲載と同じく運営者の審査を経て公開される。
 */
const MAX_ROWS = 50;

export function BulkImport({ go }: { go: (to: string) => void }) {
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Target[]>([]);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ ok: number; failed: { row: number; error: string }[]; photoFailed: number } | null>(null);

  const pick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    setError(""); setDone(null);
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setError("CSVファイルは5MBまでです。"); return; }
    const table = parseCsv(decodeCsv(await file.arrayBuffer()));
    if (table.length < 2) { setError("見出しの行と、1件以上の物件の行が必要です。"); return; }
    const [head, ...body] = table;
    if (body.length > MAX_ROWS) setError(`1回に登録できるのは${MAX_ROWS}件までです。最初の${MAX_ROWS}件だけ読み込みました。`);
    setFileName(file.name); setHeaders(head); setRows(body.slice(0, MAX_ROWS)); setMapping(head.map(guessTarget));
  };

  const downloadTemplate = (kind: "sale" | "rent") => {
    const url = URL.createObjectURL(new Blob([templateCsv(kind)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = kind === "rent" ? "ouchi-keijiban_chintai_template.csv" : "ouchi-keijiban_baibai_template.csv"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const results: RowResult[] = rows.map((cells) => rowToDraft(cells, mapping, { posterType: "company", listingRole: "business", ...(ONLY_GROUP ? { listingGroup: ONLY_GROUP as ListingDraft["listingGroup"] } : {}) }, headers));
  const ready = results.filter((r) => !r.errors.length);
  const photoCount = ready.reduce((sum, r) => sum + r.images.length, 0);

  const submit = async () => {
    if (!rights) { setError("取り込む物件情報と写真の権利について確認し、チェックを入れてください。"); return; }
    if (!ready.length) { setError("登録できる行がありません。赤い印の行を直してから読み込み直してください。"); return; }
    setBusy(true); setError("");
    try {
      let photoFailed = 0;
      const payload: Record<string, unknown>[] = [];
      for (const result of ready) {
        let images: string[] = [];
        if (result.images.length) {
          const saved = await importImages(result.images);
          images = saved.saved.map((item) => item.url); photoFailed += saved.failed.length;
        }
        payload.push(rowSubmission(result, images));
      }
      const response = await submitBulk(payload);
      const failed = response.results.filter((r) => !r.ok).map((r) => ({ row: results.indexOf(ready[r.index]) + 2, error: r.error || "登録できませんでした" }));
      setDone({ ok: response.results.filter((r) => r.ok).length, failed, photoFailed });
      setRows([]); setHeaders([]); setMapping([]);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "登録できませんでした。"); }
    finally { setBusy(false); }
  };

  return <div className="form-card bulk-import">
    <div className="form-section-head"><h2>CSVで一括登録</h2><p>業務システムや Excel から書き出した CSV を選んでください（1回{MAX_ROWS}件まで）。列の名前は自動で対応づけます。決まった形式はありませんが、迷ったらひな形をお使いください。{RENT_ONLY_MODE && "「契約の種類」の列（定期借家か普通借家）は必ず入れてください。"}</p></div>
    <div className="bulk-actions">
      <label className="button button-dark bulk-file">CSVファイルを選ぶ<input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={(e) => void pick(e)}/></label>
      <button type="button" className="button button-outline" onClick={() => downloadTemplate("rent")}>賃貸のひな形</button>
      {ACTIVE_GROUPS.includes("sale") && <button type="button" className="button button-outline" onClick={() => downloadTemplate("sale")}>売買のひな形</button>}
    </div>
    <small className="muted">文字コードは UTF-8・Shift_JIS のどちらでも読めます。写真は「写真URL」の列に、自社のサーバーにある画像のURLを空白区切りで入れてください（ポータルの画像は取り込めません）。所在地の番地以下は公開されません。</small>
    <ErrorBox message={error}/>

    {done && <div className="success-box" role="status">
      <b>{done.ok}件を登録しました。運営者の確認後に公開されます。</b>
      {done.failed.length > 0 && <p>登録できなかった行：{done.failed.map((f) => `${f.row}行目（${f.error}）`).join("、")}</p>}
      {done.photoFailed > 0 && <p>写真{done.photoFailed}枚は取り込めませんでした。マイページの各物件から追加できます。</p>}
      <div className="button-row"><button className="button button-dark" onClick={() => go("/mypage?tab=listings")}>マイページで確認する</button></div>
    </div>}

    {headers.length > 0 && <>
      <h3>列の対応（{fileName}）</h3>
      <div className="table-wrap bulk-mapping"><table><thead><tr><th>CSVの列</th><th>1行目の値</th><th>取り込み先</th></tr></thead><tbody>
        {headers.map((header, i) => <tr key={i} className={mapping[i] === "skip" ? "is-skip" : ""}>
          <td>{header || `（${i + 1}列目）`}</td><td className="muted">{(rows[0]?.[i] || "").slice(0, 40)}</td>
          <td><select value={mapping[i]} aria-label={`${header}の取り込み先`} onChange={(e) => setMapping((all) => all.map((t, j) => j === i ? e.target.value as Target : t))}>
            {(Object.keys(TARGET_LABELS) as Target[]).map((target) => <option key={target} value={target}>{TARGET_LABELS[target]}</option>)}
          </select></td>
        </tr>)}
      </tbody></table></div>

      <h3>読み取り結果（{ready.length}/{results.length}件が登録できます{photoCount ? `・写真${photoCount}枚` : ""}）</h3>
      <div className="table-wrap bulk-preview"><table><thead><tr><th>行</th><th>タイトル</th><th>所在地</th><th>種別</th><th>{RENT_ONLY_MODE ? "家賃" : "価格"}</th><th>写真</th><th>確認</th></tr></thead><tbody>
        {results.map((r, i) => <tr key={i} className={r.errors.length ? "is-error" : ""}>
          <td>{i + 2}</td><td>{r.draft.title}</td><td>{r.draft.prefecture}{r.draft.municipality}</td><td>{r.draft.propertyType}</td>
          <td>{parsePriceText(r.draft.priceText) === null ? "—" : formatYen(parsePriceText(r.draft.priceText)!)}</td><td>{r.images.length || ""}</td>
          <td>{r.errors.length ? <span className="bulk-bad"><LuCircleX className="icon" aria-hidden="true"/>{r.errors.join("・")}</span> : r.warnings.length ? <span className="bulk-warn"><LuTriangleAlert className="icon" aria-hidden="true"/>{r.warnings.join("・")}</span> : <span className="bulk-ok"><LuCircleCheck className="icon" aria-hidden="true"/><span className="sr-only">問題なし</span></span>}</td>
        </tr>)}
      </tbody></table></div>

      <label className="consent"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)}/>
        <span>登録する物件は自社が取り扱い、掲載の権限があるものです。物件情報と写真は自社が作成・撮影したもの、または権利者の許諾を得たものです。運営者が審査のうえ公開することに同意します。</span></label>
      <div className="wizard-nav"><button className="button button-dark" disabled={busy || !ready.length} onClick={() => void submit()}>{busy ? "登録しています…" : `${ready.length}件をまとめて審査に送る`}</button></div>
    </>}
  </div>;
}

import { useEffect, useState } from "react";
import { PREFECTURES } from "../types";
import { Field, Link } from "../ui";
import { clearDraft, loadDraft, saveDraft } from "../storage";
import { CAT, isAllowedImageReference, SELECTION_PRIORITY_LABELS } from "../types";
import { ImageUploadField } from "../ImageUploadField";
import { SpecialNoteTagPicker } from "../SpecialNoteTags";
import { normalizeSpecialNoteTags, specialNoteLabels } from "../specialNotes";

type Draft = Record<string, string | number | string[] | boolean>;

const STEP_LABELS = ["基本情報", "物件情報", "条件・写真", "内容確認", "送信完了"];
const DOC_CHECKLIST = [
  "登記情報が確認できる書類（登記事項証明書など）",
  "固定資産税・都市計画税の納税通知書または課税明細書",
  "測量図・図面・間取り図があればそれら",
  "権利関係（相続・共有）が分かる資料",
  "残置物の有無と処分の考え方のメモ",
];
const CONFIRM_LABELS: Record<string, string> = {
  title: "物件タイトル", prefecture: "都道府県", municipality: "市町村", listingRole: "掲載者の立場", category: "掲載区分", price: "希望価格・譲渡代金", ownerContribution: "所有者の費用負担目安",
  propertyType: "物件種別", floorPlan: "間取り", structure: "構造", builtYear: "築年", buildingArea: "建物面積（㎡）",
  landArea: "土地面積（㎡）", condition: "建物・土地の状態", occupancy: "現況", parking: "駐車場", utilities: "設備・ライフライン",
  access: "交通・アクセス", repairs: "修繕の目安", notes: "その他の条件", rights: "権利に関する情報", disclosure: "告知事項",
  handover: "引渡し", availability: "問い合わせ受付状況", zoning: "用途地域", taxAmount: "税額の目安",
  selectionPriority: "条件で重視すること", preferredUse: "希望する活用方法", specialNoteTags: "特記事項（掲載者申告・要確認）", images: "登録写真", contactName: "お名前・団体名",
  contactPhone: "電話番号", contactEmail: "メールアドレス",
};
const EMPTY_DRAFT: Draft = { title: "", prefecture: "茨城県", municipality: "", listingRole: "owner", category: "free", price: 0, ownerContribution: 0, propertyType: "戸建て", floorPlan: "", structure: "", builtYear: "", buildingArea: "", landArea: "", condition: "", occupancy: "空き家", parking: "", utilities: "", access: "", repairs: "", notes: "", rights: "", disclosure: "", handover: "相談", availability: "open", zoning: "", taxAmount: "", selectionPriority: "any", preferredUse: "", specialNoteTags: [], images: [], contactName: "", contactEmail: "", contactPhone: "", consent: false };

export function SubmitWizard({ onSubmit, onUploadImage, toast }: { onSubmit: (value: Record<string, unknown>) => Promise<{ id: string; code: string; storedOnServer: boolean; error: string }>; onUploadImage: (file: File) => Promise<string>; toast: (value: string) => void }) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Draft>(() => {
    const saved = loadDraft() as Draft | null;
    const legacyTakeover = saved?.category === "paid-takeover";
    return { ...EMPTY_DRAFT, ...(saved || {}), category: legacyTakeover ? "bargain" : saved?.category || EMPTY_DRAFT.category, price: legacyTakeover ? 0 : saved?.price ?? EMPTY_DRAFT.price, ownerContribution: legacyTakeover ? saved?.ownerContribution ?? saved?.price ?? 0 : saved?.ownerContribution ?? 0, specialNoteTags: normalizeSpecialNoteTags(saved?.specialNoteTags), images: Array.isArray(saved?.images) ? saved.images.filter((x): x is string => typeof x === "string").slice(0, 6) : [] };
  });
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ id: string; code: string; storedOnServer: boolean; error: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const put = (key: string, value: string | number | string[] | boolean) => setForm((old) => ({ ...old, [key]: value }));
  const confirmValue = (key: string, value: Draft[string]) => {
    if (key === "category") return CAT[String(value) as keyof typeof CAT] || String(value);
    if (key === "listingRole") return ({ owner: "所有者本人", "authorized-agent": "所有者の許可を得た掲載代行", business: "法人・団体" } as Record<string, string>)[String(value)] || String(value);
    if (key === "selectionPriority") return SELECTION_PRIORITY_LABELS[String(value) as keyof typeof SELECTION_PRIORITY_LABELS] || "特に指定なし";
    if (key === "availability") return ({ open: "受付中", paused: "受付を一時停止", closed: "受付終了" } as Record<string, string>)[String(value)] || String(value);
    if (key === "price" || key === "ownerContribution") return `${new Intl.NumberFormat("ja-JP").format(Number(value) || 0)}円`;
    if (key === "specialNoteTags") return specialNoteLabels(normalizeSpecialNoteTags(value)).join(" / ") || "なし";
    if (key === "images") return Array.isArray(value) && value.length ? `${value.length}枚登録済み` : "なし";
    if (Array.isArray(value)) return value.join(" / ") || "なし";
    return String(value) === "" ? "なし" : String(value);
  };
  useEffect(() => { saveDraft(form); }, [form]);

  const validate = (target: number): string => {
    if (target >= 1) {
      if (!String(form.contactName).trim()) return "お名前・団体名を入力してください。";
      if (!String(form.contactPhone).trim()) return "電話番号を入力してください。";
      if (!String(form.municipality).trim()) return "市町村を入力してください。";
      const email = String(form.contactEmail || "").trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "メールアドレスの形式を確認してください。";
      if (form.category !== "free" && (!Number.isFinite(Number(form.price)) || Number(form.price) < 0)) return "希望価格は0円以上で入力してください。";
      if (form.category === "bargain" && (!Number.isFinite(Number(form.ownerContribution)) || Number(form.ownerContribution) < 0)) return "所有者の費用負担額は0円以上で入力してください。";
    }
    if (target >= 2) {
      if (!String(form.title).trim()) return "タイトルを入力してください。";
      if (!String(form.condition).trim()) return "建物・土地の状態を入力してください。";
    }
    if (target >= 3) {
      const images = Array.isArray(form.images) ? form.images.map((x) => String(x).trim()).filter(Boolean) : [];
      if (images.length > 6) return "写真URLは6件まで登録できます。";
      if (images.some((src) => !isAllowedImageReference(src))) return "写真URLはhttps://から始まるURLか、アップロード済みの画像を指定してください。";
    }
    if (target >= 4 && !form.consent) return "同意にチェックを入れてください。";
    return "";
  };
  const next = () => { const err = validate(step + 1); if (err) { setError(err); return; } setError(""); saveDraft(form); setStep((s) => Math.min(s + 1, 4)); };
  const back = () => { setError(""); setStep((s) => Math.max(s - 1, 0)); };
  const submit = async () => {
    const err = validate(4);
    if (err) { setError(err); return; }
    setError(""); setSubmitting(true);
    try {
      const result = await onSubmit(form);
      clearDraft(); setDone(result); setStep(4);
      toast(result.storedOnServer ? "掲載申請をサーバーに保存しました。" : "このブラウザー内に申請内容を保存しました。");
    } finally { setSubmitting(false); }
  };

  if (done && step === 4) return <div className="form-card success-page">
    <div className="success-icon">✓</div><h2>掲載申請を受け付けました</h2>
    <p>{done.storedOnServer ? "物件は確認待ちの状態で試作サーバーに保存されました。運営画面から確認できます。メール通知は行われません。" : "サーバーに接続できなかったため、申請内容はこのブラウザー内だけに保存されました。運営者には届いていません。"}</p>
    {!done.storedOnServer && done.error && <div className="error-box" role="status">{done.error}</div>}
    <div className="edit-code"><small>掲載者用 編集コード（再表示できません）</small><strong>{done.code}</strong><span>このコードで掲載内容を修正できます。安全な場所に保管してください。</span></div>
    <div className="doc-checklist">
      <b>必要書類チェックリスト（本番運用時に想定）</b>
      <ul>{DOC_CHECKLIST.map((d) => <li key={d}>{d}</li>)}</ul>
      <small>試作では書類の提出は受け付けません。本番運用前に運営体制・確認方法を整えてください。</small>
    </div>
    <div className="button-row"><button className="button button-dark" onClick={() => window.location.assign("/manage/" + done.id)}>掲載内容を管理する　→</button></div>
  </div>;

  return <div className="wizard">
    <div className="wizard-steps">{STEP_LABELS.map((label, i) => <div key={label} className={"wizard-step" + (i === step ? " is-current" : i < step ? " is-done" : "")}><span>{i + 1}</span>{label}</div>)}</div>
    {error && <div className="error-box" role="alert">{error}</div>}
    <div className="form-card">
      {step === 0 && <Section title="基本情報" subtitle="掲載者の連絡先と物件の大まかな情報を入力します。">
        <div className="form-grid">
          <Field label="掲載者の立場" required hint="掲載代行の場合は、所有者に掲載と問い合わせ取次ぎの許可を得てください。"><select value={String(form.listingRole)} onChange={(e) => put("listingRole", e.target.value)}><option value="owner">所有者本人</option><option value="authorized-agent">所有者の許可を得た掲載代行</option><option value="business">法人・団体</option></select></Field>
          <Field label="お名前・団体名" required><input value={String(form.contactName)} onChange={(e) => put("contactName", e.target.value)}/></Field>
          <Field label="電話番号" required><input type="tel" value={String(form.contactPhone)} onChange={(e) => put("contactPhone", e.target.value)}/></Field>
          <Field label="メールアドレス"><input type="email" value={String(form.contactEmail)} onChange={(e) => put("contactEmail", e.target.value)}/></Field>
          <Field label="都道府県" required><select value={String(form.prefecture)} onChange={(e) => put("prefecture", e.target.value)}>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field>
          <Field label="市町村" required><input value={String(form.municipality)} onChange={(e) => put("municipality", e.target.value)} placeholder="例：笠間市"/></Field>
          <Field label="掲載区分" required><select value={String(form.category)} onChange={(e) => { const category = e.target.value; put("category", category); if (category === "free") put("price", 0); if (category !== "bargain") put("ownerContribution", 0); }}><option value="free">0円譲渡</option><option value="bargain">お手頃物件</option><option value="paid-transfer">有償譲渡</option></select></Field>
          <Field label="希望価格・譲渡代金（円）" required hint="譲渡代金の希望額を入力してください。0円譲渡の場合は0円になります。"><input type="number" min="0" value={Number(form.price)} disabled={form.category === "free"} onChange={(e) => put("price", Number(e.target.value))}/></Field>
          {form.category === "bargain" && <Field label="所有者の費用負担目安（円・任意）" hint="引取り費用などを所有者が負担する希望がある場合に入力します。条件は当事者間で直接ご確認ください。試作サービスが金銭を預かることはありません。"><input type="number" min="0" value={Number(form.ownerContribution)} onChange={(e) => put("ownerContribution", Number(e.target.value))}/></Field>}
        </div>
      </Section>}
      {step === 1 && <Section title="物件情報" subtitle="建物・土地の状態や特徴を入力します。">
        <div className="form-grid">
          <Field label="タイトル" required><input maxLength={120} value={String(form.title)} onChange={(e) => put("title", e.target.value)} placeholder="例：庭付き平屋、駅まで徒歩圏"/></Field>
          <Field label="物件種別" required><select value={String(form.propertyType)} onChange={(e) => put("propertyType", e.target.value)}><option>戸建て</option><option>古民家</option><option>土地</option><option>空き地</option><option>マンション</option><option>店舗</option><option>倉庫</option><option>その他</option></select></Field>
          <Field label="間取り"><input value={String(form.floorPlan)} onChange={(e) => put("floorPlan", e.target.value)} placeholder="例：4DK"/></Field>
          <Field label="構造"><input value={String(form.structure)} onChange={(e) => put("structure", e.target.value)} placeholder="例：木造2階建て"/></Field>
          <Field label="築年"><input value={String(form.builtYear)} onChange={(e) => put("builtYear", e.target.value)} placeholder="例：1980年頃"/></Field>
          <Field label="建物面積（㎡）"><input type="number" min="0" value={String(form.buildingArea)} onChange={(e) => put("buildingArea", e.target.value)}/></Field>
          <Field label="土地面積（㎡）"><input type="number" min="0" value={String(form.landArea)} onChange={(e) => put("landArea", e.target.value)}/></Field>
          <Field label="現況"><select value={String(form.occupancy)} onChange={(e) => put("occupancy", e.target.value)}><option>空き家</option><option>居住中</option><option>賃貸中</option><option>その他</option></select></Field>
          <div className="span-two"><Field label="建物・土地の状態" required><textarea rows={4} value={String(form.condition)} onChange={(e) => put("condition", e.target.value)} placeholder="傷み、残置物、利用状況など。未確認事項も明記してください。"/></Field></div>
        </div>
      </Section>}
      {step === 2 && <Section title="条件・写真" subtitle="引き渡し条件や権利関係、写真を登録します。重視する条件は掲載者本人の希望として表示され、運営者が相手選びや交渉を行うものではありません。">
        <div className="form-grid">
          <Field label="問い合わせ受付状況"><select value={String(form.availability)} onChange={(e) => put("availability", e.target.value)}><option value="open">受付中</option><option value="paused">一時停止</option><option value="closed">受付終了</option></select></Field>
          <Field label="引渡し"><select value={String(form.handover)} onChange={(e) => put("handover", e.target.value)}><option>相談</option><option>即時</option><option>相続整理後</option><option>解体後</option></select></Field>
          <Field label="条件で重視すること"><select value={String(form.selectionPriority)} onChange={(e) => put("selectionPriority", e.target.value)}>{Object.entries(SELECTION_PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
          <Field label="希望する活用方法（任意）"><input maxLength={1000} value={String(form.preferredUse)} onChange={(e) => put("preferredUse", e.target.value)} placeholder="例：居住用、地域活動、店舗など"/></Field>
          <Field label="用途地域"><input value={String(form.zoning)} onChange={(e) => put("zoning", e.target.value)} placeholder="例：無指定、第一種低層住宅専用"/></Field>
          <Field label="税額（目安）"><input value={String(form.taxAmount)} onChange={(e) => put("taxAmount", e.target.value)} placeholder="例：年間 約4万円"/></Field>
          <Field label="駐車場"><input value={String(form.parking)} onChange={(e) => put("parking", e.target.value)}/></Field>
          <Field label="設備・ライフライン"><input value={String(form.utilities)} onChange={(e) => put("utilities", e.target.value)}/></Field>
          <Field label="交通・アクセス"><input value={String(form.access)} onChange={(e) => put("access", e.target.value)}/></Field>
          <Field label="修繕の目安"><input value={String(form.repairs)} onChange={(e) => put("repairs", e.target.value)}/></Field>
          <Field label="権利に関する情報"><input value={String(form.rights)} onChange={(e) => put("rights", e.target.value)} placeholder="例：単独名義（サンプル）"/></Field>
          <div className="span-two"><SpecialNoteTagPicker value={normalizeSpecialNoteTags(form.specialNoteTags)} onChange={(tags) => put("specialNoteTags", tags)}/></div>
          <div className="span-two"><Field label="その他の条件"><textarea rows={2} value={String(form.notes)} onChange={(e) => put("notes", e.target.value)}/></Field></div>
          <div className="span-two"><Field label="告知事項"><textarea rows={2} value={String(form.disclosure)} onChange={(e) => put("disclosure", e.target.value)}/></Field></div>
          <div className="span-two"><Field label="写真URL（任意、1行に1つ）"><textarea rows={3} value={(form.images as string[]).filter((src) => src.startsWith("https://")).join("\n")} onChange={(e) => put("images", [...(form.images as string[]).filter((src) => src.startsWith("/api/uploads/")), ...e.target.value.split("\n")])} placeholder="https://example.com/photo.jpg"/></Field><ImageUploadField images={form.images as string[]} onChange={(images) => put("images", images)} onUpload={onUploadImage}/></div>
        </div>
      </Section>}
      {step === 3 && <Section title="内容確認" subtitle="入力内容をご確認ください。">
        <div className="confirm-list">
          {Object.entries(form).filter(([k]) => k !== "consent").map(([k, v]) => <div key={k}><small>{CONFIRM_LABELS[k] || k}</small><b>{confirmValue(k, v)}</b></div>)}
        </div>
        <label className="consent"><input type="checkbox" checked={Boolean(form.consent)} onChange={(e) => put("consent", e.target.checked)}/><span>所有者本人、または掲載代行の許可を得て掲載していることを確認しました。掲載内容と権利関係を確認し、入力内容と写真が試作サーバーに保存されること、連絡先開示の申請を私が承認した場合に私の連絡先が申請者へ開示されることに同意します。運営者は媒介・代理・交渉・契約締結を行いません。</span></label>
      </Section>}
      <div className="wizard-nav">
        {step > 0 && step < 4 && <button className="button button-outline" onClick={back}>← 戻る</button>}
        {step < 3 && <button className="button button-dark" onClick={next}>次へ　→</button>}
        {step === 3 && <button className="button button-dark" disabled={submitting} onClick={submit}>{submitting ? "保存しています…" : "掲載申請を送信する　→"}</button>}
        {step > 0 && step < 4 && <button className="button button-outline" onClick={() => { saveDraft(form); toast("下書きを保存しました。"); }}>下書き保存</button>}
      </div>
      <p className="tiny muted">申請内容は試作サーバーへ送信され、管理者が確認します。連絡はメール等で自動送信されません。サーバーに接続できない場合のみ、このブラウザー内に保存されます。</p>
    </div>
  </div>;
}

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return <section><div className="form-section-head"><h2>{title}</h2><p>{subtitle}</p></div>{children}</section>;
}


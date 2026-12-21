// 会員登録・ログイン・メール確認・パスワード再設定（仕様書 v0.2 の 2-2）。
import { LuCheck } from "react-icons/lu";
import { useEffect, useState } from "react";
import type { Auth } from "../../app/useAuth";
import { Breadcrumbs, Field, PageIntro } from "../../components/ui";
import { confirmPasswordReset, login, requestPasswordReset, signup, verifyEmail } from "../../lib/api";

const nextOf = (search: string) => { const next = new URLSearchParams(search).get("next") || ""; return next.startsWith("/") && !next.startsWith("//") ? next : "/mypage"; };
const errorText = (reason: unknown, fallback: string) => reason instanceof Error ? reason.message : fallback;

function GoogleButton({ auth, next }: { auth: Auth; next: string }) {
  if (!auth.googleEnabled) return null;
  return <><a className="button button-outline button-full google-button" href={`/api/auth/google/start?next=${encodeURIComponent(next)}`}><span aria-hidden="true">G</span> Googleでログイン</a><div className="auth-divider"><span>または</span></div></>;
}

export function LoginPage({ go, search, auth }: { go: (to: string) => void; search: string; auth: Auth }) {
  const next = nextOf(search);
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState(new URLSearchParams(search).get("error") === "google" ? "Googleでのログインに失敗しました。もう一度お試しください。" : "");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (auth.user && !auth.preview) go(next); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [auth.user?.id]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try { const result = await login(form.email, form.password); auth.setUser(result.user); }
    catch (reason) { setError(errorText(reason, "ログインできませんでした。")); }
    finally { setBusy(false); }
  };
  return <div className="wrap page-wrap narrow auth-page">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "ログイン" }]} />
    <PageIntro kicker="LOGIN" title="ログイン" text="物件の検索・閲覧・「気になる」はログインなしで使えます。掲載・トーク・問い合わせにはログインが必要です。"/>
    <form className="form-card auth-card" onSubmit={submit}>
      <GoogleButton auth={auth} next={next}/>
      {error && <div className="error-box" role="alert">{error}</div>}
      <Field label="メールアドレス"><input type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}/></Field>
      <Field label="パスワード"><input type="password" required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}/></Field>
      <button className="button button-dark button-full" disabled={busy}>{busy ? "確認しています…" : "ログイン"}</button>
      <div className="auth-links"><button type="button" className="text-link" onClick={() => go(`/signup?next=${encodeURIComponent(next)}`)}>会員登録（無料）はこちら</button><button type="button" className="text-link" onClick={() => go("/reset-password")}>パスワードを忘れた方</button></div>
    </form>
  </div>;
}

export function SignupPage({ go, search, auth, favorites }: { go: (to: string) => void; search: string; auth: Auth; favorites: string[] }) {
  const next = nextOf(search);
  const [form, setForm] = useState({ email: "", password: "", name: "", accountType: "general" as "general" | "company", agree: false });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try { const result = await signup({ ...form, favorites }); auth.setUser(result.user); setDone(true); }
    catch (reason) { setError(errorText(reason, "登録できませんでした。")); }
    finally { setBusy(false); }
  };
  if (done) return <div className="wrap page-wrap narrow auth-page"><div className="form-card success-page">
    <div className="success-icon"><LuCheck className="icon" aria-hidden="true"/></div><h2>会員登録が完了しました</h2>
    <p><b>{form.email}</b> に確認メールを送りました。メール内のリンクを開くと、物件の掲載やトークができるようになります。</p>
    {favorites.length > 0 && <p>このブラウザーの「気になる」（{favorites.length}件）をアカウントに引き継ぎました。</p>}
    <div className="button-row"><button className="button button-dark" onClick={() => go(next)}>続ける</button></div>
  </div></div>;
  return <div className="wrap page-wrap narrow auth-page">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "会員登録" }]} />
    <PageIntro kicker="SIGN UP" title="会員登録（無料）" text="掲載料金はすべて無料です。メールアドレスかGoogleアカウントで登録できます。"/>
    <form className="form-card auth-card" onSubmit={submit}>
      <GoogleButton auth={auth} next={next}/>
      {error && <div className="error-box" role="alert">{error}</div>}
      <Field label="メールアドレス" required><input type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}/></Field>
      <Field label="パスワード" required hint="8文字以上で、英字と数字の両方を含めてください。"><input type="password" required minLength={8} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}/></Field>
      <Field label="表示名" hint="トークで相手に表示されます。ニックネームでも構いません。"><input maxLength={40} autoComplete="nickname" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></Field>
      <div className="field"><span className="field-label">利用区分</span><div className="choice-chips" role="radiogroup" aria-label="利用区分">
        {([["general", "一般の方"], ["company", "不動産会社"]] as const).map(([value, label]) => <button type="button" key={value} role="radio" aria-checked={form.accountType === value} className={form.accountType === value ? "is-selected" : ""} onClick={() => setForm({ ...form, accountType: value })}>{label}</button>)}
      </div></div>
      {favorites.length > 0 && <p className="tiny muted">このブラウザーの「気になる」（{favorites.length}件）は、登録後のアカウントに引き継がれます。</p>}
      <label className="consent"><input type="checkbox" checked={form.agree} onChange={(e) => setForm({ ...form, agree: e.target.checked })}/><span><a href="/terms" target="_blank" rel="noreferrer">利用規約</a>と<a href="/privacy" target="_blank" rel="noreferrer">個人情報の取扱い</a>に同意します。</span></label>
      <button className="button button-dark button-full" disabled={busy || !form.agree}>{busy ? "登録しています…" : "登録する"}</button>
      <div className="auth-links"><button type="button" className="text-link" onClick={() => go(`/login?next=${encodeURIComponent(next)}`)}>登録済みの方はログイン</button></div>
    </form>
  </div>;
}

export function VerifyEmailPage({ go, search, auth }: { go: (to: string) => void; search: string; auth: Auth }) {
  const [state, setState] = useState<"checking" | "done" | "error">("checking");
  const [error, setError] = useState("");
  useEffect(() => {
    const token = new URLSearchParams(search).get("token") || "";
    verifyEmail(token).then(async () => { setState("done"); await auth.refresh(); }).catch((reason) => { setState("error"); setError(errorText(reason, "確認できませんでした。")); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div className="wrap page-wrap narrow auth-page"><div className="form-card success-page">
    {state === "checking" ? <p>確認しています…</p> : state === "done"
      ? <><div className="success-icon"><LuCheck className="icon" aria-hidden="true"/></div><h2>メールアドレスを確認しました</h2><p>物件の掲載ができるようになりました。トークを始めるには、マイページから本人確認を行ってください。</p><div className="button-row"><button className="button button-dark" onClick={() => go("/mypage")}>マイページへ</button></div></>
      : <><h2>確認できませんでした</h2><div className="error-box">{error}</div><div className="button-row"><button className="button button-outline" onClick={() => go("/mypage?tab=account")}>確認メールを再送する</button></div></>}
  </div></div>;
}

export function ResetPasswordPage({ go, search }: { go: (to: string) => void; search: string }) {
  const token = new URLSearchParams(search).get("token") || "";
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [message, setMessage] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (token) { await confirmPasswordReset(token, password); setMessage("パスワードを変更しました。新しいパスワードでログインしてください。"); }
      else { await requestPasswordReset(email); setMessage("登録されているメールアドレスであれば、再設定のメールを送りました（1時間有効）。"); }
    } catch (reason) { setError(errorText(reason, "処理できませんでした。")); }
    finally { setBusy(false); }
  };
  return <div className="wrap page-wrap narrow auth-page">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "パスワードの再設定" }]} />
    <PageIntro kicker="PASSWORD" title="パスワードの再設定" text={token ? "新しいパスワードを入力してください。" : "登録したメールアドレスに、再設定用のリンクを送ります。"}/>
    <form className="form-card auth-card" onSubmit={submit}>
      {error && <div className="error-box" role="alert">{error}</div>}
      {message ? <><p>{message}</p><button type="button" className="button button-dark" onClick={() => go("/login")}>ログインへ</button></> : <>
        {token
          ? <Field label="新しいパスワード" hint="8文字以上で、英字と数字の両方を含めてください。"><input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}/></Field>
          : <Field label="メールアドレス"><input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}/></Field>}
        <button className="button button-dark button-full" disabled={busy}>{busy ? "送信しています…" : token ? "パスワードを変更する" : "再設定メールを送る"}</button>
      </>}
    </form>
  </div>;
}

import { LuBadgeCheck } from "react-icons/lu";
import type { Auth } from "../app/useAuth";

/**
 * ログインやメール確認・本人確認が必要な操作の前に出す案内。
 * need: "login"（ログイン）/ "email"（メール確認）/ "identity"（本人確認）
 */
export function LoginRequired({ auth, go, next, need = "login", purpose }: { auth: Auth; go: (to: string) => void; next: string; need?: "login" | "email" | "identity"; purpose: string }) {
  const nextParam = encodeURIComponent(next);
  if (!auth.user || need === "login") return <div className="login-required">
    <b>{purpose}には、会員登録（無料）とログインが必要です。</b>
    <p>物件の検索・閲覧と「気になる」は、ログインしなくても使えます。登録すると、このブラウザーの「気になる」もアカウントに引き継がれます。</p>
    <div className="button-row"><button className="button button-dark" onClick={() => go(`/login?next=${nextParam}`)}>ログイン</button><button className="button button-outline" onClick={() => go(`/signup?next=${nextParam}`)}>会員登録（無料）</button></div>
  </div>;
  if (need === "email") return <div className="login-required">
    <b>メールアドレスの確認が必要です。</b>
    <p>登録したメールアドレスに届いたリンクを開いてください。届いていない場合はマイページから再送できます。</p>
    <div className="button-row"><button className="button button-dark" onClick={() => go("/mypage?tab=account")}>マイページへ</button></div>
  </div>;
  return <div className="login-required">
    <b>{purpose}には本人確認が必要です。</b>
    <p>トラブルを防ぐため、最初のメッセージを送る前に、購入希望者・掲載者の双方に本人確認をお願いしています。物件の閲覧・掲載には本人確認は不要です。</p>
    <div className="button-row"><button className="button button-dark" onClick={() => go("/mypage?tab=account#identity")}>{auth.user.identityStatus === "pending" ? "本人確認の状況を見る" : "本人確認へ進む"}</button></div>
    {auth.user.identityStatus === "pending" && <small className="muted">本人確認を申請済みです。運営者の確認をお待ちください。</small>}
  </div>;
}

/** 本人確認などの認証バッジ。 */
export function Badges({ badges }: { badges?: string[] }) {
  if (!badges?.length) return null;
  return <span className="verify-badges">{badges.map((badge) => <span key={badge} className={"verify-badge" + (badge.includes("宅建") ? " is-company" : badge.includes("本人") ? " is-identity" : "")}><LuBadgeCheck className="icon" aria-hidden="true"/>{badge}</span>)}</span>;
}

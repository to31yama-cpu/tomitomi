import { listPrice } from "../../domain/rent";
// マイページ（仕様書 v0.2 の 11 章）：自分の物件・トーク・「気になる」・アカウント設定。
import { useEffect, useState } from "react";
import type { Auth } from "../../app/useAuth";
import { Badges, LoginRequired } from "../../components/LoginRequired";
import { Breadcrumbs, Field, PageIntro, StatusBadge } from "../../components/ui";
import type { Property } from "../../domain/types";
import {
  changePassword, deleteAccount, devVerifyIdentity, resendVerification,
  submitCompany, submitIdentity, updateProfile,
} from "../../lib/api";
import { Messenger } from "../TalksPage";
import { MyListings } from "./MyListings";
import { MyNotifications } from "./MyNotifications";
import { ProfileLinksEditor } from "./ProfileLinksEditor";
import { PREFECTURES } from "../../domain/constants";

type Tab = "listings" | "talks" | "notifications" | "favorites" | "account";
const TABS: [Tab, string][] = [["listings", "掲載した物件"], ["talks", "トーク"], ["notifications", "通知"], ["favorites", "お気に入り"], ["account", "アカウント"]];
const errorText = (reason: unknown, fallback: string) => reason instanceof Error ? reason.message : fallback;

export function MyPage({ go, search, auth, properties, favorites, toast }: { go: (to: string) => void; search: string; auth: Auth; properties: Property[]; favorites: string[]; toast: (message: string) => void }) {
  const requested = new URLSearchParams(search).get("tab") as Tab | null;
  const tab: Tab = requested && TABS.some(([value]) => value === requested) ? requested : "listings";
  if (!auth.ready) return <div className="wrap page-wrap narrow"><p className="muted">読み込んでいます…</p></div>;
  if (!auth.user) return <div className="wrap page-wrap narrow"><PageIntro kicker="MY PAGE" title="マイページ" text=""/><LoginRequired auth={auth} go={go} next="/mypage" purpose="マイページの利用"/></div>;
  const user = auth.user;
  return <div className="wrap page-wrap narrow">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "マイページ" }]} />
    <PageIntro kicker="MY PAGE" title={`${user.name || "会員"}さんのマイページ`} text={user.email}>
      <Badges badges={[...(user.emailVerified ? ["メール確認済み"] : []), ...(user.identityStatus === "verified" ? ["本人確認済み"] : []), ...(user.company?.status === "verified" ? ["宅建業者確認済み"] : [])]}/>
    </PageIntro>
    {!user.emailVerified && <div className="demo-warning"><b>メールアドレスの確認が済んでいません</b><span>届いたメールのリンクを開くと、物件の掲載ができるようになります。<button className="text-link" onClick={() => go("/mypage?tab=account")}>確認メールを再送する</button></span></div>}
    <div className="method-tabs mypage-tabs" role="tablist">{TABS.map(([value, label]) => <button key={value} role="tab" aria-selected={tab === value} className={tab === value ? "is-current" : ""} onClick={() => go(`/mypage?tab=${value}`)}>{label}{value === "talks" && auth.unread > 0 ? `（${auth.unread}）` : value === "favorites" ? `（${favorites.length}）` : ""}</button>)}</div>
    {tab === "listings" && <MyListings go={go} toast={toast} posterType={user.accountType === "company" ? "company" : "general"}/>}
    {tab === "talks" && <Messenger go={go} auth={auth} search={search} basePath="/mypage"/>}
    {tab === "notifications" && <MyNotifications go={go}/>}
    {tab === "favorites" && <MyFavorites go={go} properties={properties} favorites={favorites}/>}
    {tab === "account" && <AccountSettings go={go} auth={auth} toast={toast}/>}
  </div>;
}

function MyFavorites({ go, properties, favorites }: { go: (to: string) => void; properties: Property[]; favorites: string[] }) {
  const items = favorites.map((id) => properties.find((p) => p.id === id)).filter((p): p is Property => Boolean(p));
  return <section>
    <div className="mypage-head"><h2>お気に入り（{favorites.length}件）</h2><button className="button button-outline button-small" onClick={() => go("/favorites")}>お気に入りページへ</button></div>
    <p className="muted tiny">お気に入りはログインしなくても使えます。ログイン中は、ほかの端末とも同じお気に入りになります。</p>
    {items.length === 0 ? <div className="empty-state compact-empty"><p>まだお気に入りはありません。</p></div>
      : <ul className="talk-list">{items.map((item) => <li key={item.id} className="contact-request-item"><div className="contact-request-head"><button className="text-link" onClick={() => go(`/properties/${encodeURIComponent(item.id)}`)}>{item.title}</button>{item.status !== "public" && <StatusBadge status={item.status}/>}</div><p>{item.prefecture} {item.municipality}　·　{listPrice(item)}</p></li>)}</ul>}
  </section>;
}

function AccountSettings({ go, auth, toast }: { go: (to: string) => void; auth: Auth; toast: (message: string) => void }) {
  const user = auth.user!;
  const [name, setName] = useState(user.name);
  const [profile, setProfile] = useState({ nickname: user.profile?.nickname || "", bio: user.profile?.bio || "", area: user.profile?.area || "", hidden: Boolean(user.profile?.hidden) });
  const [identity, setIdentity] = useState({ legalName: "", documentType: "driver-license" });
  const [company, setCompany] = useState({ name: user.company?.name || "", address: user.company?.address || "", representative: user.company?.representative || "", licenseNumber: user.company?.licenseNumber || "" });
  const [password, setPassword] = useState({ current: "", next: "" });
  const [deletePassword, setDeletePassword] = useState("");
  const [error, setError] = useState("");
  const run = async (task: () => Promise<unknown>, message: string) => {
    setError("");
    try { const result = await task() as { user?: typeof user } | undefined; if (result && typeof result === "object" && "user" in result && result.user) auth.setUser(result.user); toast(message); return true; }
    catch (reason) { setError(errorText(reason, "処理できませんでした。")); return false; }
  };
  const identityLabel = { none: "未確認", pending: "確認中（運営者の確認待ち）", verified: "本人確認済み", rejected: "確認できませんでした（再申請してください）" }[user.identityStatus];
  return <section className="account-settings">
    {error && <div className="error-box" role="alert">{error}</div>}
    <div className="form-card">
      <div className="form-section-head"><h2>プロフィール</h2><p>表示名はトークで相手に表示されます。</p></div>
      <Field label="表示名"><input maxLength={40} value={name} onChange={(e) => setName(e.target.value)}/></Field>
      <p className="tiny">メールアドレス：{user.email}　{user.emailVerified ? "（確認済み）" : <>（未確認）<button className="text-link" onClick={() => void run(() => resendVerification(), "確認メールを送りました。")}>確認メールを再送</button></>}</p>
      <div className="wizard-nav"><button className="button button-dark" onClick={() => void run(() => updateProfile({ name }), "プロフィールを保存しました。")}>保存</button></div>
    </div>

    <div className="form-card" id="public-profile">
      <div className="form-section-head"><h2>公開プロフィール</h2><p>物件ページの「掲載者」から見られるページです。ここに書いた内容と、確認済みの印（本人確認など）・掲載中の物件が表示されます。メールアドレスや本名は表示されません。</p></div>
      <Field label="ニックネーム" hint={`空欄のときは${user.company?.status === "verified" ? "確認済みの会社名" : user.accountType === "company" ? "「不動産会社の掲載者」" : "「個人の掲載者」"}と表示します。20文字まで。`}><input maxLength={20} value={profile.nickname} onChange={(e) => setProfile({ ...profile, nickname: e.target.value })} placeholder="例：みどり不動産 / 山の家のオーナー"/></Field>
      <Field label="活動地域"><select value={profile.area} onChange={(e) => setProfile({ ...profile, area: e.target.value })}><option value="">表示しない</option>{PREFECTURES.map((pref) => <option key={pref}>{pref}</option>)}</select></Field>
      <Field label="自己紹介" hint={`${profile.bio.length} / 500文字。電話番号・メールアドレス・URLは書けません（連絡はトークで行います）。`}><textarea rows={5} maxLength={500} value={profile.bio} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} placeholder="例：祖父から相続した家を中心に掲載しています。内見は土日に対応できます。"/></Field>
      <label className="filter-check"><input type="checkbox" checked={!profile.hidden} onChange={(e) => setProfile({ ...profile, hidden: !e.target.checked })}/>プロフィールを公開する</label>
      <small className="muted">非公開にすると、物件ページに掲載者のリンクが出なくなります（物件そのものは掲載されたままです）。</small>
      <div className="wizard-nav">
        {user.profileId && !user.profile?.hidden && <button className="button button-outline" onClick={() => go(`/users/${user.profileId}`)}>公開ページを見る</button>}
        <button className="button button-dark" onClick={() => void run(() => updateProfile({ profile }), "公開プロフィールを保存しました。")}>保存</button>
      </div>
    </div>

    <ProfileLinksEditor isBusiness={user.accountType === "company"} toast={toast}/>

    <div className="form-card">
      <div className="form-section-head"><h2>通知</h2><p>トークに新着メッセージが届いたら、登録メールアドレスに「新着メッセージがあります」とお知らせします（メッセージの内容は載せません）。</p></div>
      <label className="filter-check"><input type="checkbox" checked={user.notifyEmail} onChange={(e) => void run(() => updateProfile({ notifyEmail: e.target.checked }), e.target.checked ? "通知メールをオンにしました。" : "通知メールをオフにしました。")}/>新着メッセージをメールで知らせる</label>
      {!user.emailVerified && <small className="muted">メールアドレスの確認が済むと届くようになります。</small>}
      <label className="filter-check"><input type="checkbox" checked={user.shareReadStatus} onChange={(e) => void run(() => updateProfile({ shareReadStatus: e.target.checked }), e.target.checked ? "既読の表示をオンにしました。" : "既読の表示をオフにしました。")}/>メッセージを読んだことを相手に表示する（既読）</label>
      <small className="muted">オフにすると、相手にも自分にも既読が表示されなくなります。</small>
    </div>

    <div className="form-card" id="identity">
      <div className="form-section-head"><h2>本人確認</h2><p>トークで最初のメッセージを送る・返信する・ファイルを送るには本人確認が必要です（購入希望者・掲載者の双方）。物件の閲覧・掲載には不要です。</p></div>
      <p>現在の状態：<b>{identityLabel}</b></p>
      {(user.identityStatus === "none" || user.identityStatus === "rejected") && <>
        <p className="tiny muted">本人確認書類の画像はここでは受け取りません。外部の本人確認サービス（eKYC）を導入するまでは、申請内容をもとに運営者が確認します。</p>
        <div className="form-grid">
          <Field label="氏名（本人確認書類と同じ表記）" required><input maxLength={60} value={identity.legalName} onChange={(e) => setIdentity({ ...identity, legalName: e.target.value })} autoComplete="name"/></Field>
          <Field label="本人確認書類" required><select value={identity.documentType} onChange={(e) => setIdentity({ ...identity, documentType: e.target.value })}><option value="driver-license">運転免許証</option><option value="my-number-card">マイナンバーカード</option><option value="other">その他の公的書類</option></select></Field>
        </div>
        <div className="wizard-nav"><button className="button button-dark" disabled={!user.emailVerified} onClick={() => void run(() => submitIdentity(identity.legalName, identity.documentType), "本人確認を申請しました。")}>本人確認を申請する</button>{!user.emailVerified && <small className="muted">先にメールアドレスの確認が必要です。</small>}</div>
      </>}
      {auth.devTools && user.identityStatus !== "verified" && <button className="text-link" onClick={() => void run(() => devVerifyIdentity(), "（開発用）本人確認を完了にしました。")}>（開発用）本人確認をすぐ完了にする</button>}
      <p className="tiny muted">本人確認済みであっても、物件の所有者であることや売却権限があることを証明するものではありません。</p>
    </div>

    {user.accountType === "company" && <div className="form-card">
      <div className="form-section-head"><h2>宅建業者の確認</h2><p>確認が済むと、物件とトークに「宅建業者確認済み」バッジが表示されます。</p></div>
      {user.company && <p>現在の状態：<b>{{ pending: "確認中", verified: "宅建業者確認済み", rejected: "確認できませんでした" }[user.company.status]}</b></p>}
      <div className="form-grid">
        <Field label="会社名" required><input value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value })}/></Field>
        <Field label="所在地" required><input value={company.address} onChange={(e) => setCompany({ ...company, address: e.target.value })}/></Field>
        <Field label="代表者名" required><input value={company.representative} onChange={(e) => setCompany({ ...company, representative: e.target.value })}/></Field>
        <Field label="宅建業免許番号" required><input value={company.licenseNumber} placeholder="例：茨城県知事（1）第0000号" onChange={(e) => setCompany({ ...company, licenseNumber: e.target.value })}/></Field>
      </div>
      <div className="wizard-nav"><button className="button button-dark" disabled={!user.emailVerified} onClick={() => void run(() => submitCompany(company), "宅建業者の確認を申請しました。")}>{user.company ? "内容を更新して再申請" : "確認を申請する"}</button></div>
    </div>}
    {user.accountType !== "company" && <p className="tiny"><button className="text-link" onClick={() => void run(() => updateProfile({ accountType: "company" }), "利用区分を不動産会社に変更しました。")}>不動産会社として使う（宅建業者の確認を申請）</button></p>}

    {user.hasPassword && <div className="form-card">
      <div className="form-section-head"><h2>パスワードの変更</h2><p>変更すると、ほかの端末ではログアウトされます。</p></div>
      <div className="form-grid">
        <Field label="現在のパスワード"><input type="password" autoComplete="current-password" value={password.current} onChange={(e) => setPassword({ ...password, current: e.target.value })}/></Field>
        <Field label="新しいパスワード" hint="8文字以上・英字と数字を含む"><input type="password" autoComplete="new-password" value={password.next} onChange={(e) => setPassword({ ...password, next: e.target.value })}/></Field>
      </div>
      <div className="wizard-nav"><button className="button button-outline" onClick={() => void run(() => changePassword(password.current, password.next), "パスワードを変更しました。").then((ok) => ok && setPassword({ current: "", next: "" }))}>変更する</button></div>
    </div>}

    <div className="form-card">
      <div className="form-section-head"><h2>ログアウト・退会</h2><p>退会すると、アカウント情報を削除し、掲載中の物件は掲載終了、進行中のトークは終了になります。元に戻せません。</p></div>
      <div className="button-row"><button className="button button-outline" onClick={() => void auth.logout().then(() => go("/"))}>ログアウト</button></div>
      {user.hasPassword && <Field label="退会する場合はパスワードを入力"><input type="password" autoComplete="current-password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)}/></Field>}
      <button className="text-link chat-close" onClick={() => { if (window.confirm("本当に退会しますか？ 元に戻せません。")) void run(() => deleteAccount(deletePassword), "退会しました。").then((ok) => { if (ok) { auth.setUser(null); go("/"); } }); }}>退会する</button>
    </div>
  </section>;
}

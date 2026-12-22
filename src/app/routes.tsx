// URL ごとに表示するページを決める。新しいページを足すときはここに1行追加します。
import type { ReactNode } from "react";
import type { Property } from "../domain/types";
import type { Marketplace } from "./useMarketplace";
import type { Auth } from "./useAuth";
import { LoginRequired } from "../components/LoginRequired";
import { LoginPage, ResetPasswordPage, SignupPage, VerifyEmailPage } from "../pages/auth/AuthPages";
import { MyPage } from "../pages/mypage/MyPage";
import { MyPropertyEdit } from "../pages/mypage/MyPropertyEdit";
import { STATUS_LABELS } from "../domain/constants";
import { HomePage } from "../pages/HomePage";
import { ListingsPage } from "../pages/ListingsPage";
import { DetailPage } from "../pages/DetailPage";
import { SubmitPage } from "../pages/submit/SubmitPage";
import { SubmitPreview } from "../pages/submit/SubmitPreview";
import { inScope, RENT_ONLY_MODE, SITE_TAGLINE } from "../domain/scope";
import { ContactPage } from "../pages/ContactPage";
import { FavoritesPage } from "../pages/FavoritesPage";
import { DiscoverPage } from "../pages/DiscoverPage";
import { GuidePage, ArticlesPage, FaqPage } from "../pages/GuidePages";
import { AdminPage } from "../pages/AdminPage";
import { LegalPage } from "../pages/LegalPage";
import { SimplePage } from "../pages/SimplePage";
import { ManagePage } from "../pages/ManagePage";
import { TalksPage } from "../pages/TalksPage";
import { ProfilePage } from "../pages/ProfilePage";
import { AreaPage } from "../pages/AreaPage";
import { areaFromPath } from "../domain/areas";

export type RouteContext = { path: string; search: string; go: (to: string) => void; toast: (message: string) => void; m: Marketplace; detail?: Property; auth: Auth };

/** タブに出すページ名（ホームは空＝サービス名と説明だけ）。 */
const ROUTE_TITLES: Record<string, string> = {
  "/discover": "家と出会う", "/listings": RENT_ONLY_MODE ? "貸家を探す" : "家・土地を探す", "/favorites": "気になる", "/talks": "トーク", "/mypage": "マイページ",
  "/submit": "物件を掲載する", "/login": "ログイン", "/signup": "会員登録", "/reset-password": "パスワードの再設定", "/verify-email": "メールアドレスの確認",
  "/buyers": RENT_ONLY_MODE ? "家を借りたい方へ" : "家・土地を探している方へ", "/owners": RENT_ONLY_MODE ? "家を貸したい方へ" : "売りたい・譲りたい方へ", "/faq": "よくある質問", "/contact": "お問い合わせ", "/articles": "読みもの",
  "/terms": "利用規約", "/privacy": "個人情報の取扱い", "/disclaimer": "免責事項", "/admin": "運営者エリア",
};
export function routeTitleOf(path: string): string {
  if (path.startsWith("/mypage/")) return "掲載の編集";
  if (path.startsWith("/manage/")) return "掲載の管理";
  return ROUTE_TITLES[path] ?? "";
}

/** /properties/:id の id を取り出す（該当しなければ undefined）。 */
export function propertyIdFromPath(path: string): string | undefined {
  const match = path.match(/^\/properties\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

export function renderRoute({ path, search, go, toast, m, detail, auth }: RouteContext): ReactNode {
  const { visible, listed, properties, favorites, toggleFavorite } = m;
  const gate = (purpose: string, need: "login" | "email" = "login") => <div className="wrap page-wrap narrow"><LoginRequired auth={auth} go={go} next={path + search} need={need} purpose={purpose}/></div>;
  if (path === "/") return <HomePage go={go} properties={visible} favorites={favorites} toggleFavorite={toggleFavorite}/>;
  if (path === "/discover") return <DiscoverPage go={go} properties={visible} favorites={favorites} toggleFavorite={toggleFavorite} skipped={m.skipped} setSkipped={m.setSkipped}/>;
  if (path === "/listings") return <ListingsPage go={go} search={search} properties={listed} favorites={favorites} toggleFavorite={toggleFavorite} savedSearches={m.savedSearches} setSavedSearches={m.setSavedSearches} toast={toast}/>;
  // 掲載休止中・成約済みは詳細を見られない（仕様書 v0.2 の 8-3・8-6）
  if (path.startsWith("/properties/") && detail && !inScope(detail))
    return <SimplePage go={go} title="この物件はいまは掲載していません" text={`現在は${SITE_TAGLINE}として、${RENT_ONLY_MODE ? "空き家の一戸建てを貸す掲載" : "売買・譲渡の物件"}だけを掲載しています。`}/>;
  if (path.startsWith("/properties/") && detail && (detail.summaryOnly || detail.status !== "public"))
    return <SimplePage go={go} title={`${detail.title}（${STATUS_LABELS[detail.status] ?? "公開終了"}）`} text={detail.status === "sold" ? "この物件は成約済みのため、詳細はご覧いただけません。" : "この物件は掲載休止中のため、詳細はご覧いただけません。掲載者が更新すると再び公開されます。"}/>;
  if (path.startsWith("/properties/")) return detail
    ? <DetailPage auth={auth} property={detail} go={go} properties={visible} favorite={favorites.includes(detail.id)} favorites={favorites} toggleFavorite={toggleFavorite} onInquiry={m.addInquiry} onReport={m.addReport} toast={toast} savedTalks={m.savedTalks} setSavedTalks={m.setSavedTalks}/>
    : <SimplePage go={go} title="物件が見つかりません" text="公開終了またはURLが変更された可能性があります。"/>;
  const area = path.startsWith("/area/") ? areaFromPath(path) : null;
  if (area) return <AreaPage key={path} prefecture={area.prefecture} municipality={area.municipality} properties={visible} go={go} favorites={favorites} toggleFavorite={toggleFavorite}/>;
  if (/^\/users\/[A-Za-z0-9_-]+$/.test(path)) return <ProfilePage key={path} id={path.slice("/users/".length)} go={go} properties={properties.filter(inScope)} favorites={favorites} toggleFavorite={toggleFavorite}/>;
  if (path === "/submit" && auth.ready && !auth.user) return <SubmitPreview go={go} next={path + search}/>;
  if (path === "/submit" && auth.user && !auth.user.emailVerified) return gate("物件の掲載", "email");
  if (path === "/submit") return <SubmitPage go={go} search={search} onSubmit={m.addProperty} onUploadImage={m.uploadImage} toast={toast}/>;
  if (path.startsWith("/manage/")) return <ManagePage id={decodeURIComponent(path.slice("/manage/".length))} properties={properties} updateProperty={m.updateProperty} onUploadImage={m.uploadImage} toast={toast}/>;
  if (path === "/talks") return <TalksPage go={go} auth={auth} search={search} properties={properties} savedTalks={m.savedTalks} setSavedTalks={m.setSavedTalks}/>;
  if (path === "/favorites") return <FavoritesPage go={go} properties={listed} favorites={favorites} toggleFavorite={toggleFavorite} searches={m.savedSearches} setSearches={m.setSavedSearches} recent={m.recent} skipped={m.skipped} setSkipped={m.setSkipped}/>;
  if (path === "/admin") return <AdminPage properties={properties} setProperties={m.setProperties} inquiries={m.inquiries} setInquiries={m.setInquiries} reports={m.reports} setReports={m.setReports} setFavorites={m.setFavorites} setSearches={m.setSavedSearches} setRecent={m.setRecent} toast={toast}/>;
  if (path === "/owners" || path === "/buyers") return <GuidePage go={go} owners={path === "/owners"}/>;
  if (path === "/articles") return <ArticlesPage go={go}/>;
  if (path === "/faq") return <FaqPage/>;
  if (path === "/contact" && auth.ready && !auth.user) return gate("運営者への問い合わせ");
  if (path === "/contact") return <ContactPage onSubmit={m.addInquiry}/>;
  if (path === "/login") return <LoginPage go={go} search={search} auth={auth}/>;
  if (path === "/signup") return <SignupPage go={go} search={search} auth={auth} favorites={favorites}/>;
  if (path === "/verify-email") return <VerifyEmailPage go={go} search={search} auth={auth}/>;
  if (path === "/reset-password") return <ResetPasswordPage go={go} search={search}/>;
  if (path === "/mypage") return <MyPage go={go} search={search} auth={auth} properties={properties} favorites={favorites} toast={toast}/>;
  if (path.startsWith("/mypage/properties/")) return <MyPropertyEdit id={decodeURIComponent(path.slice("/mypage/properties/".length))} go={go} auth={auth} onUploadImage={m.uploadImage} toast={toast}/>;
  if (path === "/terms" || path === "/privacy" || path === "/disclaimer") return <LegalPage kind={path}/>;
  return <SimplePage go={go} title="ページが見つかりません" text="お探しのページは移動したか、公開を終了しました。"/>;
}

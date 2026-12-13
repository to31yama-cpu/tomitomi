// URL ごとに表示するページを決める。新しいページを足すときはここに1行追加します。
import type { ReactNode } from "react";
import type { Property } from "../domain/types";
import type { Marketplace } from "./useMarketplace";
import { HomePage } from "../pages/HomePage";
import { ListingsPage } from "../pages/ListingsPage";
import { DetailPage } from "../pages/DetailPage";
import { SubmitPage } from "../pages/submit/SubmitPage";
import { WishPage, WishApplicationPage } from "../pages/WishPages";
import { ContactPage } from "../pages/ContactPage";
import { ComparePage } from "../pages/ComparePage";
import { FavoritesPage } from "../pages/FavoritesPage";
import { DiscoverPage } from "../pages/DiscoverPage";
import { GuidePage, ArticlesPage, FaqPage } from "../pages/GuidePages";
import { AdminPage } from "../pages/AdminPage";
import { LegalPage } from "../pages/LegalPage";
import { SimplePage } from "../pages/SimplePage";
import { ManagePage } from "../pages/ManagePage";

export type RouteContext = { path: string; search: string; go: (to: string) => void; toast: (message: string) => void; m: Marketplace; detail?: Property };

/** /properties/:id の id を取り出す（該当しなければ undefined）。 */
export function propertyIdFromPath(path: string): string | undefined {
  const match = path.match(/^\/properties\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

export function renderRoute({ path, search, go, toast, m, detail }: RouteContext): ReactNode {
  const { visible, properties, favorites, toggleFavorite, compare, toggleCompare } = m;
  if (path === "/") return <HomePage go={go} properties={visible} favorites={favorites} toggleFavorite={toggleFavorite}/>;
  if (path === "/discover") return <DiscoverPage go={go} properties={visible} favorites={favorites} toggleFavorite={toggleFavorite} skipped={m.skipped} setSkipped={m.setSkipped}/>;
  if (path === "/listings") return <ListingsPage go={go} search={search} properties={visible} favorites={favorites} toggleFavorite={toggleFavorite} savedSearches={m.savedSearches} setSavedSearches={m.setSavedSearches} toast={toast} compare={compare} toggleCompare={toggleCompare}/>;
  if (path.startsWith("/properties/")) return detail
    ? <DetailPage property={detail} go={go} properties={visible} favorite={favorites.includes(detail.id)} toggleFavorite={toggleFavorite} compare={compare} toggleCompare={toggleCompare} onInquiry={m.addInquiry} onReport={m.addReport} toast={toast}/>
    : <SimplePage go={go} title="物件が見つかりません" text="公開終了またはURLが変更された可能性があります。"/>;
  if (path === "/submit") return <SubmitPage go={go} onSubmit={m.addProperty} onUploadImage={m.uploadImage} toast={toast}/>;
  if (path.startsWith("/manage/")) return <ManagePage id={decodeURIComponent(path.slice("/manage/".length))} properties={properties} updateProperty={m.updateProperty} onUploadImage={m.uploadImage} toast={toast}/>;
  if (path === "/wish") return <WishPage onSubmit={m.addWish} toast={toast}/>;
  if (path === "/wish-application") return <WishApplicationPage onSubmit={m.addWish} toast={toast}/>;
  if (path === "/favorites") return <FavoritesPage go={go} properties={visible} favorites={favorites} toggleFavorite={toggleFavorite} searches={m.savedSearches} setSearches={m.setSavedSearches} recent={m.recent} skipped={m.skipped} setSkipped={m.setSkipped}/>;
  if (path === "/compare") return <ComparePage go={go} properties={properties} compare={compare} toggleCompare={toggleCompare} toast={toast}/>;
  if (path === "/admin") return <AdminPage properties={properties} setProperties={m.setProperties} inquiries={m.inquiries} setInquiries={m.setInquiries} wishes={m.wishes} setWishes={m.setWishes} reports={m.reports} setReports={m.setReports} setFavorites={m.setFavorites} setSearches={m.setSavedSearches} setRecent={m.setRecent} setCompare={m.setCompare} toast={toast}/>;
  if (path === "/owners" || path === "/buyers") return <GuidePage go={go} owners={path === "/owners"}/>;
  if (path === "/articles") return <ArticlesPage go={go}/>;
  if (path === "/faq") return <FaqPage/>;
  if (path === "/contact") return <ContactPage onSubmit={m.addInquiry}/>;
  if (path === "/terms" || path === "/privacy" || path === "/disclaimer") return <LegalPage kind={path}/>;
  return <SimplePage go={go} title="ページが見つかりません" text="お探しのページは移動したか、公開を終了しました。"/>;
}

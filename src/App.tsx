import { useEffect, useState } from "react";
import { makeId, now, persist, SAMPLE_PROPERTIES, type Inquiry, type Property, type Report, type Wish } from "./types";
import { loadCompare, loadFavorites, loadInquiries, loadProperties, loadRecent, loadReports, loadSearches, loadWishes } from "./storage";
import { Layout } from "./pages/Layout";
import { HomePage } from "./pages/HomePage";
import { ListingsPage } from "./pages/ListingsPage";
import { DetailPage } from "./pages/DetailPage";
import { SubmitWizard } from "./pages/SubmitWizard";
import { WishPage, WishApplicationPage } from "./pages/WishPages";
import { ContactPage, PropertyQuickInquiry } from "./pages/ContactPage";
import { ComparePage } from "./pages/ComparePage";
import { FavoritesPage } from "./pages/FavoritesPage";
import { GuidePage, ArticlesPage, FaqPage } from "./pages/GuidePages";
import { AdminPage } from "./pages/AdminPage";
import { LegalPage, SimplePage, ManagePage } from "./pages/LegalAndManage";
import { PageIntro } from "./ui";

const makeIndicators = (properties: Property[]) => [
  { label: "空き家等の住宅数（全国・試作サンプル）", value: "約900万戸", note: "架空の数値です。実在の統計とは関係ありません。" },
  { label: "空き家率（イメージ・試作サンプル）", value: "約14%", note: "架空の数値です。" },
  { label: "架空サンプル掲載数", value: properties.filter((p) => p.isSample).length + "件", note: "架空の物件情報です。実在の掲載件数とは関係ありません。" },
];

function App() {
  const [properties, setProperties] = useState<Property[]>(loadProperties);
  const [inquiries, setInquiries] = useState<Inquiry[]>(loadInquiries);
  const [wishes, setWishes] = useState<Wish[]>(loadWishes);
  const [reports, setReports] = useState<Report[]>(loadReports);
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);
  const [savedSearches, setSavedSearches] = useState<string[]>(loadSearches);
  const [recent, setRecent] = useState<string[]>(loadRecent);
  const [compare, setCompare] = useState<string[]>(loadCompare);
  const [route, setRoute] = useState(window.location.pathname + window.location.search);
  const [toast, setToast] = useState("");

  useEffect(() => { const fn = () => setRoute(window.location.pathname + window.location.search); window.addEventListener("popstate", fn); return () => window.removeEventListener("popstate", fn); }, []);
  useEffect(() => persist("ib-properties-v2", properties), [properties]);
  useEffect(() => persist("ib-inquiries-v2", inquiries), [inquiries]);
  useEffect(() => persist("ib-wishes-v2", wishes), [wishes]);
  useEffect(() => persist("ib-reports-v2", reports), [reports]);
  useEffect(() => persist("ib-favorites-v2", favorites), [favorites]);
  useEffect(() => persist("ib-searches-v2", savedSearches), [savedSearches]);
  useEffect(() => persist("ib-recent-v2", recent), [recent]);
  useEffect(() => persist("ib-compare-v2", compare), [compare]);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(""), 3000); return () => window.clearTimeout(timer); }, [toast]);

  const go = (to: string) => { window.history.pushState({}, "", to); setRoute(to); setToast(""); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const toggleFavorite = (id: string) => setFavorites((all) => all.includes(id) ? all.filter((x) => x !== id) : [id, ...all]);
  const toggleCompare = (id: string) => setCompare((all) => {
    if (all.includes(id)) return all.filter((x) => x !== id);
    if (all.length >= 3) { setToast("比較は最大3件までです。"); return all; }
    return [...all, id];
  });
  const visible = properties.filter((p) => p.status === "public");
  const indicators = makeIndicators(properties);
  const addProperty = (draft: Record<string, unknown>) => {
    const id = makeId(); const code = Math.random().toString(36).slice(2, 10).toUpperCase();
    const images = Array.isArray(draft.images) ? (draft.images as string[]).map((x) => String(x).trim()).filter(Boolean).slice(0, 6) : [];
    setProperties((all) => [{ ...(draft as unknown as Property), id, images, availability: "open", status: "pending", isSample: false, editCode: code, createdAt: now(), views: 0 }, ...all]);
    return { id, code };
  };
  const updateProperty = (id: string, code: string, data: Partial<Property>) => {
    const target = properties.find((p) => p.id === id);
    if (!target || target.editCode !== code) return false;
    setProperties((all) => all.map((p) => p.id === id ? { ...p, ...data, availability: data.availability ?? p.availability ?? "open", status: data.status === "withdrawn" ? "withdrawn" : "pending", editCode: code } : p));
    return true;
  };
  const addInquiry = (item: Omit<Inquiry, "id" | "status" | "createdAt">) => setInquiries((all) => [{ ...item, id: makeId(), status: "new", createdAt: now() }, ...all]);
  const addWish = (value: Omit<Wish, "id" | "createdAt" | "status">) => setWishes((all) => [{ ...value, id: makeId(), createdAt: now(), status: "new" }, ...all]);
  const addReport = (value: Omit<Report, "id" | "createdAt" | "handled">) => setReports((all) => [{ ...value, id: makeId(), createdAt: now(), handled: false }, ...all]);

  const path = route.split("?")[0];
  const search = route.includes("?") ? route.slice(route.indexOf("?")) : "";
  const match = path.match(/^\/properties\/([^/]+)$/);
  const detail = match ? visible.find((p) => p.id === decodeURIComponent(match[1])) : undefined;
  useEffect(() => {
    if (!detail) return;
    setRecent((all) => [detail.id, ...all.filter((x) => x !== detail.id)].slice(0, 12));
    setProperties((all) => all.map((p) => p.id === detail.id ? { ...p, views: p.views + 1 } : p));
  }, [detail?.id]);

  let content: React.ReactNode;
  if (path === "/") content = <HomePage go={go} properties={visible} favorites={favorites} toggleFavorite={toggleFavorite} indicators={indicators}/>;
  else if (path === "/listings") content = <ListingsPage go={go} search={search} properties={visible} favorites={favorites} toggleFavorite={toggleFavorite} savedSearches={savedSearches} setSavedSearches={setSavedSearches} toast={setToast} compare={compare} toggleCompare={toggleCompare}/>;
  else if (path.startsWith("/properties/")) content = detail
    ? <DetailPage property={detail} go={go} properties={visible} favorite={favorites.includes(detail.id)} toggleFavorite={toggleFavorite} compare={compare} toggleCompare={toggleCompare} onInquiry={addInquiry} onReport={addReport} toast={setToast}/>
    : <SimplePage go={go} title="物件が見つかりません" text="公開終了またはURLが変更された可能性があります。"/>;
  else if (path === "/submit") content = <div className="wrap page-wrap narrow"><div className="breadcrumb">ホーム　/　物件を掲載する</div><PageIntro kicker="FOR OWNERS" title="空き家情報を掲載する" text="段階式フォームで物件情報をご登録ください。運営者が内容を確認してから公開します。"/><SubmitWizard onSubmit={addProperty} toast={setToast}/></div>;
  else if (path.startsWith("/manage/")) content = <ManagePage id={decodeURIComponent(path.slice(7))} properties={properties} updateProperty={updateProperty} toast={setToast}/>;
  else if (path === "/wish") content = <WishPage onSubmit={addWish} toast={setToast}/>;
  else if (path === "/wish-application") content = <WishApplicationPage onSubmit={addWish} toast={setToast}/>;
  else if (path === "/favorites") content = <FavoritesPage go={go} properties={visible} favorites={favorites} toggleFavorite={toggleFavorite} searches={savedSearches} recent={recent}/>;
  else if (path === "/compare") content = <ComparePage go={go} properties={properties} compare={compare} toggleCompare={toggleCompare} toast={setToast}/>;
  else if (path === "/admin") content = <AdminPage properties={properties} setProperties={setProperties} inquiries={inquiries} setInquiries={setInquiries} wishes={wishes} setWishes={setWishes} reports={reports} setReports={setReports} setFavorites={setFavorites} setSearches={setSavedSearches} setRecent={setRecent} setCompare={setCompare} toast={setToast}/>;
  else if (path === "/owners" || path === "/buyers") content = <GuidePage go={go} owners={path === "/owners"}/>;
  else if (path === "/articles") content = <ArticlesPage go={go}/>;
  else if (path === "/faq") content = <FaqPage/>;
  else if (path === "/contact") content = <ContactPage onSubmit={addInquiry}/>;
  else if (path === "/terms" || path === "/privacy" || path === "/disclaimer") content = <LegalPage kind={path}/>;
  else content = <SimplePage go={go} title="ページが見つかりません" text="お探しのページは移動したか、公開を終了しました。"/>;
  return <Layout go={go}>{content}{toast && <div className="toast" role="status">{toast}</div>}</Layout>;
}

export default App;

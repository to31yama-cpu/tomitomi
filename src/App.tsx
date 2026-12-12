import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";

type Category = "free" | "bargain" | "paid-transfer";
type Status = "pending" | "public" | "hidden" | "withdrawn";
type Property = {
  id: string; title: string; prefecture: string; municipality: string; category: Category; price: number;
  propertyType: string; floorPlan: string; structure: string; builtYear: string; buildingArea: string; landArea: string;
  condition: string; occupancy: string; parking: string; utilities: string; access: string; repairs: string; notes: string;
  rights: string; disclosure: string; images: string[]; contactName: string; contactEmail: string; contactPhone: string;
  status: Status; isSample: boolean; editCode: string; createdAt: string; views: number;
};
type Inquiry = { id: string; propertyId: string; propertyTitle: string; name: string; email: string; phone: string; message: string; status: "new" | "in-progress" | "closed"; createdAt: string };
type Wish = { id: string; name: string; prefecture: string; municipality: string; category: string; budget: string; message: string; createdAt: string };
type Report = { id: string; propertyId: string; reason: string; message: string; createdAt: string };
type PropertyDraft = Omit<Property, "id" | "status" | "isSample" | "editCode" | "createdAt" | "views">;

const PREFECTURES = "北海道,青森県,岩手県,宮城県,秋田県,山形県,福島県,茨城県,栃木県,群馬県,埼玉県,千葉県,東京都,神奈川県,新潟県,富山県,石川県,福井県,山梨県,長野県,岐阜県,静岡県,愛知県,三重県,滋賀県,京都府,大阪府,兵庫県,奈良県,和歌山県,鳥取県,島根県,岡山県,広島県,山口県,徳島県,香川県,愛媛県,高知県,福岡県,佐賀県,長崎県,熊本県,大分県,宮崎県,鹿児島県,沖縄県".split(",");
const LEGAL = "この試作サービスは物件情報の掲載と問い合わせの取り次ぎのみを行います。運営者は宅地建物取引業者ではなく、媒介・代理・交渉・契約締結、権利確認、法的助言は行いません。";
const SAMPLE_TEXT = "掲載例は動作確認用の架空サンプルです。実在の物件・価格・条件ではありません。";
const CAT: Record<Category, string> = { free: "0円譲渡", bargain: "格安売買", "paid-transfer": "有償譲渡" };
const makeId = () => (globalThis.crypto && "randomUUID" in globalThis.crypto ? globalThis.crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
const now = () => new Date().toISOString();
const money = (n: number) => n === 0 ? "0円" : new Intl.NumberFormat("ja-JP").format(n) + "円";
function read<T>(key: string, fallback: T): T {
  try { const value = localStorage.getItem(key); return value === null ? fallback : JSON.parse(value) as T; } catch { return fallback; }
}
function persist(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage may be full */ } }
function sample(id: string, title: string, city: string, category: Category, price: number, floorPlan: string, landArea: string, createdAt: string, condition: string, notes: string): Property {
  return { id, title, prefecture: "茨城県", municipality: city, category, price, propertyType: "戸建て", floorPlan, structure: "木造", builtYear: "1980年頃", buildingArea: "86", landArea, condition, occupancy: "空き家", parking: "敷地内あり（サンプル）", utilities: "設備状況は現地確認が必要（サンプル）", access: "最寄り駅から車で約15分（サンプル）", repairs: "専門家による点検を推奨", notes, rights: "サンプル情報。権利関係は未確認です。", disclosure: "サンプル情報。現地・法令・災害リスクを確認してください。", images: [], contactName: "サンプル掲載者", contactEmail: "", contactPhone: "", status: "public", isSample: true, editCode: "", createdAt, views: 20 };
}
const SAMPLE_PROPERTIES: Property[] = [
  sample("sample-1", "里山の景色を楽しむ平屋", "笠間市", "free", 0, "4DK", "320", "2026-12-01T09:00:00.000Z", "長期空き家。水回りは要確認。", "菜園スペースあり。残置物の有無は現地でご確認ください。"),
  sample("sample-2", "駅と商店街に近い古民家", "常陸太田市", "bargain", 1800000, "5DK", "245", "2026-11-27T08:00:00.000Z", "内装に経年劣化あり", "商店街まで歩いて行ける立地を想定した掲載例です。"),
  sample("sample-3", "広い敷地の古家付き土地", "石岡市", "paid-transfer", 3500000, "6DK", "680", "2026-11-20T08:00:00.000Z", "建物の一部に傷みあり", "広さを活かす使い方を想定したサンプルです。"),
  sample("sample-4", "海辺の町の小さな家", "北茨城市", "free", 0, "3DK", "150", "2026-11-18T08:00:00.000Z", "室内清掃・一部補修が必要", "海沿いの暮らしをイメージした架空サンプルです。"),
  sample("sample-5", "里道の先にある小さな農家住宅", "桜川市", "bargain", 500000, "4K", "410", "2026-11-14T08:00:00.000Z", "長期間使用されていません", "道幅・接道・ライフラインを必ず確認する想定のサンプルです。"),
  sample("sample-6", "つくばの自然に囲まれた住宅", "つくば市", "paid-transfer", 6200000, "4LDK", "230", "2026-11-10T08:00:00.000Z", "入居前の点検を推奨", "郊外の暮らしをイメージした架空の掲載例です。")
];
function blankDraft(): PropertyDraft {
  return { title: "", prefecture: "茨城県", municipality: "", category: "free", price: 0, propertyType: "戸建て", floorPlan: "", structure: "", builtYear: "", buildingArea: "", landArea: "", condition: "", occupancy: "空き家", parking: "", utilities: "", access: "", repairs: "", notes: "", rights: "", disclosure: "", images: [], contactName: "", contactEmail: "", contactPhone: "" };
}

function Link({ to, go, children, className = "" }: { to: string; go: (to: string) => void; children: ReactNode; className?: string }) {
  return <a href={to} className={className} onClick={(e) => { if (!e.metaKey && !e.ctrlKey && e.button === 0) { e.preventDefault(); go(to); } }}>{children}</a>;
}
function Layout({ go, children }: { go: (to: string) => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <div className="site">
    <div className="sample-banner">試作版｜物件・掲載者・お問い合わせはすべて動作確認用です</div>
    <header className="header"><div className="header-inner">
      <Link go={go} to="/" className="brand"><span className="brand-mark">家</span><span><strong>いばらき空き家つなぎ</strong><small>AKIYA · NEXT CHAPTER</small></span></Link>
      <nav className="nav desktop-nav"><Link go={go} to="/listings">物件を探す</Link><Link go={go} to="/owners">譲りたい方へ</Link><Link go={go} to="/buyers">探している方へ</Link><Link go={go} to="/articles">読みもの</Link><Link go={go} to="/faq">よくある質問</Link><Link go={go} to="/submit" className="button button-dark button-small">物件を掲載する</Link></nav>
      <button className="menu-button" onClick={() => setOpen(!open)} aria-label="メニュー">{open ? "閉じる" : "メニュー"}</button>
    </div>{open && <nav className="mobile-nav"><Link go={go} to="/listings">物件を探す</Link><Link go={go} to="/owners">譲りたい方へ</Link><Link go={go} to="/buyers">探している方へ</Link><Link go={go} to="/wish">希望条件を登録</Link><Link go={go} to="/favorites">お気に入り</Link><Link go={go} to="/articles">読みもの</Link><Link go={go} to="/faq">よくある質問</Link><Link go={go} to="/submit">物件を掲載する</Link></nav>}</header>
    <main>{children}</main>
    <footer className="footer"><div className="wrap footer-grid"><div><div className="brand footer-brand"><span className="brand-mark">家</span><span><strong>いばらき空き家つなぎ</strong><small>AKIYA · NEXT CHAPTER</small></span></div><p className="footer-copy">{LEGAL}</p></div><div className="footer-links"><Link go={go} to="/listings">物件一覧</Link><Link go={go} to="/owners">譲りたい方へ</Link><Link go={go} to="/buyers">探している方へ</Link><Link go={go} to="/contact">お問い合わせ</Link><Link go={go} to="/terms">利用規約</Link><Link go={go} to="/disclaimer">免責事項</Link><Link go={go} to="/privacy">個人情報の取扱い</Link><Link go={go} to="/admin">運営者エリア</Link></div></div><div className="wrap footer-bottom">© 2026 いばらき空き家つなぎ · 試作版 <span>法的ページは仮文面です。本番運用前に専門家確認が必要です。</span></div></footer>
  </div>;
}
function LegalNotice({ small = false }: { small?: boolean }) { return <div className={"legal-note" + (small ? " legal-note-small" : "")}><strong>取引に関するご注意</strong><span>{LEGAL}</span></div>; }
function SampleNote() { return <div className="sample-note"><span>ⓘ</span>{SAMPLE_TEXT}</div>; }
function CategoryTag({ category }: { category: Category }) { return <span className={"tag tag-" + category}>{CAT[category]}</span>; }
function SectionTitle({ kicker, title, text }: { kicker: string; title: string; text?: string }) { return <div className="section-title"><div className="kicker">{kicker}</div><h2>{title}</h2>{text && <p>{text}</p>}</div>; }
function Field({ label, required, children, hint }: { label: string; required?: boolean; children: ReactNode; hint?: string }) { return <label className="field"><span className="field-label">{label}{required && <b>必須</b>}</span>{children}{hint && <small>{hint}</small>}</label>; }
function PageIntro({ kicker, title, text, children }: { kicker: string; title: string; text: string; children?: ReactNode }) { return <div className="page-intro"><div className="kicker">{kicker}</div><h1>{title}</h1><p>{text}</p>{children}</div>; }
function StatusBadge({ status }: { status: Status }) { const labels: Record<Status, string> = { pending: "確認待ち", public: "公開中", hidden: "非公開", withdrawn: "取下げ" }; return <span className={"status status-" + status}>{labels[status]}</span>; }
function Cover({ property, large = false }: { property: Property; large?: boolean }) {
  return <div className={"cover " + (property.category === "free" ? "cover-moss" : property.category === "bargain" ? "cover-clay" : "cover-blue") + (large ? " cover-large" : "")}>
    {property.images[0] ? <img src={property.images[0]} alt={property.title} onError={(e) => { e.currentTarget.style.display = "none"; }}/> : <div className="cover-art"><div className="sun"></div><div className="hill hill-one"></div><div className="hill hill-two"></div><div className="house-shape"><span></span></div><div className="cover-caption"><span>{property.prefecture} · {property.municipality}</span><b>{property.propertyType}</b></div></div>}
    {property.isSample && <span className="cover-sample">サンプル</span>}
  </div>;
}
function PropertyCard({ property, go, favorite, toggleFavorite }: { property: Property; go: (to: string) => void; favorite: boolean; toggleFavorite: (id: string) => void }) {
  return <article className="property-card"><button className="cover-button" onClick={() => go("/properties/" + property.id)} aria-label={property.title}><Cover property={property}/></button>
    <div className="property-body"><div className="card-top"><CategoryTag category={property.category}/><button className={"favorite " + (favorite ? "is-favorite" : "")} onClick={() => toggleFavorite(property.id)} aria-label={favorite ? "お気に入りを解除" : "お気に入りに追加"}>{favorite ? "♥" : "♡"}</button></div>
      <Link go={go} to={"/properties/" + property.id} className="property-title">{property.title}</Link><p className="location">{property.prefecture} {property.municipality}</p><p className="price">{money(property.price)}</p>
      <div className="fact-row"><span>{property.propertyType}</span>{property.floorPlan && <span>{property.floorPlan}</span>}{property.landArea && <span>土地 {property.landArea}㎡</span>}</div>
      <div className="card-footer"><span>{property.isSample ? "掲載例" : "掲載申請"}</span><Link go={go} to={"/properties/" + property.id}>詳細を見る　→</Link></div>
    </div>
  </article>;
}

function App() {
  const [properties, setProperties] = useState<Property[]>(() => read("ib-properties-v2", SAMPLE_PROPERTIES));
  const [inquiries, setInquiries] = useState<Inquiry[]>(() => read("ib-inquiries-v2", []));
  const [wishes, setWishes] = useState<Wish[]>(() => read("ib-wishes-v2", []));
  const [reports, setReports] = useState<Report[]>(() => read("ib-reports-v2", []));
  const [favorites, setFavorites] = useState<string[]>(() => read("ib-favorites-v2", []));
  const [savedSearches, setSavedSearches] = useState<string[]>(() => read("ib-searches-v2", []));
  const [recent, setRecent] = useState<string[]>(() => read("ib-recent-v2", []));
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
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(""), 3000); return () => window.clearTimeout(timer); }, [toast]);
  const go = (to: string) => { window.history.pushState({}, "", to); setRoute(to); setToast(""); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const toggleFavorite = (id: string) => setFavorites((all) => all.includes(id) ? all.filter((x) => x !== id) : [id, ...all]);
  const visible = properties.filter((p) => p.status === "public");
  const addProperty = (draft: PropertyDraft) => { const id = makeId(); const code = Math.random().toString(36).slice(2, 10).toUpperCase(); setProperties((all) => [{ ...draft, id, status: "pending", isSample: false, editCode: code, createdAt: now(), views: 0 }, ...all]); return { id, code }; };
  const updateProperty = (id: string, code: string, data: Partial<Property>) => {
    const target = properties.find((p) => p.id === id);
    if (!target || target.editCode !== code) return false;
    setProperties((all) => all.map((p) => p.id === id ? { ...p, ...data, status: p.status === "withdrawn" ? "pending" : data.status || p.status, editCode: code } : p));
    return true;
  };
  const addInquiry = (item: Omit<Inquiry, "id" | "status" | "createdAt">) => setInquiries((all) => [{ ...item, id: makeId(), status: "new", createdAt: now() }, ...all]);
  const path = route.split("?")[0];
  const search = route.includes("?") ? route.slice(route.indexOf("?")) : "";
  const match = path.match(/^\/properties\/([^/]+)$/);
  const detail = match ? properties.find((p) => p.id === decodeURIComponent(match[1])) : undefined;
  useEffect(() => {
    if (!detail) return;
    setRecent((all) => [detail.id, ...all.filter((x) => x !== detail.id)].slice(0, 12));
    setProperties((all) => all.map((p) => p.id === detail.id ? { ...p, views: p.views + 1 } : p));
  }, [detail?.id]);
  let content: ReactNode;
  if (path === "/") content = <HomePage go={go} properties={visible} favorites={favorites} toggleFavorite={toggleFavorite}/>;
  else if (path === "/listings") content = <ListingsPage go={go} search={search} properties={visible} favorites={favorites} toggleFavorite={toggleFavorite} savedSearches={savedSearches} setSavedSearches={setSavedSearches} toast={setToast}/>;
  else if (path.startsWith("/properties/")) content = detail ? <DetailPage property={detail} go={go} favorite={favorites.includes(detail.id)} toggleFavorite={toggleFavorite} onInquiry={(v) => addInquiry(v)} onReport={(r) => setReports((all) => [{ ...r, id: makeId(), createdAt: now() }, ...all])}/> : <SimplePage go={go} title="物件が見つかりません" text="公開終了またはURLが変更された可能性があります。"/>;
  else if (path === "/submit") content = <SubmitPage go={go} onSubmit={addProperty} toast={setToast}/>;
  else if (path.startsWith("/manage/")) content = <ManagePage id={decodeURIComponent(path.slice(7))} properties={properties} updateProperty={updateProperty} toast={setToast}/>;
  else if (path === "/wish") content = <WishPage onSubmit={(v) => setWishes((all) => [{ ...v, id: makeId(), createdAt: now() }, ...all])}/>;
  else if (path === "/favorites") content = <FavoritesPage go={go} properties={visible} favorites={favorites} toggleFavorite={toggleFavorite} searches={savedSearches} recent={recent}/>;
  else if (path === "/admin") content = <AdminPage properties={properties} setProperties={setProperties} inquiries={inquiries} setInquiries={setInquiries} wishes={wishes} reports={reports} toast={setToast}/>;
  else if (path === "/owners" || path === "/buyers") content = <GuidePage go={go} owners={path === "/owners"}/>;
  else if (path === "/articles") content = <ArticlesPage go={go}/>;
  else if (path === "/faq") content = <FaqPage/>;
  else if (path === "/contact") content = <ContactPage onSubmit={addInquiry}/>;
  else if (path === "/terms" || path === "/privacy" || path === "/disclaimer") content = <LegalPage kind={path}/>;
  else content = <SimplePage go={go} title="ページが見つかりません" text="お探しのページは移動したか、公開を終了しました。"/>;
  return <Layout go={go}>{content}{toast && <div className="toast" role="status">{toast}</div>}</Layout>;
}

function HomePage({ go, properties, favorites, toggleFavorite }: { go: (to: string) => void; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void }) {
  const [prefecture, setPrefecture] = useState("茨城県");
  const [category, setCategory] = useState("");
  const [keyword, setKeyword] = useState("");
  const search = (e: FormEvent) => { e.preventDefault(); const q = new URLSearchParams(); if (prefecture) q.set("prefecture", prefecture); if (category) q.set("category", category); if (keyword) q.set("keyword", keyword); go("/listings?" + q.toString()); };
  const latest = [...properties].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
  return <>
    <section className="hero"><div className="wrap hero-grid"><div className="hero-copy"><span className="eyebrow-pill">IBARAKI · VACANT HOME MARKETPLACE</span><h1>空き家に、<br/><em>次の物語</em>を。</h1><p>手放したい人と、活かしたい人をつなぐ。<br/>0円譲渡から格安売買まで、地域の空き家を探せる試作サイトです。</p><div className="hero-actions"><button className="button button-dark" onClick={() => go("/listings")}>物件を探す　→</button><button className="button button-outline" onClick={() => go("/submit")}>物件を掲載する</button></div><div className="hero-trust"><span>✓ 茨城県からスタート</span><span>✓ 全国47都道府県に対応</span><span>✓ サンプル掲載を明示</span></div></div><div className="hero-visual"><div className="hero-label">空き家を、地域の未来へ</div><div className="hero-landscape"><div className="hero-sun"></div><div className="hero-mountain"></div><div className="hero-mountain back"></div><div className="hero-house"><div className="roof"></div><div className="walls"><span></span><span></span><i></i></div></div><div className="hero-tree tree-left"></div><div className="hero-tree tree-right"></div></div><div className="hero-stamp"><strong>0円</strong><span>譲渡情報も</span></div></div></div>
      <div className="wrap search-wrap"><form className="search-panel" onSubmit={search}><div className="search-intro"><b>理想の一軒を探す</b><span>地域や条件から検索</span></div><label><span>都道府県</span><select value={prefecture} onChange={(e) => setPrefecture(e.target.value)}><option value="">全国から探す</option>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></label><label><span>掲載区分</span><select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">すべて</option><option value="free">0円譲渡</option><option value="bargain">格安売買</option><option value="paid-transfer">有償譲渡</option></select></label><label className="search-keyword"><span>キーワード</span><input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="市町村・間取りなど"/></label><button className="button button-dark search-button">検索する　→</button></form></div>
    </section>
    <section className="wrap stat-strip"><div><strong>{properties.length}</strong><span>掲載中の物件</span></div><div><strong>{properties.filter((p) => p.category === "free").length}</strong><span>0円譲渡</span></div><div><strong>47</strong><span>対応都道府県</span></div><div><strong>無料</strong><span>掲載料（試作）</span></div></section>
    <section className="wrap section-block"><div className="section-head"><SectionTitle kicker="FRESH LISTINGS" title="新着の空き家情報" text="掲載例はすべて動作確認用の架空サンプルです。"/><button className="text-link" onClick={() => go("/listings")}>物件をもっと見る　→</button></div><SampleNote/><div className="card-grid home-cards">{latest.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</div></section>
    <section className="category-band"><div className="wrap"><SectionTitle kicker="THREE WAYS TO FIND" title="条件に合わせて、3つの選択肢" text="価格だけではなく、物件の状態や取得後の費用も確認しながらご検討ください。"/><div className="category-grid"><button onClick={() => go("/listings?prefecture=茨城県&category=free")}><span className="category-icon">0</span><b>0円譲渡</b><small>譲渡代金のない物件</small><i>物件を見る →</i></button><button onClick={() => go("/listings?prefecture=茨城県&category=bargain")}><span className="category-icon">¥</span><b>格安売買</b><small>手頃な価格帯の物件</small><i>物件を見る →</i></button><button onClick={() => go("/listings?prefecture=茨城県&category=paid-transfer")}><span className="category-icon">↗</span><b>有償譲渡</b><small>費用負担等の条件がある物件</small><i>物件を見る →</i></button></div></div></section>
    <section className="wrap section-block split-callout"><div><div className="kicker">FOR HOME OWNERS</div><h2>使われていない不動産を<br/>次の使い手へ。</h2><p>まずは基本情報を入力。申請内容は運営者が確認してから公開します。所有者確認や書類確認は、本番運用の前に適切な方法を整えます。</p><button className="button button-dark" onClick={() => go("/submit")}>掲載を相談する　→</button></div><div className="steps-card"><div><span>01</span><b>物件情報を登録</b><small>写真・状態・希望条件を入力</small></div><div><span>02</span><b>運営者が内容を確認</b><small>試作管理画面で承認</small></div><div><span>03</span><b>公開して問い合わせ受付</b><small>連絡先は一般公開されません</small></div></div></section>
    <section className="faq-preview"><div className="wrap faq-preview-inner"><div><div className="kicker">START HERE</div><h2>初めての方へ</h2><p>0円物件のこと、手続き費用、掲載から問い合わせまでの流れをご案内します。</p><button className="button button-outline" onClick={() => go("/faq")}>よくある質問を見る　→</button></div><div className="preview-links"><button onClick={() => go("/owners")}><span>01</span>譲りたい方へ <b>↗</b></button><button onClick={() => go("/buyers")}><span>02</span>探している方へ <b>↗</b></button><button onClick={() => go("/articles")}><span>03</span>空き家の読みもの <b>↗</b></button></div></div></section>
    <section className="wrap notice-block"><LegalNotice/></section>
  </>;
}

function ListingsPage({ go, search, properties, favorites, toggleFavorite, savedSearches, setSavedSearches, toast }: { go: (to: string) => void; search: string; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void; savedSearches: string[]; setSavedSearches: (values: string[]) => void; toast: (value: string) => void }) {
  const params = new URLSearchParams(search);
  const [prefecture, setPrefecture] = useState(params.get("prefecture") ?? "茨城県");
  const [municipality, setMunicipality] = useState(params.get("municipality") ?? "");
  const [category, setCategory] = useState(params.get("category") ?? "");
  const [type, setType] = useState("");
  const [keyword, setKeyword] = useState(params.get("keyword") ?? "");
  const [maxPrice, setMaxPrice] = useState("");
  const [minLand, setMinLand] = useState("");
  const [sort, setSort] = useState("newest");
  const filterKey = new URLSearchParams({ prefecture, municipality, category, type, keyword, maxPrice, minLand, sort }).toString();
  const filtered = useMemo(() => {
    const words = keyword.trim().toLocaleLowerCase();
    return properties.filter((p) => (!prefecture || p.prefecture === prefecture) && (!municipality || p.municipality.includes(municipality)) && (!category || p.category === category) && (!type || p.propertyType.includes(type)) && (!words || [p.title, p.municipality, p.floorPlan, p.condition, p.notes].join(" ").toLocaleLowerCase().includes(words)) && (!maxPrice || p.price <= Number(maxPrice)) && (!minLand || Number(p.landArea || 0) >= Number(minLand))).sort((a, b) => sort === "price-asc" ? a.price - b.price : sort === "price-desc" ? b.price - a.price : b.createdAt.localeCompare(a.createdAt));
  }, [properties, prefecture, municipality, category, type, keyword, maxPrice, minLand, sort]);
  const saveSearch = () => { if (savedSearches.includes(filterKey)) { toast("この検索条件は保存済みです。"); return; } setSavedSearches([filterKey, ...savedSearches].slice(0, 12)); toast("検索条件を保存しました。"); };
  return <div className="wrap page-wrap"><div className="breadcrumb"><button onClick={() => go("/")}>ホーム</button>　/　物件を探す</div><div className="page-heading"><div><div className="kicker">PROPERTY SEARCH</div><h1>全国の空き家情報</h1><p>初期表示は茨城県です。都道府県を切り替えて全国の掲載例を探せます。</p></div><Link go={go} to="/submit" className="button button-dark">物件を掲載する　→</Link></div><SampleNote/>
    <div className="listing-layout"><aside className="filter-panel"><div className="filter-heading"><b>絞り込み検索</b><button onClick={() => { setPrefecture(""); setMunicipality(""); setCategory(""); setType(""); setKeyword(""); setMaxPrice(""); setMinLand(""); }}>リセット</button></div>
      <Field label="都道府県"><select value={prefecture} onChange={(e) => setPrefecture(e.target.value)}><option value="">全国</option>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field><Field label="市町村"><input value={municipality} onChange={(e) => setMunicipality(e.target.value)} placeholder="例：笠間市"/></Field><Field label="掲載区分"><select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">すべて</option><option value="free">0円譲渡</option><option value="bargain">格安売買</option><option value="paid-transfer">有償譲渡</option></select></Field><Field label="物件種別"><select value={type} onChange={(e) => setType(e.target.value)}><option value="">すべて</option><option>戸建て</option><option>土地</option><option>店舗</option><option>その他</option></select></Field><Field label="キーワード"><input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="間取り・特徴など"/></Field><Field label="価格上限（円）"><input type="number" min="0" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="上限なし"/></Field><Field label="土地面積（㎡）"><input type="number" min="0" value={minLand} onChange={(e) => setMinLand(e.target.value)} placeholder="以上"/></Field><button className="button button-outline button-full" onClick={saveSearch}>☆ この条件を保存</button><div className="filter-legal">物件情報は掲載者による申告内容です。価格以外に税金・登記・修繕などの費用が発生する場合があります。</div></aside>
      <div className="results"><div className="results-top"><b>{filtered.length}件</b><label>並び順 <select value={sort} onChange={(e) => setSort(e.target.value)}><option value="newest">新着順</option><option value="price-asc">価格が安い順</option><option value="price-desc">価格が高い順</option></select></label></div>{filtered.length ? <div className="card-grid">{filtered.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state"><span>⌕</span><h2>条件に合う物件がありません</h2><p>条件を広げて、もう一度お試しください。</p></div>}</div></div>
  </div>;
}

function DetailPage({ property, go, favorite, toggleFavorite, onInquiry, onReport }: { property: Property; go: (to: string) => void; favorite: boolean; toggleFavorite: (id: string) => void; onInquiry: (item: Omit<Inquiry, "id" | "status" | "createdAt">) => void; onReport: (report: Omit<Report, "id" | "createdAt">) => void }) {
  const [sent, setSent] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportSent, setReportSent] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "", consent: false });
  const [report, setReport] = useState({ reason: "情報が古い", message: "" });
  const submit = (e: FormEvent) => { e.preventDefault(); if (!form.name.trim() || (!form.email.trim() && !form.phone.trim()) || !form.message.trim() || !form.consent) return; onInquiry({ propertyId: property.id, propertyTitle: property.title, name: form.name, email: form.email, phone: form.phone, message: form.message }); setSent(true); };
  return <div className="wrap page-wrap"><div className="breadcrumb"><button onClick={() => go("/")}>ホーム</button>　/　<button onClick={() => go("/listings")}>物件一覧</button>　/　{property.prefecture} {property.municipality}</div>
    <div className="detail-head"><div><CategoryTag category={property.category}/><h1>{property.title}</h1><p>{property.prefecture} {property.municipality}</p></div><button className={"button " + (favorite ? "button-saved" : "button-outline")} onClick={() => toggleFavorite(property.id)}>{favorite ? "♥ お気に入り済み" : "♡ お気に入りに追加"}</button></div>{property.isSample && <SampleNote/>}
    <div className="detail-grid"><div><Cover property={property} large/><div className="detail-price"><span>希望条件</span><strong>{money(property.price)}</strong><small>譲渡代金・価格以外に手続きや修繕の費用がかかる場合があります。</small></div>
      <section className="detail-card"><h2>物件の基本情報</h2><div className="info-grid"><Info label="所在地" value={property.prefecture + " " + property.municipality + "（詳細住所は非公開）"}/><Info label="物件種別" value={property.propertyType}/><Info label="間取り" value={property.floorPlan}/><Info label="構造" value={property.structure}/><Info label="築年" value={property.builtYear ? property.builtYear + "頃" : ""}/><Info label="建物面積" value={property.buildingArea ? property.buildingArea + "㎡" : ""}/><Info label="土地面積" value={property.landArea ? property.landArea + "㎡" : ""}/><Info label="居住状況" value={property.occupancy}/></div></section>
      <section className="detail-card"><h2>物件について</h2><p className="detail-description">{property.condition || "状態の詳細は掲載者へお問い合わせください。"}</p>{property.notes && <p className="detail-description">{property.notes}</p>}<div className="info-grid extra-info"><Info label="駐車場" value={property.parking}/><Info label="設備" value={property.utilities}/><Info label="交通・アクセス" value={property.access}/><Info label="修繕の目安" value={property.repairs}/></div>{property.rights && <Info label="権利に関する情報" value={property.rights} />}{property.disclosure && <Info label="告知事項" value={property.disclosure} />}</section>
      <div className="approx-location"><div className="map-drawing"><div className="map-road road-a"></div><div className="map-road road-b"></div><div className="map-park">緑地</div><span className="map-pin">●</span><small>地図イメージ</small></div><div><b>所在地の表示について</b><p>詳細住所は安全・プライバシーのため掲載していません。地図は試作のイメージで正確な位置を示すものではありません。</p></div></div><LegalNotice small/>
      <div className="report-row"><span>掲載情報に不備を見つけましたか？</span><button className="text-link" onClick={() => setReportOpen(!reportOpen)}>掲載内容を報告</button></div>
      {reportOpen && (reportSent ? <div className="success-box">報告を受け付けました。運営者が確認します。</div> : <form className="detail-card report-form" onSubmit={(e) => { e.preventDefault(); onReport({ propertyId: property.id, ...report }); setReportSent(true); }}><h3>掲載内容の報告</h3><Field label="報告理由"><select value={report.reason} onChange={(e) => setReport({ ...report, reason: e.target.value })}><option>情報が古い</option><option>内容に誤りがある</option><option>不適切な掲載</option><option>その他</option></select></Field><Field label="補足"><textarea value={report.message} onChange={(e) => setReport({ ...report, message: e.target.value })} rows={3}/></Field><button className="button button-outline">報告する</button></form>)}
    </div><aside className="inquiry-card"><div className="inquiry-sticky"><span className="kicker">ASK ABOUT THIS HOME</span><h2>掲載者に問い合わせ</h2><p>連絡先は一般公開しません。この試作ではフォーム内容をブラウザー内に保存し、実際には送信しません。</p>{sent ? <div className="success-box"><b>受け付けました</b><br/>試作データとして保存されました。</div> : <form onSubmit={submit}><Field label="お名前" required><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></Field><Field label="メールアドレス"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}/></Field><Field label="電話番号"><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}/></Field><Field label="お問い合わせ内容" required><textarea required rows={4} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="物件について聞きたいこと"/></Field><label className="consent"><input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })}/><span>入力情報を問い合わせの取り次ぎに利用することに同意します。</span></label><button className="button button-dark button-full" disabled={!form.consent}>お問い合わせを送る　→</button></form>}<div className="privacy-note">実際の条件は当事者間で確認してください。</div></div></aside></div></div>;
}
function Info({ label, value }: { label: string; value: string }) { return <div className="info-item"><small>{label}</small><b>{value || "記載なし"}</b></div>; }

function ListingFields({ initial, onSave, submitText }: { initial?: Partial<Property>; onSave: (value: PropertyDraft) => void; submitText: string }) {
  const [form, setForm] = useState<PropertyDraft>({ ...blankDraft(), ...initial });
  const [error, setError] = useState("");
  const put = (key: keyof PropertyDraft, value: string | string[] | number) => setForm((old) => ({ ...old, [key]: value }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.municipality.trim() || !form.contactName.trim() || !form.contactPhone.trim() || !form.condition.trim()) { setError("必須項目を入力してください。"); return; }
    if (form.category === "free") form.price = 0;
    if (Number(form.price) < 0 || !Number.isFinite(Number(form.price))) { setError("価格を確認してください。"); return; }
    setError("");
    onSave({ ...form, price: Number(form.price), images: Array.isArray(form.images) ? form.images : String(form.images).split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 6) });
  };
  return <form className="form-card" onSubmit={submit}>
    {error && <div className="error-box" role="alert">{error}</div>}
    <FormSection title="物件の基本情報" subtitle="掲載内容は運営者の確認後に公開されます。">
      <div className="form-grid"><Field label="タイトル" required><input maxLength={120} value={form.title} onChange={(e) => put("title", e.target.value)} placeholder="例：庭付き平屋、駅まで徒歩圏"/></Field><Field label="物件の種類" required><select value={form.propertyType} onChange={(e) => put("propertyType", e.target.value)}><option>戸建て</option><option>土地</option><option>戸建て・土地</option><option>店舗</option><option>倉庫</option><option>その他</option></select></Field><Field label="都道府県" required><select value={form.prefecture} onChange={(e) => put("prefecture", e.target.value)}>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field><Field label="市町村" required><input value={form.municipality} onChange={(e) => put("municipality", e.target.value)} placeholder="例：笠間市"/></Field><Field label="掲載区分" required><select value={form.category} onChange={(e) => { const c = e.target.value as Category; put("category", c); if (c === "free") put("price", 0); }}>{Object.entries(CAT).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field><Field label="希望価格・譲渡代金（円）" required><input type="number" min="0" value={form.price} disabled={form.category === "free"} onChange={(e) => put("price", Number(e.target.value))}/></Field><Field label="間取り"><input value={form.floorPlan} onChange={(e) => put("floorPlan", e.target.value)} placeholder="例：4DK"/></Field><Field label="構造"><input value={form.structure} onChange={(e) => put("structure", e.target.value)} placeholder="例：木造2階建て"/></Field><Field label="築年"><input value={form.builtYear} onChange={(e) => put("builtYear", e.target.value)} placeholder="例：1980年頃"/></Field><Field label="建物面積（㎡）"><input type="number" min="0" value={form.buildingArea} onChange={(e) => put("buildingArea", e.target.value)}/></Field><Field label="土地面積（㎡）"><input type="number" min="0" value={form.landArea} onChange={(e) => put("landArea", e.target.value)}/></Field><Field label="居住状況"><select value={form.occupancy} onChange={(e) => put("occupancy", e.target.value)}><option>空き家</option><option>居住中</option><option>賃貸中</option><option>その他</option></select></Field><div className="span-two"><Field label="建物・土地の状態" required><textarea rows={4} maxLength={3000} value={form.condition} onChange={(e) => put("condition", e.target.value)} placeholder="傷み、残置物、利用状況など。未確認事項も明記してください。"/></Field></div><div className="span-two"><Field label="写真URL（1行に1つ、最大6件）"><textarea rows={3} value={form.images.join("\n")} onChange={(e) => put("images", e.target.value.split("\n"))} placeholder="https://example.com/photo.jpg"/></Field></div></div>
    </FormSection>
    <FormSection title="暮らし・引き渡しの情報"><div className="form-grid"><Field label="駐車場"><input value={form.parking} onChange={(e) => put("parking", e.target.value)}/></Field><Field label="設備・ライフライン"><input value={form.utilities} onChange={(e) => put("utilities", e.target.value)}/></Field><Field label="交通・アクセス"><input value={form.access} onChange={(e) => put("access", e.target.value)}/></Field><Field label="修繕の目安"><input value={form.repairs} onChange={(e) => put("repairs", e.target.value)}/></Field><div className="span-two"><Field label="その他の条件"><textarea rows={3} value={form.notes} onChange={(e) => put("notes", e.target.value)}/></Field></div><Field label="権利に関する情報"><textarea rows={3} value={form.rights} onChange={(e) => put("rights", e.target.value)}/></Field><Field label="告知事項"><textarea rows={3} value={form.disclosure} onChange={(e) => put("disclosure", e.target.value)}/></Field></div></FormSection>
    <FormSection title="掲載者の連絡先（非公開）" subtitle="試作版ではブラウザー内に保存されます。実際の連絡には利用されません。"><div className="form-grid"><Field label="お名前・団体名" required><input value={form.contactName} onChange={(e) => put("contactName", e.target.value)}/></Field><Field label="電話番号" required><input type="tel" value={form.contactPhone} onChange={(e) => put("contactPhone", e.target.value)}/></Field><Field label="メールアドレス"><input type="email" value={form.contactEmail} onChange={(e) => put("contactEmail", e.target.value)}/></Field><div className="span-two"><label className="consent"><input type="checkbox" required/><span>掲載内容が正確であること、権利関係や条件を確認していることを確認しました。運営者が媒介・代理・交渉・契約締結を行わないことに同意します。</span></label></div></div></FormSection>
    <SampleNote/><div className="form-submit"><button className="button button-dark">{submitText}　→</button><p>申請後に掲載者用編集コードを表示します。必ず安全な場所に控えてください。</p></div>
  </form>;
}
function FormSection({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) { return <section className="form-section"><div className="form-section-head"><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{children}</section>; }
function SubmitPage({ go, onSubmit, toast }: { go: (to: string) => void; onSubmit: (value: PropertyDraft) => { id: string; code: string }; toast: (value: string) => void }) {
  const [done, setDone] = useState<{ id: string; code: string } | null>(null);
  return <div className="wrap page-wrap narrow"><div className="breadcrumb">ホーム　/　物件を掲載する</div><PageIntro kicker="FOR OWNERS" title="空き家情報を掲載する" text="物件情報をご登録ください。運営者が内容を確認してから公開します。"><LegalNotice small/></PageIntro>{done ? <div className="form-card success-page"><div className="success-icon">✓</div><h2>掲載申請を受け付けました</h2><p>物件は確認待ちとして登録されました。試作環境では運営者が管理画面から公開できます。</p><div className="edit-code"><small>掲載者用 編集コード（再表示できません）</small><strong>{done.code}</strong><span>このコードで掲載内容を修正できます。安全な場所に保管してください。</span></div><div className="button-row"><button className="button button-dark" onClick={() => go("/manage/" + done.id)}>掲載内容を管理する　→</button><button className="button button-outline" onClick={() => { navigator.clipboard?.writeText(done.code); toast("編集コードをコピーしました。"); }}>コードをコピー</button></div></div> : <ListingFields submitText="掲載申請を送る" onSave={(data) => setDone(onSubmit(data))}/>}</div>;
}
function ManagePage({ id, properties, updateProperty, toast }: { id: string; properties: Property[]; updateProperty: (id: string, code: string, data: Partial<Property>) => boolean; toast: (value: string) => void }) {
  const property = properties.find((p) => p.id === id);
  const [code, setCode] = useState("");
  const [verified, setVerified] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  if (!property) return <div className="wrap page-wrap narrow"><PageIntro kicker="OWNER PAGE" title="掲載内容の管理" text="物件が見つかりません。"/></div>;
  return <div className="wrap page-wrap narrow"><div className="breadcrumb">ホーム　/　掲載内容の管理</div><PageIntro kicker="OWNER CONTROL" title="掲載内容の管理" text="申請時に表示された編集コードで本人確認を行います。コードはこのブラウザーに保存しません。"><LegalNotice small/></PageIntro>{!verified ? <form className="form-card owner-code-form" onSubmit={(e) => { e.preventDefault(); if (code.toUpperCase() === property.editCode) { setVerified(true); setError(""); } else setError("編集コードが一致しません。"); }}><Field label="掲載者用 編集コード" required><input type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off"/></Field>{error && <div className="error-box">{error}</div>}<p className="muted">物件タイトル：{property.title}</p><button className="button button-dark">コードを確認する　→</button></form> : <><div className="status-line">現在の状態：<StatusBadge status={property.status}/></div>{saved && <div className="success-box">変更を保存しました。公開前の内容は運営者の確認待ちです。</div>}<ListingFields key={property.id + "-edit"} initial={property} submitText="変更を保存する" onSave={(data) => { const ok = updateProperty(property.id, code.toUpperCase(), data); setSaved(ok); if (!ok) setError("編集コードを確認できませんでした。"); }}/><div className="withdraw-box"><b>掲載を取り下げる</b><p>掲載中の物件を非公開にします。あとから編集コードを使って再申請できます。</p><button className="button button-outline" onClick={() => { if (updateProperty(property.id, code.toUpperCase(), { status: "withdrawn" })) { setSaved(false); toast("物件を非公開にしました。"); } }}>掲載を取り下げる</button></div></>}</div>;
}

function WishPage({ onSubmit }: { onSubmit: (value: Omit<Wish, "id" | "createdAt">) => void }) {
  const [done, setDone] = useState(false);
  const [f, setF] = useState({ name: "", prefecture: "茨城県", municipality: "", category: "どれでも", budget: "", message: "", consent: false });
  return <div className="wrap page-wrap narrow"><div className="breadcrumb">ホーム　/　希望条件の登録</div><PageIntro kicker="FINDERS" title="希望条件を登録する" text="探している地域や物件の条件を登録できます。試作版ではブラウザー内に保存されます。"/>{done ? <div className="form-card success-page"><div className="success-icon">✓</div><h2>希望条件を受け付けました</h2><p>登録内容はこのブラウザーの試作データに保存されています。</p></div> : <form className="form-card" onSubmit={(e) => { e.preventDefault(); if (!f.name || !f.consent) return; const { consent, ...value } = f; onSubmit(value); setDone(true); }}><div className="form-grid"><Field label="お名前・ニックネーム" required><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })}/></Field><Field label="希望エリア"><select value={f.prefecture} onChange={(e) => setF({ ...f, prefecture: e.target.value })}>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></Field><Field label="希望市町村"><input value={f.municipality} onChange={(e) => setF({ ...f, municipality: e.target.value })}/></Field><Field label="希望する掲載区分"><select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option>どれでも</option><option>0円譲渡</option><option>格安売買</option><option>有償譲渡</option></select></Field><Field label="予算の目安"><input value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} placeholder="例：300万円まで"/></Field><div className="span-two"><Field label="希望条件"><textarea rows={4} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="間取り、使い方、時期など"/></Field></div><div className="span-two"><label className="consent"><input type="checkbox" required checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })}/><span>試作版の保存方法を確認し、入力情報の利用に同意します。</span></label></div></div><button className="button button-dark">希望条件を登録　→</button></form>}</div>;
}

function FavoritesPage({ go, properties, favorites, toggleFavorite, searches, recent }: { go: (to: string) => void; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void; searches: string[]; recent: string[] }) {
  const favRows = properties.filter((p) => favorites.includes(p.id));
  const recentRows = properties.filter((p) => recent.includes(p.id));
  return <div className="wrap page-wrap"><div className="breadcrumb">ホーム　/　お気に入り</div><PageIntro kicker="YOUR SHORTLIST" title="お気に入りと閲覧履歴" text="お気に入り、最近見た物件、保存した検索条件はこのブラウザーに保存されます。"/><section className="shortlist-section"><SectionTitle kicker="SAVED HOMES" title="お気に入り"/>{favRows.length ? <div className="card-grid">{favRows.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state compact-empty">お気に入りはまだありません。物件カードのハートから保存できます。</div>}</section><section className="shortlist-section"><SectionTitle kicker="RECENTLY VIEWED" title="最近見た物件"/>{recentRows.length ? <div className="card-grid">{recentRows.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</div> : <div className="empty-state compact-empty">閲覧履歴はありません。</div>}</section><section className="shortlist-section"><SectionTitle kicker="SAVED SEARCHES" title="保存した検索条件"/>{searches.length ? <div className="saved-searches">{searches.map((key, i) => <button key={key} onClick={() => go("/listings?" + key)}>保存した条件 {i + 1}<span>この条件で探す　→</span></button>)}</div> : <div className="empty-state compact-empty">物件一覧で条件を保存すると、ここから再検索できます。</div>}</section></div>;
}

function GuidePage({ go, owners }: { go: (to: string) => void; owners: boolean }) {
  const steps = owners ? [["01", "物件情報を登録", "所在地は市町村まで、建物状態や希望条件を入力します。"], ["02", "運営者が内容を確認", "権利関係や必要資料を整理してください。試作では確認書類の提出は受け付けません。"], ["03", "確認後に掲載", "内容確認後に公開する想定です。問い合わせ先は一般公開しません。"]] : [["01", "エリア・条件を検索", "都道府県、物件種別、価格、土地面積などから探します。"], ["02", "詳細と費用を確認", "掲載内容を読み、現地・権利・法令・修繕費を自分で確認します。"], ["03", "掲載者へ問い合わせ", "フォームで関心を伝えます。契約条件や手続きは当事者が専門家へ確認します。"]];
  return <div className="wrap page-wrap narrow"><div className="breadcrumb">ホーム　/　{owners ? "譲りたい方へ" : "探している方へ"}</div><PageIntro kicker={owners ? "FOR HOME OWNERS" : "FOR FINDERS"} title={owners ? "物件を譲りたい方へ" : "空き家を探している方へ"} text={owners ? "使っていない空き家や土地を、次の使い手に伝えるための試作サービスです。" : "無償譲渡・格安売買・有償譲渡の物件情報を、エリアや条件から探せます。"}/><SampleNote/><div className="guide-steps">{steps.map((s) => <div key={s[0]}><span>{s[0]}</span><h2>{s[1]}</h2><p>{s[2]}</p></div>)}</div><LegalNotice/><div className="guide-warning"><h2>ご利用前に</h2><p>0円の譲渡でも登記費用・税金・残置物処分・修繕等の費用がかかる場合があります。運営者は取引の媒介・代理・交渉・契約締結を行いません。利用者ご自身で現地と条件を確認し、必要に応じて宅建業者、司法書士、税理士、自治体等へご相談ください。</p></div><button className="button button-dark" onClick={() => go(owners ? "/submit" : "/listings")}>{owners ? "物件情報を登録する　→" : "物件一覧を探す　→"}</button></div>;
}
function ArticlesPage({ go }: { go: (to: string) => void }) {
  const articles = [["0円物件でも確認したい費用", "譲渡代金が0円でも、登記・税金・片付け・修繕などの費用が発生する場合があります。"], ["現地確認のチェックポイント", "接道、雨漏り、傾き、水回り、境界、災害リスクなど、専門家にも相談しながら確認しましょう。"], ["空き家を手放す前に整理すること", "所有者、相続、共有名義、賃貸借、残置物などを整理し、必要書類を確認します。"]];
  return <div className="wrap page-wrap"><div className="breadcrumb">ホーム　/　読みもの</div><PageIntro kicker="KNOWLEDGE" title="空き家と地域の読みもの" text="利用者が判断するときに役立つテーマの記事例です。法律・税務などは専門家へご確認ください。"/><div className="article-grid">{articles.map((item, i) => <article className="article-card" key={item[0]}><span>GUIDE 0{i + 1}</span><h2>{item[0]}</h2><p>{item[1]}</p><button onClick={() => go("/faq")}>関連する質問を見る　→</button></article>)}</div><div className="guide-warning"><h2>参考情報について</h2><p>ここに表示される記事は試作データです。個別の取引判断、法律・税務の助言として利用しないでください。</p></div></div>;
}
function FaqPage() {
  const items = [["0円物件とは何ですか？", "譲渡代金を0円とする希望条件で掲載された物件です。税金、登記費用、修繕費、残置物処分などが0円になるわけではありません。"], ["掲載物件は実在しますか？", "現在表示されている物件カードはすべて動作確認用の架空サンプルです。現実の物件情報ではありません。"], ["物件を掲載するには？", "掲載フォームから基本情報を登録します。本番では本人確認・権利確認・資料提出の方法を整え、運営者確認後に公開する想定です。"], ["問い合わせや掲載申請は送信されますか？", "いいえ。この試作版ではすべてブラウザー内に保存され、メール等で外部送信されません。"], ["0円なら費用はかかりませんか？", "譲渡代金が0円でも、登記、税金、測量、解体、修繕、残置物処分などが必要となる場合があります。"], ["運営者が契約を手伝いますか？", "試作の想定では情報掲載と問い合わせの取り次ぎのみです。運営者は宅建業者ではなく、媒介、代理、交渉、契約締結は行いません。"], ["利用者の情報はどこに保存されますか？", "試作では現在のブラウザーのlocalStorageに保存されます。公開用サーバーや他の端末とは同期されません。"]];
  return <div className="wrap page-wrap narrow"><div className="breadcrumb">ホーム　/　よくある質問</div><PageIntro kicker="HELP CENTER" title="よくある質問" text="試作版の使い方と、掲載物件を確認する際の注意点をまとめました。"/><SampleNote/><div className="faq-list">{items.map((item, i) => <details key={item[0]} open={i === 0}><summary><span>Q</span>{item[0]}</summary><p>{item[1]}</p></details>)}</div><div className="guide-warning"><h2>法的ページについて</h2><p>利用規約・免責・個人情報の取扱いは仮文面です。本番運用前に、事業モデルと個人情報の保存・提供方法を含めて専門家確認が必要です。</p></div></div>;
}
function ContactPage({ onSubmit }: { onSubmit: (value: Omit<Inquiry, "id" | "status" | "createdAt">) => void }) {
  const [sent, setSent] = useState(false);
  const [f, setF] = useState({ name: "", email: "", phone: "", message: "", consent: false });
  return <div className="wrap page-wrap narrow"><div className="breadcrumb">ホーム　/　お問い合わせ</div><PageIntro kicker="CONTACT" title="お問い合わせ" text="サービスに関する連絡用の試作フォームです。"/>{sent ? <div className="form-card success-page"><div className="success-icon">✓</div><h2>お問い合わせを受け付けました</h2><p>試作データとして保存されています。実際の送信は行われません。</p></div> : <form className="form-card" onSubmit={(e) => { e.preventDefault(); if (!f.name || (!f.email && !f.phone) || !f.message || !f.consent) return; onSubmit({ propertyId: "", propertyTitle: "サービスへのお問い合わせ", name: f.name, email: f.email, phone: f.phone, message: f.message }); setSent(true); }}><div className="form-grid"><Field label="お名前" required><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })}/></Field><Field label="メールアドレス"><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })}/></Field><Field label="電話番号"><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })}/></Field><div className="span-two"><Field label="お問い合わせ内容" required><textarea required rows={5} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })}/></Field></div><div className="span-two"><label className="consent"><input type="checkbox" required checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })}/><span>試作版の保存方法を確認し、入力情報の利用に同意します。</span></label></div></div><LegalNotice small/><button className="button button-dark">送信する　→</button><p className="tiny muted">この試作フォームは外部送信されません。</p></form>}</div>;
}

function AdminPage({ properties, setProperties, inquiries, setInquiries, wishes, reports, toast }: { properties: Property[]; setProperties: (fn: (items: Property[]) => Property[]) => void; inquiries: Inquiry[]; setInquiries: (fn: (items: Inquiry[]) => Inquiry[]) => void; wishes: Wish[]; reports: Report[]; toast: (value: string) => void }) {
  const [code, setCode] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [tab, setTab] = useState("properties");
  const [filter, setFilter] = useState("all");
  if (!authenticated) return <div className="wrap page-wrap narrow"><div className="breadcrumb">ホーム　/　運営者エリア</div><PageIntro kicker="DEMO ADMIN" title="運営者エリア" text="掲載申請と問い合わせを確認するためのローカル試作画面です。"/><div className="form-card admin-login"><div className="demo-warning"><b>試作専用の管理コード</b><span>DEMO-ADMIN</span><small>画面上に表示されるため、本番用の認証として使えません。</small></div><Field label="管理コード" required><input type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off"/></Field><button className="button button-dark" onClick={() => code === "DEMO-ADMIN" ? setAuthenticated(true) : toast("管理コードが違います。")}>ログイン　→</button></div></div>;
  const rows = filter === "all" ? properties : properties.filter((p) => p.status === filter);
  return <div className="wrap page-wrap"><div className="breadcrumb">ホーム　/　運営者エリア</div><div className="page-heading"><div><div className="kicker">LOCAL DEMO ADMIN</div><h1>運営管理</h1><p>この画面の操作は現在のブラウザーにだけ保存されます。本番用の認証ではありません。</p></div><span className="status status-pending">デモモード</span></div>
    <div className="admin-metrics"><div><small>掲載申請</small><b>{properties.filter((p) => p.status === "pending").length}</b></div><div><small>公開中</small><b>{properties.filter((p) => p.status === "public").length}</b></div><div><small>問い合わせ</small><b>{inquiries.length}</b></div><div><small>掲載報告</small><b>{reports.length}</b></div><div><small>希望条件</small><b>{wishes.length}</b></div></div>
    <div className="admin-tabs"><button className={tab === "properties" ? "active" : ""} onClick={() => setTab("properties")}>物件</button><button className={tab === "inquiries" ? "active" : ""} onClick={() => setTab("inquiries")}>問い合わせ</button><button className={tab === "reports" ? "active" : ""} onClick={() => setTab("reports")}>掲載報告</button><button className={tab === "wishes" ? "active" : ""} onClick={() => setTab("wishes")}>希望条件</button></div>
    {tab === "properties" && <section className="admin-panel"><div className="admin-panel-head"><h2>掲載物件の確認</h2><select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">すべて</option><option value="pending">確認待ち</option><option value="public">公開中</option><option value="hidden">非公開</option><option value="withdrawn">取下げ</option></select></div><div className="admin-list">{rows.map((p) => <article key={p.id} className="admin-row"><Cover property={p}/><div className="admin-row-main"><div className="admin-row-title"><b>{p.title}</b><StatusBadge status={p.status}/></div><span>{p.prefecture} {p.municipality} · {CAT[p.category]} · {money(p.price)}</span><small>{p.isSample ? "架空サンプル" : "掲載者 " + p.contactName} · {new Date(p.createdAt).toLocaleDateString("ja-JP")}</small><div className="admin-actions"><button disabled={p.isSample} onClick={() => { setProperties((all) => all.map((x) => x.id === p.id ? { ...x, status: "public" } : x)); toast("掲載を承認しました。"); }}>承認して公開</button><button disabled={p.isSample} onClick={() => { setProperties((all) => all.map((x) => x.id === p.id ? { ...x, status: "hidden" } : x)); toast("物件を非公開にしました。"); }}>非公開</button><button disabled={p.isSample} onClick={() => { setProperties((all) => all.filter((x) => x.id !== p.id)); toast("物件を削除しました。"); }}>削除</button></div></div></article>)}</div></section>}
    {tab === "inquiries" && <section className="admin-panel"><h2>問い合わせ</h2>{inquiries.length ? <div className="table-wrap"><table><thead><tr><th>受信日</th><th>物件・件名</th><th>お名前</th><th>連絡先</th><th>内容</th><th>対応状況</th></tr></thead><tbody>{inquiries.map((i) => <tr key={i.id}><td>{new Date(i.createdAt).toLocaleDateString("ja-JP")}</td><td>{i.propertyTitle}</td><td>{i.name}</td><td>{i.email}<br/>{i.phone}</td><td>{i.message}</td><td><select value={i.status} onChange={(e) => setInquiries((all) => all.map((x) => x.id === i.id ? { ...x, status: e.target.value as Inquiry["status"] } : x))}><option value="new">未対応</option><option value="in-progress">対応中</option><option value="closed">対応済み</option></select></td></tr>)}</tbody></table></div> : <div className="empty-state compact-empty">問い合わせはありません。</div>}</section>}
    {tab === "reports" && <section className="admin-panel"><h2>掲載報告</h2>{reports.length ? <div className="admin-list">{reports.map((r) => <article className="admin-row report-row-admin" key={r.id}><div><b>{properties.find((p) => p.id === r.propertyId)?.title || "削除済み物件"}</b><p>{r.reason} · {r.message || "補足なし"}</p><small>{new Date(r.createdAt).toLocaleString("ja-JP")}</small></div><button onClick={() => toast("確認済みとして扱います。")}>確認済み</button></article>)}</div> : <div className="empty-state compact-empty">掲載報告はありません。</div>}</section>}
    {tab === "wishes" && <section className="admin-panel"><h2>希望条件の登録</h2>{wishes.length ? <div className="table-wrap"><table><thead><tr><th>登録日</th><th>名前</th><th>エリア</th><th>掲載区分</th><th>予算</th><th>条件</th></tr></thead><tbody>{wishes.map((w) => <tr key={w.id}><td>{new Date(w.createdAt).toLocaleDateString("ja-JP")}</td><td>{w.name}</td><td>{w.prefecture} {w.municipality}</td><td>{w.category}</td><td>{w.budget}</td><td>{w.message}</td></tr>)}</tbody></table></div> : <div className="empty-state compact-empty">希望条件はありません。</div>}</section>}
  </div>;
}

function LegalPage({ kind }: { kind: string }) {
  const page = kind === "/terms" ? { title: "利用規約", intro: "本規約は、いばらき空き家つなぎの試作サービスの利用条件を定めます。", blocks: [["サービス内容", "本サービスは、空き家・土地の情報掲載と問い合わせの取り次ぎを行う試作です。"], ["当事者間の取引", "運営者は宅地建物取引業者ではなく、媒介・代理・交渉・契約締結を行いません。掲載情報や権利・現地の状態を保証しません。"], ["利用者の責任", "掲載者は適法かつ正確な情報の提供に努め、検討者は現地・権利・法令・費用を確認してください。"]] } : kind === "/privacy" ? { title: "個人情報の取扱い", intro: "このページは試作サービス用の方針案です。", blocks: [["取得する情報", "掲載・希望登録・お問い合わせフォームに入力されたお名前、連絡先、メッセージ等を想定しています。"], ["利用目的", "掲載確認、問い合わせの取り次ぎ、サービスの動作確認を想定しています。"], ["保存・管理", "現状はブラウザー内だけに保存され、外部送信はありません。本番では保存期間、管理方法、委託先、開示・削除の手続きを定めます。"]] } : { title: "免責事項", intro: "本サービスは企画・動作確認を目的とした試作版です。", blocks: [["情報の正確性", "掲載情報は架空サンプルまたは入力内容です。正確性、完全性、最新性を保証しません。"], ["取引・専門的判断", "運営者は取引の媒介、代理、交渉、契約締結、権利確認、法的・税務的助言を行いません。"], ["試作の制限", "実際の取引判断や個人情報の入力に使用しないでください。本番運用の前に専門家による確認が必要です。"]] };
  return <div className="wrap page-wrap narrow"><PageIntro kicker="INFORMATION" title={page.title} text={page.intro}/><div className="demo-warning legal-warning"><b>暫定文面</b><span>試作版の仮ページです。本番運用前に専門家による確認・修正が必要です。</span></div><div className="legal-content">{page.blocks.map((b) => <section key={b[0]}><h2>{b[0]}</h2><p>{b[1]}</p></section>)}</div><LegalNotice/></div>;
}
function SimplePage({ go, title, text }: { go: (to: string) => void; title: string; text: string }) { return <div className="wrap page-wrap narrow empty-page"><div className="empty-state"><span>⌂</span><h1>{title}</h1><p>{text}</p><button className="button button-dark" onClick={() => go("/")}>トップページへ　→</button></div></div>; }

export default App;


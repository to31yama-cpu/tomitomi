// 掲載者の公開プロフィール（/users/:id）：プロフィールと、その人が掲載している物件の一覧。
import { LuExternalLink } from "react-icons/lu";
import { useEffect, useMemo, useState } from "react";
import { Badges } from "../components/LoginRequired";
import { PropertyRow } from "../components/PropertyCard";
import { Breadcrumbs } from "../components/ui";
import { CAT } from "../domain/constants";
import type { ProfileLink, Property, PublicProfile } from "../domain/types";
import { getPublicProfile, reportProfileLink } from "../lib/api";
import { LinkIcon } from "../components/LinkIcon";
import linkDefinitions from "../domain/profileLinks.json";
import { setPageTitle } from "../lib/pageTitle";
import { isSampleProfileId, sampleProfile } from "../domain/sampleProfiles";

const PAGE_SIZE = 30;
const BIO_PREVIEW = 140;
type Tab = "all" | "active" | "closed";
type Sort = "new" | "cheap" | "expensive";

const postedAt = (p: Property) => p.publishedAt || p.createdAt || "";
const sinceText = (ym: string) => { const [y, m] = ym.split("-"); return y && m ? `${y}年${Number(m)}月` : ""; };

export function ProfilePage({ id, go, properties, favorites, toggleFavorite }: { id: string; go: (to: string) => void; properties: Property[]; favorites: string[]; toggleFavorite: (id: string) => void }) {
  const [data, setData] = useState<PublicProfile | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<Sort>("new");
  const [page, setPage] = useState(1);
  const [bioOpen, setBioOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    setData(null); setError("");
    // サンプル物件の架空掲載者は、手元のデータで表示する（API のない環境でも見られる）
    if (isSampleProfileId(id)) { setData(sampleProfile(id, properties)); return; }
    getPublicProfile(id).then((result) => { if (alive) setData(result); }).catch((reason) => { if (alive) setError(reason instanceof Error ? reason.message : "読み込めませんでした。"); });
    return () => { alive = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => data ? setPageTitle(`${data.profile.name}さんのプロフィール | おうち掲示板`) : undefined, [data]);

  const groups = useMemo(() => {
    const listings = data?.listings || [];
    return { all: listings, active: listings.filter((p) => p.status === "public" && !p.summaryOnly), closed: listings.filter((p) => p.status !== "public" || p.summaryOnly) };
  }, [data]);
  const current = groups[tab];
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of current) counts.set(p.category, (counts.get(p.category) || 0) + 1);
    return [...counts.entries()];
  }, [current]);
  const rows = useMemo(() => {
    const list = category ? current.filter((p) => p.category === category) : [...current];
    if (sort === "new") list.sort((a, b) => postedAt(b).localeCompare(postedAt(a)));
    else list.sort((a, b) => sort === "cheap" ? (a.price || 0) - (b.price || 0) : (b.price || 0) - (a.price || 0));
    return list;
  }, [current, category, sort]);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const switchTab = (next: Tab) => { setTab(next); setCategory(""); setPage(1); };

  if (error) return <div className="wrap page-wrap narrow"><div className="empty-state"><h1>プロフィールが見つかりません</h1><p>{error}</p><button className="button button-dark" onClick={() => go("/listings")}>物件一覧へ</button></div></div>;
  if (!data) return <div className="wrap page-wrap narrow"><p className="muted">読み込んでいます…</p></div>;

  const { profile, stats } = data;
  const longBio = profile.bio.length > BIO_PREVIEW;
  const bio = longBio && !bioOpen ? profile.bio.slice(0, BIO_PREVIEW) + "…" : profile.bio;
  const facts: [string, string][] = [
    ["立場", profile.business ? "不動産会社・事業者" : "個人"],
    ...(profile.companyName ? [["会社名", profile.companyName] as [string, string]] : []),
    ...(profile.licenseNumber ? [["宅建業免許", profile.licenseNumber] as [string, string]] : []),
    ...(profile.area ? [["活動地域", profile.area] as [string, string]] : []),
    ...(profile.since ? [["登録", sinceText(profile.since)] as [string, string]] : []),
  ];

  return <div className="wrap page-wrap profile-page">
    <Breadcrumbs go={go} items={[{ label: "ホーム", to: "/" }, { label: "物件一覧", to: "/listings" }, { label: `${profile.name}さんのプロフィール` }]}/>
    <section className="profile-head">
      <div className={"profile-avatar" + (profile.business ? " is-business" : "")} aria-hidden="true">{[...profile.name][0] || "?"}</div>
      <div className="profile-who">
        <h1>{profile.name}</h1>
        <Badges badges={profile.badges}/>
        <dl className="profile-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </div>
      <ul className="profile-stats">
        <li><b>{stats.active}</b><span>掲載中</span></li>
        <li><b>{stats.sold}</b><span>成約</span></li>
        <li>{stats.reply ? <><b>{stats.reply.within24h}<small>%</small></b><span>24時間以内に返信</span></> : <><b className="is-empty">—</b><span>返信の早さ（集計中）</span></>}</li>
      </ul>
      {profile.bio && <div className="profile-bio">
        <h2>自己紹介</h2>
        <p>{bio}</p>
        {longBio && <button className="text-link" onClick={() => setBioOpen(!bioOpen)} aria-expanded={bioOpen}>{bioOpen ? "閉じる" : "もっと見る"}</button>}
      </div>}
      {(data.links || []).length > 0 && <ProfileLinks profileId={profile.id} links={data.links || []} sample={isSampleProfileId(id)}/>}
      <p className="profile-note">問い合わせは、各物件のページの「トークで問い合わせる」からどうぞ。連絡先の交換はトークの中で、必要になってから行えます。</p>
    </section>

    <div className="method-tabs profile-tabs" role="tablist">
      <button role="tab" aria-selected={tab === "all"} className={tab === "all" ? "is-current" : ""} onClick={() => switchTab("all")}>すべての物件（{groups.all.length}）</button>
      <button role="tab" aria-selected={tab === "active"} className={tab === "active" ? "is-current" : ""} onClick={() => switchTab("active")}>掲載中の物件（{groups.active.length}）</button>
      <button role="tab" aria-selected={tab === "closed"} className={tab === "closed" ? "is-current" : ""} onClick={() => switchTab("closed")}>成約・休止（{groups.closed.length}）</button>
    </div>
    {current.length > 0 && <div className="profile-tools">
      {categories.length > 1 && <div className="profile-cats">
        <button className={"chip" + (!category ? " is-on" : "")} onClick={() => { setCategory(""); setPage(1); }}>すべて {current.length}</button>
        {categories.map(([value, count]) => <button key={value} className={"chip" + (category === value ? " is-on" : "")} onClick={() => { setCategory(value); setPage(1); }}>{CAT[value as keyof typeof CAT] || value} {count}</button>)}
      </div>}
      <label className="profile-sort">並び順<select value={sort} onChange={(e) => { setSort(e.target.value as Sort); setPage(1); }}><option value="new">新しい順</option><option value="cheap">安い順</option><option value="expensive">高い順</option></select></label>
    </div>}
    {rows.length === 0
      ? <div className="empty-state compact-empty"><p>{tab === "closed" ? "成約済み・休止中の物件はありません。" : "いま掲載中の物件はありません。"}</p></div>
      : <>
        <p className="muted small">全{rows.length}件中 {(currentPage - 1) * PAGE_SIZE + 1}〜{Math.min(currentPage * PAGE_SIZE, rows.length)}件</p>
        <ul className="board-list">{pageRows.map((p) => <PropertyRow key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</ul>
        {totalPages > 1 && <nav className="pagination" aria-label="この掲載者の物件のページ"><span>{currentPage} / {totalPages}ページ</span><button className="button button-outline" disabled={currentPage <= 1} onClick={() => { setPage(currentPage - 1); window.scrollTo({ top: 0 }); }}>前へ</button><button className="button button-outline" disabled={currentPage >= totalPages} onClick={() => { setPage(currentPage + 1); window.scrollTo({ top: 0 }); }}>次へ</button></nav>}
      </>}
  </div>;
}

/** 公式サイト・SNS（事業者が登録したもの）。別タブで開き、リンク先の情報は渡さない。 */
function ProfileLinks({ profileId, links, sample }: { profileId: string; links: ProfileLink[]; sample: boolean }) {
  const [reported, setReported] = useState<string[]>([]);
  const label = (platform: string) => linkDefinitions.platforms.find((p) => p.id === platform)?.label || "リンク";
  const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
  const report = async (link: ProfileLink) => {
    if (sample) { setReported([...reported, link.id]); return; }
    try { await reportProfileLink(profileId, link.id, "不適切な外部リンク"); setReported([...reported, link.id]); } catch { /* 通報できなかったときは何もしない */ }
  };
  return <div className="profile-links">
    <h2>公式サイト・SNS</h2>
    <ul>{links.map((link) => <li key={link.id}>
      <a href={link.url} target="_blank" rel="noopener noreferrer nofollow ugc"><LinkIcon platform={link.platform}/><span><b>{link.displayName || label(link.platform)}</b><small>{label(link.platform)} ・ {host(link.url)}</small></span><LuExternalLink className="icon" aria-hidden="true"/></a>
      <button type="button" className="profile-link-report" disabled={reported.includes(link.id)} onClick={() => void report(link)}>{reported.includes(link.id) ? "通報しました" : "通報"}</button>
    </li>)}</ul>
    <small className="muted">外部サイトの内容は、おうち掲示板では確認していません。</small>
  </div>;
}

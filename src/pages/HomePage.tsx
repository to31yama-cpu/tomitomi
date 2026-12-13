import { useState } from "react";
import { LEGAL, PREFECTURES } from "../types";
import { LegalNotice, Link, SectionTitle } from "../ui";
import { PropertyCard } from "./PropertyCard";

export function HomePage({ go, properties, favorites, toggleFavorite, indicators }: {
  go: (to: string) => void; properties: import("../types").Property[]; favorites: string[]; toggleFavorite: (id: string) => void;
  indicators: { label: string; value: string; note: string }[];
}) {
  const [prefecture, setPrefecture] = useState("茨城県");
  const [category, setCategory] = useState("");
  const [keyword, setKeyword] = useState("");
  const search = (e: React.FormEvent) => { e.preventDefault(); const q = new URLSearchParams(); if (prefecture) q.set("prefecture", prefecture); if (category) q.set("category", category); if (keyword) q.set("keyword", keyword); go("/listings?" + q.toString()); };
  const latest = [...properties].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
  const areaCounts = Array.from(properties.reduce((areas, property) => {
    const key = `${property.prefecture}:${property.municipality}`;
    const area = areas.get(key) ?? { prefecture: property.prefecture, municipality: property.municipality, count: 0 };
    area.count += 1;
    areas.set(key, area);
    return areas;
  }, new Map<string, { prefecture: string; municipality: string; count: number }>()).values())
    .sort((a, b) => Number(b.prefecture === "茨城県") - Number(a.prefecture === "茨城県") || b.count - a.count || a.municipality.localeCompare(b.municipality, "ja"))
    .slice(0, 12);
  return <>
    <section className="hero"><div className="wrap hero-grid">
      <div className="hero-copy"><span className="eyebrow-pill">IBARAKI START · 全国へ</span><h1>家との<br/><em>新しい出会い</em>を。</h1><p>写真を眺めて、心が動いた家に「気になる」。<br/>空き家探しを、もっと気軽な体験に。</p><div className="hero-actions"><button className="button button-dark" onClick={() => go("/discover")}>家と出会う　♡</button><button className="button button-outline" onClick={() => go("/listings")}>条件でじっくり探す</button></div><div className="hero-trust"><span>茨城県からスタート</span><span>見るだけでもOK</span><span>掲載例はサンプルと明示</span></div></div>
      <div className="hero-visual"><div className="hero-label">空き家を、地域の未来へ</div><div className="hero-landscape"><div className="hero-sun"></div><div className="hero-mountain"></div><div className="hero-mountain back"></div><div className="hero-house"><div className="roof"></div><div className="walls"><span></span><span></span><i></i></div></div><div className="hero-tree tree-left"></div><div className="hero-tree tree-right"></div></div><div className="hero-stamp"><strong>0円</strong><span>譲渡情報も</span></div></div>
    </div>
      <div className="wrap search-wrap"><form className="search-panel" onSubmit={search}><div className="search-intro"><b>気になる家を探そう</b><span>エリアや条件から検索</span></div><label><span>都道府県</span><select value={prefecture} onChange={(e) => setPrefecture(e.target.value)}><option value="">全国から探す</option>{PREFECTURES.map((p) => <option key={p}>{p}</option>)}</select></label><label><span>譲渡のかたち</span><select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">すべて</option><option value="free">0円譲渡</option><option value="bargain">格安売買</option><option value="paid-transfer">有償譲渡</option><option value="paid-takeover">有償引取り</option></select></label><label className="search-keyword"><span>キーワード</span><input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="市町村・間取りなど"/></label><button className="button button-dark search-button">検索する　→</button></form></div>
    </section>
    <section className="wrap stat-strip"><div><strong>{properties.length}</strong><span>掲載中の物件</span></div><div><strong>{properties.filter((p) => p.category === "free").length}</strong><span>0円譲渡</span></div><div><strong>47</strong><span>対応都道府県</span></div><div><strong>無料</strong><span>掲載料（試作）</span></div></section>
    <section className="wrap section-block">
      <div className="section-head"><SectionTitle kicker="FRESH FINDS" title="新しく出会える家" text="写真を見ながら、暮らしや使い方を想像してみよう。掲載例は動作確認用の架空サンプルです。"/><button className="text-link" onClick={() => go("/listings")}>もっと見る　→</button></div>
      <SampleNote/>
      <div className="card-grid home-cards">{latest.map((p) => <PropertyCard key={p.id} property={p} go={go} favorite={favorites.includes(p.id)} toggleFavorite={toggleFavorite}/>)}</div>
    </section>
    <section className="wrap section-block indicator-section">
      <SectionTitle kicker="INDICATORS" title="空き家に関する指標（試作サンプル）" text="掲載されている数値は試作用の架空データです。実在の統計・自治体連携とは関係ありません。"/>
      <div className="indicator-grid">{indicators.map((i) => <div key={i.label} className="indicator-card"><b>{i.value}</b><span>{i.label}</span><small>{i.note}</small></div>)}</div>
    </section>
    <section className="category-band"><div className="wrap"><SectionTitle kicker="WAYS TO MEET" title="家との出会い方いろいろ" text="0円から、所有者が費用を負担する条件まで。金額の向きと内容を確認してね。"/><div className="category-grid"><button onClick={() => go("/listings?prefecture=茨城県&category=free")}><span className="category-icon">0</span><b>0円譲渡</b><small>譲渡代金なし</small><i>家を見てみる →</i></button><button onClick={() => go("/listings?prefecture=茨城県&category=bargain")}><span className="category-icon">¥</span><b>格安売買</b><small>手頃な価格帯</small><i>家を見てみる →</i></button><button onClick={() => go("/listings?prefecture=茨城県&category=paid-transfer")}><span className="category-icon">↗</span><b>有償譲渡</b><small>譲渡代金あり</small><i>家を見てみる →</i></button><button onClick={() => go("/listings?prefecture=茨城県&category=paid-takeover")}><span className="category-icon">♡</span><b>有償引取り</b><small>所有者が費用を負担</small><i>家を見てみる →</i></button></div></div></section>
    <section className="wrap section-block area-section">
      <div className="section-head"><SectionTitle kicker="BROWSE BY AREA" title="地域から探す" text="掲載情報のある市町村に絞り込めます。茨城県のエリアを先に表示しています。"/><button className="text-link" onClick={() => go("/listings?prefecture=茨城県")}>茨城県の物件をすべて見る　→</button></div>
      <p className="area-note">サンプル掲載を含む試作データの地域です。実在の募集状況を示すものではありません。</p>
      {areaCounts.length ? <div className="area-quick-links">{areaCounts.map((area) => <button key={`${area.prefecture}:${area.municipality}`} onClick={() => { const q = new URLSearchParams({ prefecture: area.prefecture, municipality: area.municipality }); go("/listings?" + q.toString()); }}><span>{area.municipality}</span><small>{area.prefecture} · {area.count}件</small></button>)}</div> : <div className="empty-state compact-empty">公開中の掲載例があると、地域別リンクが表示されます。</div>}
    </section>
    <section className="wrap section-block split-callout">
      <div><div className="kicker">FOR HOME OWNERS</div><h2>使われていない不動産を<br/>次の使い手へ。</h2><p>まずは基本情報を入力。申請内容は運営者が確認してから公開します。所有者確認や書類確認は、本番運用の前に適切な方法を整えます。</p><button className="button button-dark" onClick={() => go("/submit")}>掲載を相談する　→</button></div>
      <div className="steps-card"><div><span>01</span><b>物件情報を登録</b><small>写真・状態・希望条件を入力</small></div><div><span>02</span><b>運営者が内容を確認</b><small>試作管理画面で承認</small></div><div><span>03</span><b>公開後、問い合わせフォームを表示</b><small>送信内容は管理画面で確認（メール通知なし）</small></div></div>
    </section>
    <section className="wrap section-block split-callout">
      <div><div className="kicker">FOR FINDERS</div><h2>気になる一軒を、<br/>じっくり探せる。</h2><p>エリアや価格、面積、現況から絞り込み、最大3件の比較もできます。気になる物件はお気に入りに保存しながら検討できます。</p><button className="button button-dark" onClick={() => go("/listings")}>物件を探す　→</button></div>
      <div className="steps-card"><div><span>01</span><b>エリアと条件で検索</b><small>47都道府県・価格・面積など</small></div><div><span>02</span><b>詳細を確認・比較</b><small>写真・権利・税額の目安もチェック</small></div><div><span>03</span><b>問い合わせ・希望申込</b><small>試作サーバーに保存し運営者が確認</small></div></div>
    </section>
    <section className="faq-preview"><div className="wrap faq-preview-inner">
      <div><div className="kicker">START HERE</div><h2>初めての方へ</h2><p>0円物件のこと、手続き費用、掲載から問い合わせまでの流れをご案内します。</p><button className="button button-outline" onClick={() => go("/faq")}>よくある質問を見る　→</button></div>
      <div className="preview-links"><button onClick={() => go("/owners")}><span>01</span>譲りたい方へ <b>↗</b></button><button onClick={() => go("/buyers")}><span>02</span>探している方へ <b>↗</b></button><button onClick={() => go("/articles")}><span>03</span>空き家の読みもの <b>↗</b></button></div>
    </div></section>
    <section className="wrap notice-block"><LegalNotice/></section>
  </>;
}

function SampleNote() { return <div className="sample-note"><span>ⓘ</span>掲載例は動作確認用の架空サンプルです。実在の物件・価格・条件ではありません。</div>; }


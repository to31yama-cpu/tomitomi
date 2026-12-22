// サンプル物件の架空の掲載者。サーバー（API）がない環境でも、物件→掲載者プロフィールの流れを試せるようにする。
import { RENT_ONLY_MODE } from "./scope";
import type { OwnerLink, Property, PublicProfile } from "./types";

type SamplePoster = OwnerLink & { badges: string[]; area: string; since: string; bio: string; companyName: string; properties: string[]; replyRate: number | null; links?: { id: string; platform: string; url: string; displayName: string }[] };

const POSTERS: SamplePoster[] = [
  { id: "sample-a", name: "さとやまの家守り", business: false, badges: ["メール確認済み", "本人確認済み"], area: "茨城県", since: "2025-04", companyName: "", replyRate: 92,
    bio: "笠間・北茨城あたりで、親族から引き継いだ空き家を中心に掲載しています（架空のサンプルです）。\n古い家ばかりですが、畑や庭つきの物件が多いです。内見は土日なら案内できます。片付けが済んでいない家もあるので、気になる点はトークで遠慮なく聞いてください。",
    properties: ["sample-1", "sample-4", "sample-5", "sample-9", "sample-10", "sample-22", "sample-24", "sample-28"] },
  { id: "sample-b", name: "ひだまり住まい相談室", business: true, badges: ["メール確認済み", "宅建業者確認済み"], area: "東京都", since: "2025-09", companyName: "ひだまり住まい相談室（架空）", replyRate: 100,
    bio: "初期費用をおさえた賃貸を全国から集めて掲載しています（架空の事業者です）。敷金・礼金0や家具付きのお部屋が中心です。",
    properties: ["sample-11", "sample-13", "sample-15", "sample-18"],
    links: [
      { id: "00000000-0000-4000-8000-000000000001", platform: "website", url: "https://example.com/", displayName: "ひだまり住まい相談室（架空のサイト）" },
      { id: "00000000-0000-4000-8000-000000000002", platform: "instagram", url: "https://www.instagram.com/example", displayName: "お部屋の写真（架空）" },
    ] },
  { id: "sample-c", name: "水戸の古家オーナー", business: false, badges: ["メール確認済み"], area: "茨城県", since: "2026-02", companyName: "", replyRate: null,
    bio: RENT_ONLY_MODE ? "親から引き継いだ空き家を貸しています（架空のサンプルです）。直しながら住んでくれる方を歓迎します。" : "相続した家と土地を手放したくて登録しました（架空のサンプルです）。",
    properties: ["sample-19", "sample-2", "sample-3", "sample-6", "sample-7", "sample-8", "sample-21", "sample-23", "sample-26", "sample-27"] },
  { id: "sample-d", name: "空きスペース貸します", business: false, badges: ["メール確認済み", "本人確認済み"], area: "", since: "2026-06", companyName: "", replyRate: 75,
    bio: RENT_ONLY_MODE ? "使っていない家を貸しています（架空のサンプルです）。" : "使っていない部屋・駐車場・倉庫を貸しています（架空のサンプルです）。",
    properties: ["sample-12", "sample-14", "sample-16", "sample-17", "sample-25"] },
];

const byProperty = new Map(POSTERS.flatMap((poster) => poster.properties.map((id) => [id, poster] as const)));
const link = (poster: SamplePoster): OwnerLink => ({ id: poster.id, name: poster.name, business: poster.business });

/** 物件の掲載者（サーバーの値 → サンプルの架空掲載者 の順）。 */
export function ownerOf(property: Property): OwnerLink | null {
  if (property.ownerProfile) return property.ownerProfile;
  const poster = property.isSample ? byProperty.get(property.id) : undefined;
  return poster ? link(poster) : null;
}

/** 掲載者の確認済みの印（サンプルは架空の印）。 */
export function ownerBadgesOf(property: Property): string[] {
  if (property.ownerBadges?.length) return property.ownerBadges;
  return property.isSample ? byProperty.get(property.id)?.badges || [] : [];
}

export const isSampleProfileId = (id: string) => POSTERS.some((poster) => poster.id === id);

/** サンプル掲載者のプロフィールを、手元の物件データから組み立てる。 */
export function sampleProfile(id: string, properties: Property[]): PublicProfile | null {
  const poster = POSTERS.find((entry) => entry.id === id);
  if (!poster) return null;
  const listings = properties.filter((p) => p.isSample && poster.properties.includes(p.id)).map((p) => ({ ...p, ownerProfile: link(poster) }));
  return {
    profile: { id: poster.id, name: poster.name, business: poster.business, companyName: poster.companyName, licenseNumber: "", badges: poster.badges, since: poster.since, area: poster.area, bio: poster.bio },
    stats: { active: listings.filter((p) => p.status === "public").length, sold: listings.filter((p) => p.status === "sold").length, reply: poster.replyRate === null ? null : { total: 6, within24h: poster.replyRate } },
    listings,
    links: poster.links || [],
  };
}

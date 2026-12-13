export const IBARAKI_MUNICIPALITIES = [
  "水戸市", "日立市", "土浦市", "古河市", "石岡市", "結城市", "龍ケ崎市", "下妻市", "常総市", "常陸太田市", "高萩市",
  "北茨城市", "笠間市", "取手市", "牛久市", "つくば市", "ひたちなか市", "鹿嶋市", "潮来市", "守谷市", "常陸大宮市",
  "那珂市", "筑西市", "坂東市", "稲敷市", "かすみがうら市", "桜川市", "神栖市", "行方市", "鉾田市", "つくばみらい市",
  "小美玉市", "茨城町", "大洗町", "城里町", "東海村", "大子町", "美浦村", "阿見町", "河内町", "八千代町", "五霞町",
  "境町", "利根町",
];

/** Known municipality list for a prefecture, merged with any municipalities that appear in listings. */
export function municipalitiesFor(prefecture: string, listed: string[] = []): string[] {
  const base = prefecture === "茨城県" ? IBARAKI_MUNICIPALITIES : [];
  const extra = listed.filter((name) => name && !base.includes(name)).sort((a, b) => a.localeCompare(b, "ja"));
  return [...base, ...Array.from(new Set(extra))];
}

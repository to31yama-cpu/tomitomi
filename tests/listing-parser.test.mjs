import * as esbuild from "esbuild";
import assert from "node:assert/strict";
const out = await esbuild.build({ entryPoints: [new URL("../src/domain/listingParser.ts", import.meta.url).pathname], bundle: true, write: false, format: "esm", loader: { ".json": "json" } });
const m = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const d = { prefecture: "茨城県", propertyType: "戸建て", specialNoteTags: [] };
const P = (t) => m.parseListingText(t, d, 2026).patch;
let p = P("笠間市にある実家です。築40年くらいの平屋で4DK、土地は120坪くらい。0円でいいので手放したいです。家具が残っていて、駐車場は2台。10年くらい空き家です。");
console.log(p);
assert.equal(p.municipality, "笠間市"); assert.equal(p.propertyType, "戸建て"); assert.equal(p.priceText, "0円");
assert.equal(p.floorPlan, "4DK"); assert.equal(p.landArea, "396.7"); assert.equal(p.builtYear, "1986年頃");
assert.equal(p.leftovers, "あり"); assert.equal(p.parking, "あり（2台）"); assert.equal(p.occupancy, "空き家");
assert.ok(p.specialNoteTags.includes("inheritance") && p.specialNoteTags.includes("leftover-items")); assert.match(p.notes, /約10年/);
p = P("水戸市の古民家、300万円で売りたい。建物は86㎡、昭和55年築。雨漏りはありません。プロパンガスで浄化槽です。水戸駅から車で15分。");
assert.equal(p.priceText, "300万円"); assert.equal(p.propertyType, "古民家"); assert.equal(p.buildingArea, "86"); assert.equal(p.builtYear, "1980年頃（昭和55年）");
assert.equal(p.roofLeak, "なし"); assert.equal(p.gas, "プロパンガス"); assert.equal(p.utilities, "浄化槽"); assert.equal(p.access, "水戸駅から車で約15分");
p = P("0円で譲ります。解体費用として50万円負担します。つくば市");
assert.equal(p.priceText, "0円"); assert.equal(p.ownerContributionText, "50万円"); assert.equal(p.municipality, "つくば市");
p = P("栃木県日光市の空き地です。100万円");
assert.equal(p.prefecture, "栃木県"); assert.equal(p.municipality, "日光市"); assert.equal(p.propertyType, "空き地"); assert.equal(p.priceText, "100万円");
p = P("2LDKのマンション、1,500万円、平成10年");
assert.equal(p.floorPlan, "2LDK"); assert.equal(p.priceText, "1,500万円"); assert.equal(p.builtYear, "1998年頃（平成10年）");
p = P("駐車場3台、築25年、土地200㎡");
assert.ok(!p.priceText, "no price from other numbers: " + p.priceText);
assert.equal(m.parseArea("約120坪"), "396.7"); assert.equal(m.parseBuiltYear("築40年", 2026), "1986年頃"); assert.equal(m.parseFloorPlan("4ｄｋ"), "4DK");
// ポータル・販売図面風の「項目：値」
const page = `物件種目\t中古一戸建て
価格\t980万円（税込）
所在地\t茨城県笠間市平町1234-5
交通\tJR水戸線「笠間」駅 徒歩15分
土地面積\t320.12m²（96.83坪）
建物面積\t86.5m²
間取り\t4DK
築年月\t1985年3月
構造\t木造2階建
駐車場\t有 2台
現況\t空家
引渡し\t相談
用途地域\t無指定
接道状況\t南側 公道 幅員4.0m
セールスポイント\t南向きで日当たり良好。家庭菜園ができる広い庭付き。`;
p = P(page); console.log(p);
assert.equal(p.propertyType, "戸建て"); assert.equal(p.priceText, "980万円"); assert.equal(p.municipality, "笠間市"); assert.equal(p.detailAddress, "平町1234-5");
assert.equal(p.landArea, "320.1"); assert.equal(p.buildingArea, "86.5"); assert.equal(p.floorPlan, "4DK"); assert.equal(p.builtYear, "1985年頃");
assert.equal(p.structure, "木造2階建"); assert.equal(p.parking, "あり（2台）"); assert.equal(p.occupancy, "空き家"); assert.equal(p.zoning, "無指定");
assert.match(p.notes, /接道状況：南側 公道/); assert.match(p.description, /南向き/); assert.match(p.access, /笠間/);
p = P("所在地：茨城県久慈郡大子町大字大子100\n価格：0円");
assert.equal(p.municipality, "久慈郡大子町"); assert.equal(p.priceText, "0円");
// 賃貸
p = P("水戸市のアパートを貸します。1K、家賃3万円、管理費3千円、敷金なし、礼金1ヶ月。ペット相談可、保証人不要、即入居OK。水戸駅から徒歩12分。");
console.log(p);
assert.equal(p.listingGroup, "rent"); assert.equal(p.propertyType, "アパート"); assert.equal(p.priceText, "3万円"); assert.equal(p.managementFeeText, "3千円");
assert.equal(p.depositText, "なし"); assert.equal(p.keyMoneyText, "1ヶ月"); assert.equal(p.availableFrom, "即入居可"); assert.equal(p.floorPlan, "1K");
assert.deepEqual(p.features.sort(), ["immediate", "no-guarantor", "pet-ok"].sort()); assert.match(p.access, /徒歩約12分/);
p = P("つくば市で月極駐車場を貸したいです。月額5000円、大型車OK、24時間出入りできます。");
assert.equal(p.listingGroup, "space"); assert.equal(p.propertyType, "駐車場"); assert.equal(p.priceText, "5,000円"); assert.ok(p.features.includes("large-vehicle") && p.features.includes("anytime-access"));
p = P("シェアハウスの個室、家賃2万5千円、敷金礼金なし、女性専用、家具付き。日立市");
assert.equal(p.listingGroup, "share"); assert.match(p.priceText, /^(2万5,000円|25,000円)$/); assert.equal(p.depositText, "なし"); assert.equal(p.keyMoneyText, "なし"); assert.ok(p.features.includes("women-only"));
const rentPage = "物件種目\t賃貸アパート\n賃料\t3.5万円\n管理費・共益費\t2,000円\n敷金/礼金\t1ヶ月/-\n所在地\t茨城県水戸市元吉田町100\n間取り\t1DK";
p = P(rentPage); console.log(p);
assert.equal(p.listingGroup, "rent"); assert.match(p.priceText, /^(3万5,000円|35,000円)$/); assert.equal(p.managementFeeText, "2000円"); assert.equal(p.depositText, "1ヶ月"); assert.equal(p.keyMoneyText, "なし"); assert.equal(p.propertyType, "アパート");
console.log("parser OK");

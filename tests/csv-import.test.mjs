import * as esbuild from "esbuild";
import assert from "node:assert/strict"; import fs from "node:fs";
const out = await esbuild.build({ entryPoints: [new URL("../src/domain/csvImport.ts", import.meta.url).pathname], bundle: true, write: false, format: "esm" });
const m = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const bytes = fs.readFileSync(new URL("./fixtures/bulk-sjis.csv", import.meta.url));
const table = m.parseCsv(m.decodeCsv(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)));
assert.equal(table.length, 4); assert.equal(table[2][13], "\"畑\"として使えます,すぐ使えます");
const mapping = table[0].map(m.guessTarget); console.log(table[0].map((h, i) => `${h}→${mapping[i]}`).join(" | "));
assert.deepEqual(mapping.slice(1, 16), ["propertyType", "address", "detailAddress", "priceText", "floorPlan", "buildingArea", "landArea", "builtYear", "structure", "parking", "occupancy", "access", "description", "images", "images"]);
assert.equal(mapping[0], "skip"); assert.equal(mapping[16], "skip");
const r1 = m.rowToDraft(table[1], mapping, { listingGroup: "sale" }); console.log(r1.draft.title, r1.errors, r1.warnings);
assert.equal(r1.draft.municipality, "笠間市"); assert.equal(r1.draft.detailAddress, "平町1234-5"); assert.equal(r1.draft.priceText, "980万円"); assert.equal(r1.draft.propertyType, "戸建て");
assert.equal(r1.draft.buildingArea, "86.5"); assert.equal(r1.draft.builtYear, "1985年頃"); assert.equal(r1.images.length, 2); assert.deepEqual(r1.errors, []);
const r2 = m.rowToDraft(table[2], mapping, { listingGroup: "sale" }); assert.equal(r2.draft.propertyType, "土地"); assert.equal(r2.draft.priceText, "0円"); assert.equal(r2.draft.detailAddress, "柿岡100"); assert.deepEqual(r2.errors, []);
const r3 = m.rowToDraft(table[3], mapping, { listingGroup: "sale" }); assert.ok(r3.errors.length >= 2, r3.errors.join()); // 市区町村なし・価格読めず
const tpl = m.parseCsv(m.templateCsv()); const tmap = tpl[0].map(m.guessTarget); console.log(tmap.join(","));
assert.ok(!tmap.includes("skip"), "template headers all mapped");
assert.deepEqual(m.rowToDraft(tpl[1], tmap, { listingGroup: "sale" }).errors, []);
const tab = m.parseCsv("価格\t所在地\n100万円\t茨城県水戸市1-1\n"); assert.equal(tab[1][1], "茨城県水戸市1-1");
const u = m.rowToDraft(["980", "茨城県水戸市1-1", "30"], ["priceText", "address", "landArea"], {}, ["価格(万円)", "所在地", "土地(坪)"]);
assert.equal(u.draft.priceText, "980万円"); assert.equal(u.draft.landArea, "99.2");
// 賃貸のCSV
const rt = m.parseCsv(m.templateCsv("rent")); const rmap = rt[0].map(m.guessTarget); console.log(rmap.join(","));
assert.deepEqual(rmap.slice(0, 7), ["title", "propertyType", "rentPrice", "managementFeeText", "depositText", "keyMoneyText", "otherInitialCostText"]);
const rr = m.rowToDraft(rt[1], rmap); console.log(rr.draft.listingGroup, rr.draft.propertyType, rr.draft.priceText, rr.draft.depositText, rr.draft.keyMoneyText, rr.draft.features, rr.errors, rr.warnings);
assert.deepEqual(rr.errors, []); assert.equal(rr.draft.listingGroup, "rent"); assert.equal(rr.draft.propertyType, "戸建て"); assert.equal(rr.draft.leaseType, "fixed"); assert.equal(rr.draft.contractTerm, "3年"); assert.ok(!rmap.includes("skip")); assert.equal(rr.draft.depositText, "なし");
assert.equal(rr.draft.walkMinutesText, "10"); assert.deepEqual(rr.draft.features.sort(), ["diy-ok", "pet-ok"]);
const sub = m.rowSubmission(rr, []); assert.equal(sub.category, "rent"); assert.equal(sub.keyMoney, 32000); assert.equal(sub.otherInitialCost, 15000); assert.equal(sub.walkMinutes, 10); assert.equal(sub.leaseType, "fixed");
const pk = m.rowToDraft(["月極駐車場", "5000円", "千葉県木更津市1"], ["propertyType", "rentPrice", "address"]); assert.equal(pk.draft.listingGroup, "space"); assert.equal(pk.draft.propertyType, "駐車場");
const dk = m.rowToDraft(["賃貸マンション", "4万円", "1ヶ月/-", "大阪府堺市1"], ["propertyType", "rentPrice", "depositKey", "address"]); assert.equal(dk.draft.depositText, "1ヶ月"); assert.equal(dk.draft.keyMoneyText, "なし");
// 賃貸版：契約の種類は必須、定期借家は契約期間も必須、一戸建て以外は載せない
const rent = { listingGroup: "rent" }; const cols = ["propertyType", "rentPrice", "address", "leaseType", "contractTerm"]; const place = "茨城県笠間市1";
assert.match(m.rowToDraft(["貸家", "3万円", place, "", ""], cols, rent).errors.join(), /契約の種類/);
assert.match(m.rowToDraft(["貸家", "3万円", place, "定期借家", ""], cols, rent).errors.join(), /契約期間/);
assert.match(m.rowToDraft(["貸家", "3万円", place, "未定", ""], cols, rent).errors.join(), /読めません/);
assert.deepEqual(m.rowToDraft(["古民家", "3万円", place, "普通借家", ""], cols, rent).errors, []);
assert.match(m.rowToDraft(["賃貸アパート", "3万円", place, "普通借家", ""], cols, rent).errors.join(), /物件種別/);
assert.match(m.rowToDraft(["貸家", "980万円", place, "普通借家"], ["propertyType", "priceText", "address", "leaseType"], rent).errors.join(), /売買の金額/);
console.log("csv OK");

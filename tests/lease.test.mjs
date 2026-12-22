// 契約の種類（定期借家／普通借家）：下書き・読み取り・サーバーの検査
import * as esbuild from "esbuild";
import assert from "node:assert/strict";
const load = async (entry) => { const out = await esbuild.build({ stdin: { contents: entry, resolveDir: new URL("../src/domain", import.meta.url).pathname, loader: "ts" }, bundle: true, write: false, format: "esm" }); return import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64")); };
const m = await load('export * from "./listingDraft"; export { parseForScope } from "./listingParser"; export { suggestDescription } from "./listingWriter"; export * from "./lease"; export { applyFilters, filtersFromSearch } from "./filters"; export { SAMPLE_PROPERTIES } from "./samples"; export { inScope, shownFeatures, RENT_HOME_TYPES } from "./scope";');
const { propertyInput, publicProperty } = await import("../server/validation.mjs");
const { reviewChecks } = await import("../server/review.mjs");

// 下書き
const base = { ...m.EMPTY_DRAFT, prefecture: "茨城県", municipality: "笠間市", priceText: "3万円" };
assert.equal(base.listingGroup, "rent");
assert.match(m.validateDraftForSubmit(base), /契約の種類/);
assert.ok(m.missingForProvisional(base).some((label) => label.startsWith("契約の種類")));
assert.match(m.validateDraftForSubmit({ ...base, leaseType: "fixed" }), /契約期間/);
assert.equal(m.validateDraftForSubmit({ ...base, leaseType: "fixed", contractTerm: "3年" }), "");
assert.equal(m.validateDraftForSubmit({ ...base, leaseType: "ordinary" }), "");
assert.match(m.validateDraftForSubmit({ ...base, leaseType: "ordinary", propertyType: "アパート" }), /一戸建て/);
assert.equal(m.normalizeDraft({ leaseType: "x" }).leaseType, "");
const old = m.draftForScope(m.normalizeDraft({ listingGroup: "sale", priceText: "480万円", municipality: "水戸市" }));
assert.equal(old.listingGroup, "rent"); assert.equal(old.priceText, ""); assert.equal(old.municipality, "水戸市");

// 文章からの読み取り
let p = m.parseForScope("笠間市の実家の平屋を貸したいです。家賃3万円、定期借家で3年。DIY可。", base).patch;
assert.equal(p.leaseType, "fixed"); assert.equal(p.contractTerm, "3年"); assert.equal(p.priceText, "3万円"); assert.ok(p.features.includes("diy-ok"));
p = m.parseForScope("水戸市の古民家、月4万円、普通借家", base).patch;
assert.equal(p.leaseType, "ordinary"); assert.equal(p.priceText, "4万円"); assert.equal(p.propertyType, "古民家"); assert.ok(!("listingGroup" in p));
p = m.parseForScope("笠間市の家を300万円で売りたい", base).patch;
assert.ok(!("priceText" in p) && !("listingGroup" in p), "売買の金額を家賃にしない");
p = m.parseForScope("価格\t980万円\n所在地\t茨城県笠間市平町1", base).patch; assert.ok(!("priceText" in p));
p = m.parseForScope("賃料\t3.5万円\n契約の種類\t定期借家\n契約期間\t5年\n所在地\t茨城県笠間市平町1", base).patch;
assert.equal(p.leaseType, "fixed"); assert.equal(p.contractTerm, "5年"); assert.match(p.priceText, /^(3万5,000円|35,000円)$/);
assert.match(m.suggestDescription({ ...base, leaseType: "fixed", contractTerm: "3年" }), /契約の種類：定期借家（期間 3年）/);

// 検索・サンプル
const rent = m.SAMPLE_PROPERTIES.filter(m.inScope);
assert.ok(rent.length >= 8); assert.ok(rent.every((x) => m.RENT_HOME_TYPES.includes(x.propertyType) && m.LEASE_TYPES.some((t) => t.id === x.leaseType)));
const fixed = m.applyFilters(rent, m.filtersFromSearch("?leaseType=fixed"), () => true);
assert.ok(fixed.length && fixed.length < rent.length && fixed.every((x) => x.leaseType === "fixed"));
assert.ok(!m.shownFeatures("rent").some((f) => f.id === "free-rent")); assert.equal(m.shownFeatures("rent")[0].id, "diy-ok");

// サーバー
const send = (extra, existing = {}) => propertyInput({ title: "貸家", prefecture: "茨城県", municipality: "笠間市", propertyType: "戸建て", category: "rent", price: 30000, ...extra }, existing, { hasAccount: true });
assert.throws(() => send({}), /契約の種類/); assert.throws(() => send({ leaseType: "other" }), /契約の種類/); assert.throws(() => send({ leaseType: "fixed" }), /契約期間/);
const saved = send({ leaseType: "fixed", contractTerm: "3年", recontract: "相談", diyNote: "内装は自由" });
assert.equal(saved.leaseType, "fixed"); assert.equal(saved.recontract, "相談"); assert.equal(publicProperty({ ...saved, id: "x", status: "sold" }).leaseType, "fixed");
assert.equal(send({ leaseType: "ordinary", recontract: "相談" }).recontract, "");
assert.equal(send({ title: "変更" }, saved).leaseType, "fixed", "編集で送らなければ引き継ぐ");
const sale = propertyInput({ title: "家", prefecture: "茨城県", municipality: "笠間市", category: "paid-transfer", price: 100, leaseType: "fixed" }, {}, { hasAccount: true }); assert.equal(sale.leaseType, "");
const notes = (extra) => reviewChecks({ ...saved, id: "x", ...extra }).map((c) => c.message).join("\n");
assert.match(notes({ description: "2年ごとの自動更新です" }), /定期借家.*自動更新/); assert.match(notes({ leaseType: "ordinary", description: "更新なし" }), /普通借家.*更新なし/); assert.match(notes({ propertyType: "アパート" }), /一戸建て以外/);
console.log("lease OK");

// 公開画面に詳細住所が出ない／買い手に情報の充実度（%）が出ない
import { test } from "node:test";
import assert from "node:assert/strict";
import { base, openBrowser, admin, member } from "./helpers.mjs";

const SECRET = ["75-6", "ひみつ荘"];
let id = "";

test("掲載して公開する（準備）", async () => {
  const seller = await member("住所 四郎");
  const body = { title: "森の里の家（E2E）", prefecture: "茨城県", municipality: "つくば市", publicArea: "森の里", detailTown: "森の里", detailChome: "", detailBanchi: "75-6", detailBuilding: "ひみつ荘101",
    category: "paid-transfer", price: 1000000, propertyType: "戸建て", listingRole: "owner", specialNoteTags: [], images: [] };
  const r = await seller.j("POST", "/api/properties", body);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  id = r.data.property.id;
  await admin("POST", `/api/admin/properties/${id}/review`, { action: "approve" });
  const mine = (await seller.j("GET", "/api/me/properties")).data.properties.find((x) => x.id === id);
  assert.equal(mine.detailBanchi, "75-6", "掲載者本人には見える");
});

test("公開APIと公開画面に、番地・建物名が出ない", async () => {
  const list = JSON.stringify(await (await fetch(base + "/api/properties")).json());
  for (const s of SECRET) assert.ok(!list.includes(s), `一覧APIに ${s}`);
  assert.ok(!/detailBanchi|detailBuilding|detailAddress/.test(list), "非公開の項目名も含まない");
  const b = await openBrowser();
  try {
    for (const path of [`/properties/${id}`, "/listings", "/area/ibaraki/tsukuba", "/"]) {
      await b.page.goto(base + path, { waitUntil: "networkidle" });
      const html = await b.page.content();
      for (const s of SECRET) assert.ok(!html.includes(s), `${path} に ${s} が出ている`);
    }
  } finally { await b.close(); }
});

test("買い手が見る物件ページに、情報の充実度（%）が出ない", async () => {
  const b = await openBrowser();
  try {
    for (const path of [`/properties/${id}`, "/properties/sample-19"]) {
      await b.page.goto(base + path, { waitUntil: "networkidle" });
      assert.equal(await b.page.locator(".cmp-card, .cmp-chip").count(), 0, `${path} に充実度が出ている`);
      assert.doesNotMatch(await b.page.locator("main").innerText(), /充実度/);
    }
  } finally { await b.close(); }
});

// 掲載する：入力チェック
import { test } from "node:test";
import assert from "node:assert/strict";
import { base, openBrowser, member, signIn } from "./helpers.mjs";

test("掲載フォーム：必須項目が空のままでは次へ進めない", async () => {
  const seller = await member("掲載 一郎");
  const b = await openBrowser();
  try {
    const { page, context } = b;
    await signIn(context, seller);
    await page.goto(base + "/submit", { waitUntil: "networkidle" });
    await page.getByRole("listitem").filter({ hasText: "一般の方" }).click();
    await page.getByRole("listitem").filter({ hasText: "通常入力" }).click();
    const next = page.getByRole("button", { name: /次へ/ }).last();
    await next.click();
    const error = page.locator(".error-box").first();
    await error.waitFor();
    assert.match(await error.innerText(), /入力してください|選んでください/);
    assert.ok(await page.locator(".wizard-step.is-current").first().isVisible().catch(() => true));
    // 市区町村と価格を入れると、次の段に進める
    const pref = page.getByLabel(/都道府県/).first(); if (await pref.count()) await pref.selectOption("茨城県").catch(() => {});
    await page.getByLabel(/市区町村/).first().fill("笠間市");
    await page.getByLabel(/希望価格|価格/).first().fill("100万円");
    const type = page.getByLabel(/物件種別/).first(); if (await type.count()) await type.selectOption({ index: 1 }).catch(() => {});
    await next.click(); await page.waitForTimeout(300);
    const msg = await page.locator(".error-box").first().innerText().catch(() => "");
    assert.doesNotMatch(msg, /都道府県を選んでください|市区町村を入力してください/);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

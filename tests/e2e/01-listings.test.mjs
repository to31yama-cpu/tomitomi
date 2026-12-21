// 一覧と検索・絞り込み
import { test } from "node:test";
import assert from "node:assert/strict";
import { base, openBrowser } from "./helpers.mjs";

test("一覧が表示され、譲渡のかたちのタブで絞り込める", async () => {
  const b = await openBrowser();
  try {
    const { page } = b;
    await page.goto(base + "/listings", { waitUntil: "networkidle" });
    const all = await page.locator(".board-row").count();
    assert.ok(all > 0, "物件が1件以上出る");
    await page.getByRole("navigation", { name: "譲渡のかたち" }).getByRole("button", { name: /無償譲渡/ }).click();
    await page.waitForTimeout(300);
    const rows = page.locator(".board-row");
    const n = await rows.count();
    assert.ok(n > 0 && n < all, `無償譲渡だけになる（${all}件 → ${n}件）`);
    for (const text of await rows.allInnerTexts()) assert.match(text, /無償譲渡/);
    // 条件つきのURLで開いても同じ結果になる（共有・保存した条件から開く場合）
    await page.goto(base + "/listings?category=free", { waitUntil: "networkidle" });
    assert.equal(await page.locator(".board-row").count(), n);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test("フリーワードで絞り込め、0件のときは条件をゆるめる案内が出る", async () => {
  const b = await openBrowser();
  try {
    const { page } = b;
    await page.goto(base + "/listings", { waitUntil: "networkidle" });
    const all = await page.locator(".board-row").count();
    await page.getByLabel("フリーワード").fill("古民家");
    await page.waitForTimeout(300);
    const n = await page.locator(".board-row").count();
    assert.ok(n > 0 && n < all, `古民家で絞り込める（${all}件 → ${n}件）`);
    await page.getByText("駅と商店街に近い古民家").first().waitFor();
    await page.getByLabel("フリーワード").fill("どの物件にも無い言葉xyz");
    await page.waitForTimeout(300);
    assert.equal(await page.locator(".board-row").count(), 0);
    await page.locator(".empty-suggest, .empty-state").first().waitFor();
  } finally { await b.close(); }
});

// 気になるの追加と解除（ログインなしで使える）
import { test } from "node:test";
import assert from "node:assert/strict";
import { base, openBrowser } from "./helpers.mjs";

test("一覧で「気になる」に追加し、気になるページで外せる", async () => {
  const b = await openBrowser();
  try {
    const { page } = b;
    await page.goto(base + "/listings", { waitUntil: "networkidle" });
    const row = page.locator(".board-row").first();
    const title = (await row.locator(".board-title").first().innerText()).trim();
    const heart = row.getByRole("button", { name: "「気になる」に追加" });
    await heart.click();
    await row.getByRole("button", { name: "「気になる」から外す" }).waitFor();
    await page.goto(base + "/favorites", { waitUntil: "networkidle" });
    const list = page.locator(".fav-list > *");
    assert.equal(await list.count(), 1);
    assert.match(await list.first().innerText(), new RegExp(title.replace(/[()（）]/g, ".")));
    await list.first().getByRole("button", { name: "「気になる」から外す" }).click();
    await page.waitForTimeout(300);
    assert.equal(await page.locator(".fav-list > *").count(), 0, "外すと一覧から消える");
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

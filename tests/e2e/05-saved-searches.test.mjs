// 保存した検索条件：20件の上限と、ログインしたときの統合
import { test } from "node:test";
import assert from "node:assert/strict";
import { base, openBrowser, member, signIn } from "./helpers.mjs";

const KEY = "ib-searches-v2";
const row = (i) => ({ id: "s" + i, query: `?maxPrice=${(i + 1) * 100000}`, name: "条件" + i, createdAt: "2026-12-01T00:00:00Z", seenAt: "2026-12-01T00:00:00Z" });

test("20件保存していると、21件目は保存できず案内が出る", async () => {
  const b = await openBrowser();
  try {
    const { page } = b;
    await page.goto(base + "/");
    await page.evaluate(([k, rows]) => localStorage.setItem(k, JSON.stringify(rows)), [KEY, Array.from({ length: 20 }, (_, i) => row(i))]);
    await page.goto(base + "/listings?minPrice=123000", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "この条件を保存" }).first().click();
    const dialog = page.getByRole("dialog", { name: "検索条件を保存" });
    await dialog.getByText(/保存できるのは20件までです/).waitFor();
    assert.equal(await dialog.getByRole("button", { name: "保存する" }).count(), 0, "保存ボタンは出ない");
    const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).length, KEY);
    assert.equal(saved, 20);
  } finally { await b.close(); }
});

test("ログインすると、このブラウザーの条件とアカウントの条件がまとまる", async () => {
  const u = await member("探す 花子", false);
  await u.j("PUT", "/api/me/saved-searches", { searches: [{ id: "acc", query: "?prefecture=茨城県", name: "茨城の家", createdAt: "2026-12-01T00:00:00Z", seenAt: "2026-12-01T00:00:00Z" }] });
  const b = await openBrowser();
  try {
    const { page, context } = b;
    await page.goto(base + "/");
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify([{ id: "local", query: "?maxPrice=3000000", name: "300万円まで", createdAt: "2026-12-15T00:00:00Z", seenAt: "2026-12-15T00:00:00Z" }])), KEY);
    await signIn(context, u);
    await page.goto(base + "/favorites", { waitUntil: "networkidle" });
    await page.getByText("300万円まで").first().waitFor();
    await page.getByText("茨城の家").first().waitFor();
    let names = [];
    for (let i = 0; i < 20; i++) { names = (await u.j("GET", "/api/auth/me")).data.user.savedSearches.map((s) => s.name); if (names.length >= 2) break; await page.waitForTimeout(250); }
    assert.deepEqual(names.sort(), ["300万円まで", "茨城の家"].sort());
  } finally { await b.close(); }
});

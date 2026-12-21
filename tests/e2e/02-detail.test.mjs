// 物件詳細の表示
import { test } from "node:test";
import assert from "node:assert/strict";
import { base, openBrowser } from "./helpers.mjs";

test("物件詳細：タイトル・価格・確かめたいことが出て、接道の項目は出ない", async () => {
  const b = await openBrowser();
  try {
    const { page } = b;
    await page.goto(base + "/properties/sample-19", { waitUntil: "networkidle" });
    assert.equal((await page.locator("h1").innerText()).trim(), "情報がそろった庭付きの平屋（土浦市）");
    assert.match(await page.locator(".keyfacts").first().innerText(), /480万円/);
    const checklist = await page.locator(".checklist-section").innerText();
    assert.match(checklist, /再建築/);
    assert.doesNotMatch(checklist, /接道/, "接道は画面に出さない（HIDDEN_VERIFY_KEYS）");
    assert.match(await page.title(), /情報がそろった庭付きの平屋/);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test("物件詳細：無い物件は「物件が見つかりません」", async () => {
  const b = await openBrowser();
  try {
    await b.page.goto(base + "/properties/no-such-property", { waitUntil: "networkidle" });
    await b.page.getByRole("heading", { name: "物件が見つかりません" }).waitFor();
  } finally { await b.close(); }
});

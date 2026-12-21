// 見学モード：会員の画面は見られるが、書き込みはサーバーに送られない
import { test } from "node:test";
import assert from "node:assert/strict";
import { base, openBrowser } from "./helpers.mjs";

test("見学モードでは、トーク送信などの書き込みがブロックされる", async (t) => {
  const b = await openBrowser({ viewport: { width: 1366, height: 900 } });
  try {
    const { page } = b;
    const writes = [];
    page.on("request", (r) => { const path = new URL(r.url()).pathname; if (r.method() !== "GET" && /\/api\/(me|talks|properties$|uploads)/.test(path)) writes.push(r.method() + " " + path); });
    await page.goto(base + "/mypage?tab=talks", { waitUntil: "networkidle" });
    if (!(await page.getByText("見学モード").count())) { t.skip("見学モードがオフのビルド（OPEN_PREVIEW=false）"); return; }
    await page.getByText("つくばの検討者").first().click();
    await page.getByRole("textbox").last().fill("テスト送信");
    await page.getByRole("button", { name: /送信/ }).last().click();
    await page.getByText("見学モードのため、送信・保存はできません").first().waitFor();
    assert.deepEqual(writes, [], "書き込みはサーバーに送られない");
    // 会員用のAPIは、ログインしていなければ断られる（見学モードは画面側だけ）
    assert.equal((await fetch(base + "/api/me/talks")).status, 401);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

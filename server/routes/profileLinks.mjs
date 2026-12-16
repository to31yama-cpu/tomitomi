// 事業者の公式サイト・SNSリンク：本人の登録・編集、だれでもできる通報、運営者の非表示・削除。
import { randomUUID } from "node:crypto";
import { clientIp, readJson, sendJson } from "../http.mjs";
import { requireUser } from "../auth.mjs";
import { allowRequest } from "../security.mjs";
import { changeStore, currentStore } from "../store.mjs";
import { appendAudit } from "../audit.mjs";
import { cleanText } from "../validation.mjs";
import { canUseLinks, cleanLinks, ownLinkView } from "../profileLinks.mjs";
import { profileVisible } from "../profiles.mjs";

export const profileLinkRoutes = [
  { method: "GET", path: "/api/me/links", handler: ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    const links = (currentStore().profileLinks || []).filter((link) => link.userId === user.id).sort((a, b) => a.sortOrder - b.sortOrder).map(ownLinkView);
    return sendJson(response, 200, { links, allowed: canUseLinks(user) });
  } },
  { method: "PUT", path: "/api/me/links", handler: async ({ request, response }) => {
    const user = requireUser(request, response);
    if (!user) return;
    if (!canUseLinks(user)) return sendJson(response, 403, { error: "公式サイト・SNSの登録は、事業者アカウントで使えます。" });
    if (!allowRequest(`links:${user.id}`, 30, 10 * 60 * 1000)) return sendJson(response, 429, { error: "保存が多すぎます。少し時間をおいてください。" });
    const body = await readJson(request);
    const mine = (currentStore().profileLinks || []).filter((link) => link.userId === user.id);
    const result = cleanLinks(body.links, user.id, mine);
    if (result.error) return sendJson(response, 400, { error: result.error });
    await changeStore((next) => {
      next.profileLinks = [...(next.profileLinks || []).filter((link) => link.userId !== user.id), ...result.links];
      appendAudit(next, { actor: user.id, action: "links.update", target: user.id, detail: `${result.links.length}件` });
    });
    return sendJson(response, 200, { links: result.links.map(ownLinkView), warnings: result.warnings });
  } },
  { method: "POST", path: /^\/api\/profiles\/([A-Za-z0-9_-]{6,40})\/links\/([0-9a-f-]{36})\/report$/, handler: async ({ request, response, params }) => {
    if (!allowRequest(`link-report:${clientIp(request)}`, 10, 60 * 60 * 1000)) return sendJson(response, 429, { error: "通報が多すぎます。少し時間をおいてください。" });
    const store = currentStore();
    const owner = store.users.find((user) => user.profileId === params[1]);
    const link = (store.profileLinks || []).find((entry) => entry.id === params[2] && entry.userId === owner?.id);
    if (!profileVisible(owner) || !link) return sendJson(response, 404, { error: "リンクが見つかりません。" });
    const body = await readJson(request);
    const reason = cleanText(body.reason, 120) || "不適切な外部リンク";
    await changeStore((next) => { next.reports.unshift({ id: randomUUID(), kind: "link", linkId: link.id, linkUrl: link.url, profileId: owner.profileId, propertyId: "", reason, message: cleanText(body.message, 1000), createdAt: new Date().toISOString(), handled: false }); });
    return sendJson(response, 201, { ok: true });
  } },
  { method: "PATCH", path: /^\/api\/admin\/links\/([0-9a-f-]{36})$/, handler: async ({ request, response, params }) => {
    const body = await readJson(request);
    const updated = await changeStore((next) => {
      const link = (next.profileLinks || []).find((entry) => entry.id === params[1]);
      if (!link) return null;
      link.hiddenByAdmin = Boolean(body.hidden);
      appendAudit(next, { actor: "admin", action: body.hidden ? "link.hide" : "link.show", target: link.id, detail: link.url });
      return link;
    });
    return updated ? sendJson(response, 200, { link: updated }) : sendJson(response, 404, { error: "リンクが見つかりません。" });
  } },
  { method: "DELETE", path: /^\/api\/admin\/links\/([0-9a-f-]{36})$/, handler: async ({ response, params }) => {
    const removed = await changeStore((next) => {
      const link = (next.profileLinks || []).find((entry) => entry.id === params[1]);
      if (!link) return null;
      next.profileLinks = next.profileLinks.filter((entry) => entry.id !== link.id);
      appendAudit(next, { actor: "admin", action: "link.delete", target: link.id, detail: link.url });
      return link;
    });
    return removed ? sendJson(response, 200, { ok: true }) : sendJson(response, 404, { error: "リンクが見つかりません。" });
  } },
];

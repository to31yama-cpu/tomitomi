// 公開プロフィール：GET /api/profiles/:id（だれでも見られる）。
import { clientIp, sendJson } from "../http.mjs";
import { allowRequest } from "../security.mjs";
import { currentStore } from "../store.mjs";
import { badgesOf } from "../auth.mjs";
import { effectiveStatus, LISTED_STATUSES, publicProperty } from "../validation.mjs";
import { ownerLink, profileCard, profileVisible, replyStats } from "../profiles.mjs";
import { publicLinks } from "../profileLinks.mjs";

export const profileRoutes = [
  { method: "GET", path: /^\/api\/profiles\/([A-Za-z0-9_-]{6,40})$/, handler: ({ request, response, params }) => {
    if (!allowRequest(`profile:${clientIp(request)}`, 120, 10 * 60 * 1000)) return sendJson(response, 429, { error: "表示が多すぎます。少し時間をおいてください。" });
    const store = currentStore();
    const user = store.users.find((entry) => entry.profileId === params[1]);
    if (!profileVisible(user)) return sendJson(response, 404, { error: "このプロフィールは公開されていません。" });
    const badges = badgesOf(user);
    const link = ownerLink(user);
    const soldVisible = (p) => p.status !== "sold" || !p.soldAt || Date.now() - Date.parse(p.soldAt) < 90 * 24 * 60 * 60 * 1000;
    const listings = store.properties
      .filter((p) => p.ownerUserId === user.id && LISTED_STATUSES.has(effectiveStatus(p)) && soldVisible(p))
      .sort((a, b) => (b.publishedAt || b.createdAt || "").localeCompare(a.publishedAt || a.createdAt || ""))
      .map((p) => ({ ...publicProperty(p, badges), ownerProfile: link }));
    const all = store.properties.filter((p) => p.ownerUserId === user.id);
    const stats = {
      active: listings.filter((p) => p.status === "public").length,
      sold: all.filter((p) => p.status === "sold").length,
      reply: replyStats(store, user),
    };
    return sendJson(response, 200, { profile: profileCard(user), stats, listings, links: publicLinks(store, user) });
  } },
];

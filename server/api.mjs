// /api/ 以下のURLを各ルートに振り分ける。新しいAPIは routes/ に追加し、下の一覧に並べます。
import { sendJson, sameOrigin } from "./http.mjs";
import { requireAdmin } from "./security.mjs";
import { adminRoutes, adminSessionRoutes } from "./routes/admin.mjs";
import { talkRoutes } from "./routes/talks.mjs";
import { accountRoutes } from "./routes/account.mjs";
import { mineRoutes } from "./routes/mine.mjs";
import { ownerRoutes } from "./routes/owner.mjs";
import { publicRoutes } from "./routes/public.mjs";
import { submissionRoutes } from "./routes/submissions.mjs";
import { importRoutes } from "./routes/importer.mjs";
import { profileRoutes } from "./routes/profiles.mjs";
import { notificationRoutes } from "./routes/notifications.mjs";
import { profileLinkRoutes } from "./routes/profileLinks.mjs";

/** 上から順に照合します。 */
const routes = [
  ...publicRoutes,
  ...profileRoutes,
  ...notificationRoutes,
  ...profileLinkRoutes,
  ...adminSessionRoutes,
  ...adminRoutes,
  ...submissionRoutes,
  ...ownerRoutes,
  ...talkRoutes,
  ...accountRoutes,
  ...importRoutes,
  ...mineRoutes,
];
const sessionPaths = new Set(adminSessionRoutes.map((route) => route.path));

function matchPath(pattern, pathname) {
  if (typeof pattern === "string") return pattern === pathname ? [pathname] : null;
  return pathname.match(pattern);
}

export async function handleApi(request, response, url) {
  const method = request.method || "GET";
  const pathname = url.pathname;
  const writeRequest = !["GET", "HEAD", "OPTIONS"].includes(method);
  if (writeRequest && !sameOrigin(request)) return sendJson(response, 403, { error: "この送信元からの更新は受け付けていません。" });
  // ログイン・ログアウト以外の /api/admin/ は、URLが存在するかに関係なく先にログインを確認する。
  const isSessionCall = method === "POST" && sessionPaths.has(pathname);
  if (pathname.startsWith("/api/admin/") && !isSessionCall && !requireAdmin(request, response)) return;
  for (const route of routes) {
    if (route.method !== method) continue;
    const params = matchPath(route.path, pathname);
    if (params) return route.handler({ request, response, url, params });
  }
  return sendJson(response, 404, { error: "APIのURLが見つかりません。" });
}

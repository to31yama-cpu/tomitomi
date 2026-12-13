// 掲載者本人による確認・編集・取下げ（編集コードで本人確認）。
import { readJson, sendJson } from "../http.mjs";
import { allowOwnerEditAttempt, recordOwnerEditFailure, verifyEditCode } from "../security.mjs";
import { changeStore, cleanupOrphanUploads, currentStore } from "../store.mjs";
import { adminProperty, propertyInput } from "../validation.mjs";

export const ownerRoutes = [
  { method: "POST", path: /^\/api\/properties\/([^/]+)\/verify$/, handler: async ({ request, response, params }) => {
    if (!allowOwnerEditAttempt(request, response, decodeURIComponent(params[1]))) return;
    const body = await readJson(request);
    const id = decodeURIComponent(params[1]);
    const property = currentStore().properties.find((entry) => entry.id === id);
    if (!property || !(await verifyEditCode(property, body.editCode))) {
      recordOwnerEditFailure(request, decodeURIComponent(params[1]));
      return property ? sendJson(response, 403, { error: "編集コードが一致しません。" }) : sendJson(response, 404, { error: "物件が見つかりません。" });
    }
    return sendJson(response, 200, { property: adminProperty(property) });
  } },

  { method: "PATCH", path: /^\/api\/properties\/([^/]+)$/, handler: async ({ request, response, params }) => {
    if (!allowOwnerEditAttempt(request, response, decodeURIComponent(params[1]))) return;
    const body = await readJson(request);
    const id = decodeURIComponent(params[1]);
    const existing = currentStore().properties.find((property) => property.id === id);
    if (!existing || !(await verifyEditCode(existing, body.editCode))) {
      recordOwnerEditFailure(request, decodeURIComponent(params[1]));
      return existing ? sendJson(response, 403, { error: "編集コードが一致しません。" }) : sendJson(response, 404, { error: "物件が見つかりません。" });
    }
    const updates = propertyInput(body.property || {}, existing);
    const updated = await changeStore((next) => {
      const index = next.properties.findIndex((property) => property.id === id);
      const current = next.properties[index];
      const status = body.status === "withdrawn" ? "withdrawn" : "pending";
      next.properties[index] = { ...current, ...updates, status };
      return next.properties[index];
    });
    await cleanupOrphanUploads(existing.images || []);
    return sendJson(response, 200, { property: adminProperty(updated) });
  } },
];

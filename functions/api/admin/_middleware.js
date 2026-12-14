import { ADMIN_MAINTENANCE, unavailable } from "../../_admin-maintenance.js";

export function onRequest(context) {
  const { request } = context;
  if (ADMIN_MAINTENANCE && !(request.method === "POST" && new URL(request.url).pathname === "/api/admin/logout")) {
    return unavailable();
  }
  return context.next();
}

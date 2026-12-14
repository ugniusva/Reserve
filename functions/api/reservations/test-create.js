import { adminAuthenticated } from "../admin/_auth.js";
import { ADMIN_MAINTENANCE, unavailable } from "../../_admin-maintenance.js";
import { createReservation } from "./create.js";

export async function onRequestPost(context) {
  if (ADMIN_MAINTENANCE) return unavailable();
  if (!(await adminAuthenticated(context.request, context.env))) {
    return new Response(JSON.stringify({ ok: false, error: "Admin sign-in is required for 1 GEL test bookings." }), {
      status: 401,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  return createReservation(context, { testBooking: true });
}

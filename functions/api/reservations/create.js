import {
  OPEN_TIME,
  CLOSE_TIME,
  isValidDate,
  isValidTimeSlotFormat,
  parseDateTime,
  canFitReservation,
} from "./_availability.js";
import {
  CHECKOUT_TTL_MINUTES,
  MAX_CHECKOUT_SETUP_MS,
  CAPACITY_WRITE_ATTEMPTS,
  readCapacitySnapshot,
} from "./_capacity.js";
import { bookingIsClosed, CLOSED_BOOKING_MESSAGE, openBookingGuard } from "./_closures.js";
import { PUBLIC_BOOKING_PAUSED, pausedCheckout } from "../../_booking-maintenance.js";

const DEPOSIT_PER_PERSON = 50; // testing; later change to 50

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
    },
  });
}

function availabilityReasonToMessage(reason) {
  switch (reason) {
    case "min_advance":
      return "Reservations must be made at least 1 hour in advance.";
    case "capacity":
    case "two_tables_full":
    case "four_tables_full":
    case "large_group_limit":
      return "This time is no longer available.";
    case "invalid_guests":
      return "Invalid guest count.";
    case "invalid_date":
      return "Invalid date format.";
    case "invalid_time":
    case "invalid_datetime":
      return "Invalid date/time.";
    default:
      return "This time is not available.";
  }
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

function maskEmail(email) {
  const value = String(email || "").trim();
  const at = value.indexOf("@");

  if (at <= 1) return value || undefined;

  const name = value.slice(0, at);
  const domain = value.slice(at);
  const visible = name.slice(0, 2);

  return `${visible}${"*".repeat(Math.max(1, name.length - 2))}${domain}`;
}

function maskPhone(phone) {
  const value = String(phone || "").trim();
  const digits = value.replace(/\D/g, "");

  if (digits.length < 4) return value || undefined;

  const tail = digits.slice(-4);
  return `****${tail}`;
}

async function getBogAccessToken(env) {
  const tokenUrl =
    "https://oauth2.bog.ge/auth/realms/bog/protocol/openid-connect/token";

  const basic = btoa(`${env.BOG_CLIENT_ID}:${env.BOG_CLIENT_SECRET}`);

  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Authorization": `Basic ${basic}`,
    },
    body: "grant_type=client_credentials",
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(`BOG token request failed: ${response.status} ${JSON.stringify(data)}`);
  }

  if (!data.access_token) {
    throw new Error(`BOG token response missing access_token: ${JSON.stringify(data)}`);
  }

  return data.access_token;
}

async function createBogOrder({ env, request, reservation, amount }) {
  const accessToken = await getBogAccessToken(env);
  const requestUrl = new URL(request.url);
  const origin = requestUrl.origin;
  // Preview pages opt in separately; both versions keep language-specific, same-origin returns.
  const testReturn = requestUrl.searchParams.get("return_page") === "test";
  const resultPrefix = testReturn ? "testreservation" : "reservation";
  const resultSuffix = requestUrl.searchParams.get("lang") === "ka" ? "ge" : "";
  const buyerName = `${reservation.first_name || ""} ${reservation.last_name || ""}`.trim();

  const payload = {
    callback_url: `${origin}/api/bog/callback`,
    external_order_id: reservation.id,
    ttl: CHECKOUT_TTL_MINUTES,
    purchase_units: {
      currency: "GEL",
      total_amount: amount,
      basket: [
        {
          product_id: "reservation-deposit",
          description: `Reserve Restaurant deposit for ${reservation.booking_date} ${reservation.booking_time}`,
          quantity: 1,
          unit_price: amount,
          total_price: amount,
        },
      ],
    },
    redirect_urls: {
      success: `${origin}/${resultPrefix}-success${resultSuffix}.html?reservationId=${encodeURIComponent(reservation.id)}`,
      fail: `${origin}/${resultPrefix}-failed${resultSuffix}.html?reservationId=${encodeURIComponent(reservation.id)}`,
    },
    buyer: {
      full_name: buyerName || undefined,
      masked_email: maskEmail(reservation.email),
      masked_phone: maskPhone(reservation.phone),
    },
  };

  const response = await fetch("https://api.bog.ge/payments/v1/ecommerce/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${accessToken}`,
      "Accept-Language": "en",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(`BOG order creation failed: ${response.status} ${JSON.stringify(data)}`);
  }

  const orderId = data?.id || null;
  const redirectUrl = data?._links?.redirect?.href || null;
  const detailsUrl = data?._links?.details?.href || null;

  if (!orderId || !redirectUrl) {
    throw new Error(`BOG order response missing required fields: ${JSON.stringify(data)}`);
  }

  return {
    orderId,
    redirectUrl,
    detailsUrl,
  };
}

export async function onRequestPost(context) {
  if (PUBLIC_BOOKING_PAUSED) return pausedCheckout(context.request);
  return createReservation(context);
}

// Test mode is a server-only option; public request fields cannot change the price.
export async function createReservation(context, { testBooking = false } = {}) {
  try {
    const { DB } = context.env;
    const body = await context.request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return json({ ok: false, error: "Invalid JSON body." }, 400);
    }

    const firstName = String(body.first_name || "").trim();
    const lastName = String(body.last_name || "").trim();
    const email = String(body.email || "").trim();
    const phone = String(body.phone || "").trim();
    const bookingDate = String(body.booking_date || "").trim();
    const bookingTime = String(body.booking_time || "").trim();
    const guests = Number(body.guests);
    const requests = (testBooking ? "TEST BOOKING - 1 GEL per person. " : "") + String(body.requests || "").trim();

    if (!firstName || !lastName || !email || !phone || !bookingDate || !bookingTime || !guests) {
      return json({ ok: false, error: "Missing required fields." }, 400);
    }

    if (!isValidEmail(email)) {
      return json({ ok: false, error: "Invalid email format." }, 400);
    }

    if (!isValidDate(bookingDate)) {
      return json({ ok: false, error: "Invalid date format." }, 400);
    }

    if (!isValidTimeSlotFormat(bookingTime)) {
      return json({ ok: false, error: "Invalid time format." }, 400);
    }

    if (!Number.isInteger(guests) || guests < 1 || guests > 6) {
      return json({ ok: false, error: "Invalid guest count." }, 400);
    }

    if (bookingTime < OPEN_TIME) {
      return json({ ok: false, error: `Reservations start from ${OPEN_TIME}.` }, 400);
    }

    if (bookingTime > CLOSE_TIME) {
      return json({ ok: false, error: `Reservations are available until ${CLOSE_TIME}.` }, 400);
    }

    const selectedDateTime = parseDateTime(bookingDate, bookingTime);
    if (Number.isNaN(selectedDateTime.getTime())) {
      return json({ ok: false, error: "Invalid date/time." }, 400);
    }

    const depositAmount = guests * (testBooking ? 1 : DEPOSIT_PER_PERSON);

    if (!Number.isFinite(depositAmount) || depositAmount <= 0) {
      return json({ ok: false, error: "Invalid deposit amount." }, 500);
    }

    const id = crypto.randomUUID();
    const opening = openBookingGuard(bookingDate, bookingTime);
    if (await bookingIsClosed(DB, opening)) {
      return json({ ok: false, error: CLOSED_BOOKING_MESSAGE, reason: "closed" }, 409);
    }
    let createdAt;
    let reserved = false;

    for (let attempt = 0; attempt < CAPACITY_WRITE_ATTEMPTS; attempt += 1) {
      const now = new Date();
      const { reservations, guard } = await readCapacitySnapshot(DB, bookingDate, null, now);
      const availability = canFitReservation({
        dateStr: bookingDate,
        timeStr: bookingTime,
        guests,
        reservations,
        now,
      });

      if (!availability.available) {
        return json({ ok: false, error: availabilityReasonToMessage(availability.reason) }, 409);
      }

      createdAt = new Date().toISOString();

      const result = await DB.prepare(`
        INSERT INTO reservations (
          id,
          first_name,
          last_name,
          email,
          phone,
          booking_date,
          booking_time,
          guests,
          requests,
          deposit_amount,
          currency,
          status,
          payment_status,
          payment_provider,
          payment_ref,
          payment_order_id,
          paid_at,
          callback_received_at,
          callback_payload,
          created_at,
          updated_at
        ) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        WHERE ${guard.sql} AND ${opening.sql}
      `).bind(
        id,
        firstName,
        lastName,
        email,
        phone,
        bookingDate,
        bookingTime,
        guests,
        requests || null,
        depositAmount,
        "GEL",
        "pending_payment",
        "created",
        "bog",
        null,
        null,
        null,
        null,
        null,
        createdAt,
        createdAt,
        ...guard.values,
        ...opening.values
      ).run();

      if (Number(result.meta?.changes) === 1) {
        reserved = true;
        break;
      }
      if (await bookingIsClosed(DB, opening)) {
        return json({ ok: false, error: CLOSED_BOOKING_MESSAGE, reason: "closed" }, 409);
      }
    }

    if (!reserved) {
      return json({ ok: false, error: "Availability changed. Please select your time again." }, 409);
    }

    try {
      const bogOrder = await createBogOrder({
        env: context.env,
        request: context.request,
        reservation: {
          id,
          first_name: firstName,
          last_name: lastName,
          email,
          phone,
          booking_date: bookingDate,
          booking_time: bookingTime,
          guests,
        },
        amount: depositAmount,
      });

      // Never expose a checkout whose payment lifespan can outlast its hold.
      // The remaining two minutes also allow for a delayed bank callback.
      if (Date.now() - Date.parse(createdAt) > MAX_CHECKOUT_SETUP_MS) {
        throw new Error("Payment setup took too long. Please try again.");
      }

      const orderAttached = await DB.prepare(`
        UPDATE reservations
        SET
          payment_provider = ?,
          payment_order_id = ?,
          updated_at = ?
        WHERE id = ? AND status = 'pending_payment' AND payment_provider = 'bog' AND paid_at IS NULL
          AND booking_date IS ? AND booking_time IS ? AND guests IS ? AND created_at IS ?
          AND (payment_order_id IS NULL OR payment_order_id = ?)
      `).bind(
        "bog",
        bogOrder.orderId,
        new Date().toISOString(),
        id,
        bookingDate,
        bookingTime,
        guests,
        createdAt,
        bogOrder.orderId
      ).run();

      if (Number(orderAttached.meta?.changes) !== 1 || Date.now() - Date.parse(createdAt) > MAX_CHECKOUT_SETUP_MS) {
        throw new Error("Reservation changed during payment setup. Please try again.");
      }

      return json({
        ok: true,
        reservationId: id,
        depositRequired: true,
        depositAmount,
        redirectUrl: bogOrder.redirectUrl,
      });
    } catch (bogError) {
      await DB.prepare(`
        UPDATE reservations
        SET
          status = ?,
          payment_status = ?,
          payment_provider = ?,
          updated_at = ?
        WHERE id = ? AND status = 'pending_payment' AND paid_at IS NULL
      `).bind(
        "payment_failed",
        "rejected",
        "bog",
        new Date().toISOString(),
        id
      ).run();

      return json(
        {
          ok: false,
          error: "Failed to initialize payment.",
          details: String(bogError?.message || bogError),
        },
        500
      );
    }
  } catch (error) {
    return json(
      {
        ok: false,
        error: "Server error.",
        details: String(error),
      },
      500
    );
  }
}

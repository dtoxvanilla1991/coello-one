import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { deliveryAddressSchema } from "@config/deliveryAddress";
import { checkoutCartSchema, CheckoutCartChangedError } from "@services/checkoutCart";
import {
  bindCheckoutAttempt,
  CheckoutAttemptExpiredError,
  reserveCheckoutAttempt,
} from "@services/checkoutAttempt";
import { getStripeClient } from "@utils/stripe";

const DEFAULT_RETURN_HOST = "http://localhost:3000";
const checkoutRequestSchema = checkoutCartSchema.extend({ deliveryAddress: deliveryAddressSchema });

function getCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;

  const needle = `${name}=`;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(needle)) {
      return decodeURIComponent(trimmed.slice(needle.length));
    }
  }
  return null;
}

function resolveLocaleForMetadata(request: NextRequest): string {
  const headerLocale = request.headers.get("x-locale");
  const cookieLocale = getCookieValue(request.headers.get("cookie"), "NEXT_LOCALE");
  return headerLocale ?? cookieLocale ?? "en-GB";
}

function resolveReturnUrl(): string {
  const configuredOrigin = process.env.NEXT_PUBLIC_APP_URL;
  if (!configuredOrigin && process.env.NODE_ENV === "production") {
    throw new Error("NEXT_PUBLIC_APP_URL is required for checkout.");
  }

  const origin = configuredOrigin ?? DEFAULT_RETURN_HOST;
  if (!URL.canParse(origin)) {
    throw new Error("NEXT_PUBLIC_APP_URL must be a valid origin.");
  }
  const url = new URL(origin);
  const isLocalHttp =
    process.env.NODE_ENV !== "production" &&
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !isLocalHttp) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("NEXT_PUBLIC_APP_URL must be a secure origin without a path or credentials.");
  }
  return `${url.origin}/return?session_id={CHECKOUT_SESSION_ID}`;
}

export async function POST(request: NextRequest) {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || (!secretKey.startsWith("sk_test_") && !secretKey.startsWith("rk_test_"))) {
    console.error("Checkout is disabled until live pricing and inventory are ready.");
    return NextResponse.json({ error: "Checkout is currently unavailable." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 });
  }
  const parsed = checkoutRequestSchema.safeParse(body);
  const idempotencyKey = request.headers.get("idempotency-key");
  if (!parsed.success || !idempotencyKey || !/^[0-9a-f-]{36}$/i.test(idempotencyKey)) {
    return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 });
  }

  try {
    const locale = resolveLocaleForMetadata(request);
    const returnUrl = resolveReturnUrl();
    const attemptId = idempotencyKey.toLowerCase();
    const reservation = await reserveCheckoutAttempt(attemptId, parsed.data, (cart) => ({
      ui_mode: "embedded_page",
      mode: "payment",
      allowed_payment_method_types: ["card"],
      wallet_options: { link: { display: "never" } },
      currency: "gbp",
      adaptive_pricing: { enabled: false },
      automatic_tax: { enabled: false },
      metadata: {
        locale,
        checkoutAttemptId: attemptId,
        cartItemCount: String(cart.items.reduce((count, item) => count + item.quantity, 0)),
        deliveryAddressVersion: "coello-v1",
      },
      shipping_options: [
        {
          shipping_rate_data: {
            type: "fixed_amount",
            display_name: "Standard Shipping",
            fixed_amount: { amount: cart.shipping, currency: "gbp" },
          },
        },
      ],
      line_items: cart.items.map((item) => ({
        price_data: {
          currency: "gbp",
          unit_amount: item.unitAmount,
          product_data: {
            name: item.name,
            ...(item.description ? { description: item.description } : {}),
            metadata: { inventory_item_id: String(item.inventoryId) },
          },
        },
        quantity: item.quantity,
      })),
      return_url: returnUrl,
    }));
    const stripe = getStripeClient();
    if (
      !reservation.sessionId &&
      (!Number.isSafeInteger(reservation.ageSeconds) ||
        reservation.ageSeconds < 0 ||
        reservation.ageSeconds >= 23 * 60 * 60)
    ) {
      throw new Error("Unbound checkout attempt is too old for an automatic Stripe retry.");
    }
    let sessionId = reservation.sessionId;
    if (!sessionId) {
      const created = await stripe.checkout.sessions.create(reservation.params, {
        idempotencyKey: attemptId,
      });
      if (
        !created.id ||
        created.livemode !== false ||
        created.metadata?.checkoutAttemptId !== attemptId ||
        created.metadata.deliveryAddressVersion !== "coello-v1"
      ) {
        throw new Error("Created Stripe session does not match the test checkout attempt.");
      }
      sessionId = created.id;
      await bindCheckoutAttempt(attemptId, sessionId);
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (
      session.id !== sessionId ||
      session.livemode !== false ||
      session.metadata?.checkoutAttemptId !== attemptId ||
      session.metadata.deliveryAddressVersion !== "coello-v1" ||
      session.shipping_address_collection != null
    ) {
      throw new Error("Stripe session does not match the test checkout attempt.");
    }
    if (
      reservation.state === "paid" &&
      (session.status !== "complete" || session.payment_status !== "paid")
    ) {
      throw new Error("Paid checkout attempt does not match the current Stripe session.");
    }
    if (session.status === "complete") {
      return NextResponse.json({ completedSessionId: session.id });
    }
    if (session.status !== "open") {
      throw new CheckoutCartChangedError("Checkout session is no longer open.");
    }

    if (!session.client_secret) {
      throw new Error("Embedded checkout session is missing a client secret");
    }

    return NextResponse.json({ clientSecret: session.client_secret, sessionId: session.id });
  } catch (error) {
    if (error instanceof CheckoutAttemptExpiredError) {
      return NextResponse.json(
        { error: "The checkout session has expired.", code: "attempt_expired" },
        { status: 409 },
      );
    }
    if (error instanceof CheckoutCartChangedError) {
      return NextResponse.json(
        { error: "The bag has changed. Please review it again." },
        { status: 409 },
      );
    }
    if (process.env.NODE_ENV !== "test") {
      console.error("Stripe checkout session creation failed", error);
    }
    return NextResponse.json(
      { error: "Unable to initialize the checkout session." },
      { status: 500 },
    );
  }
}

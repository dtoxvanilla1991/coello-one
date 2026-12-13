import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@config/db";
import { reconcileCheckoutAttempt } from "@services/reconcileCheckoutAttempt";
import { getStripeClient } from "@utils/stripe";

const requestSchema = z
  .object({
    sessionId: z
      .string()
      .max(255)
      .regex(/^cs_test_[a-zA-Z0-9_]+$/),
  })
  .strict();
const attemptIdSchema = z.uuid();

// TEST-WAIVER: Isolated MySQL and Stripe test-mode integration covers the complete cancellation path.
export async function POST(request: NextRequest) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || (!key.startsWith("sk_test_") && !key.startsWith("rk_test_"))) {
    return NextResponse.json({ error: "Checkout is currently unavailable." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  const attemptId = attemptIdSchema.safeParse(request.headers.get("idempotency-key"));
  if (!parsed.success || !attemptId.success) {
    return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 });
  }

  const id = attemptId.data.toLowerCase();
  const sessionId = parsed.data.sessionId;
  try {
    const [attempt] = await db<{ sessionId: string | null }[]>`
      SELECT session_id AS sessionId FROM checkout_attempts WHERE id = ${id}
    `;
    if (!attempt || attempt.sessionId !== sessionId) {
      return NextResponse.json({ error: "Checkout attempt not found." }, { status: 404 });
    }

    const stripe = getStripeClient();
    const retrieve = async () => {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (
        session.id !== sessionId ||
        session.livemode !== false ||
        session.metadata?.checkoutAttemptId !== id ||
        session.metadata.deliveryAddressVersion !== "coello-v1" ||
        session.shipping_address_collection != null
      ) {
        throw new Error("Stripe session does not match the test checkout attempt.");
      }
      return session;
    };

    let session = await retrieve();
    if (session.status === "open") {
      try {
        await stripe.checkout.sessions.expire(sessionId);
      } catch (error) {
        console.error("Unable to expire checkout session; checking its current state", error);
      }
      session = await retrieve();
    }

    const expired = session.status === "expired" && session.payment_status === "unpaid";
    const paid = session.status === "complete" && session.payment_status === "paid";
    if (!expired && !paid) {
      return NextResponse.json({ error: "Checkout could not be safely closed." }, { status: 409 });
    }
    const result = await reconcileCheckoutAttempt(id, retrieve);
    if (expired && result === "released") {
      return NextResponse.json({ status: "released" });
    }
    if (paid && result === "paid") {
      return NextResponse.json({ status: "paid", sessionId });
    }
    throw new Error("Checkout state does not match the Stripe session.");
  } catch (error) {
    console.error("Unable to resolve checkout before changing the delivery address", error);
    return NextResponse.json({ error: "Unable to safely close checkout." }, { status: 500 });
  }
}

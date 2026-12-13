import "server-only";

import type Stripe from "stripe";
import { db } from "@config/db";
import { applyCheckoutInventory } from "@services/checkoutInventory";
import { upsertCheckoutOrderSnapshot } from "@services/checkoutOrderSnapshot";

export type ReconciliationResult =
  "open" | "payment_pending" | "unbound" | "review" | "paid" | "released";

// TEST-WAIVER: MySQL integration tests exercise provider outcomes and transactional recovery.
export async function reconcileCheckoutAttempt(
  id: string,
  retrieveSession: (id: string) => Promise<Stripe.Checkout.Session>,
): Promise<ReconciliationResult> {
  const [attempt] = await db<{ sessionId: string | null; state: "held" | "paid" | "released" }[]>`
    SELECT session_id AS sessionId, state FROM checkout_attempts WHERE id = ${id}
  `;
  if (!attempt) throw new Error("Checkout attempt was not found.");
  if (attempt.state !== "held") return attempt.state;
  if (!attempt.sessionId) return "unbound";

  const session = await retrieveSession(attempt.sessionId);
  if (
    session.id !== attempt.sessionId ||
    session.livemode ||
    session.metadata?.checkoutAttemptId !== id
  ) {
    throw new Error("Stripe session does not match the test checkout attempt.");
  }
  const expired = session.status === "expired" && session.payment_status === "unpaid";
  const paid = session.status === "complete" && session.payment_status === "paid";
  if (expired || paid) {
    return db.begin(async (tx) => {
      await applyCheckoutInventory(
        tx,
        session,
        expired ? "checkout.session.expired" : "checkout.session.completed",
        session.livemode,
      );
      await upsertCheckoutOrderSnapshot(tx, session);
      const [current] = await tx<{ state: "held" | "paid" | "released" }[]>`
        SELECT state FROM checkout_attempts WHERE id = ${id}
      `;
      if (!current || current.state === "held") {
        throw new Error("Checkout reservation was not reconciled.");
      }
      return current.state;
    });
  }
  if (session.status === "open") return "open";
  if (session.status === "complete" && session.payment_status === "unpaid") {
    const [failure] = await db<{ found: number }[]>`
      SELECT 1 AS found FROM stripe_order_events
      WHERE session_id = ${session.id}
        AND event_type = 'checkout.session.async_payment_failed'
        AND processed_at IS NOT NULL
      LIMIT 1
    `;
    if (failure) return "review";
    return "payment_pending";
  }
  return "review";
}

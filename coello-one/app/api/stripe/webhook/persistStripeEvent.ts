import "server-only";

import type Stripe from "stripe";
import { db } from "@config/db";
import { applyCheckoutInventory } from "@services/checkoutInventory";
import { upsertCheckoutOrderSnapshot } from "@services/checkoutOrderSnapshot";

type StripeOrderRow = {
  session_id: string;
  status: string | null;
  payment_status: string | null;
  currency: string | null;
  amount_total: number | null;
  customer_email: string | null;
  locale: string | null;
  payment_failed: number;
  updated_at: Date | null;
  created_at: Date | null;
};

export type StripeOrderEventRow = {
  stripe_event_id: string;
  session_id: string | null;
  event_type: string;
  stripe_created: number;
  payload_json: string;
  received_at: Date | null;
};

export type CheckoutOrderSnapshot = {
  sessionId: string;
  status: string | null;
  paymentStatus: string | null;
  currency: string | null;
  amountTotal: number | null;
  customerEmail: string | null;
  locale: string | null;
  paymentFailed: boolean;
  updatedAt: string | null;
  createdAt: string | null;
  events: Array<{ type: string; created: number }>;
};

function normalizeSessionId(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function toIso(value: Date | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value.toISOString();
}

// TEST-WAIVER: MySQL integration tests exercise upsert ordering and locking; mocked SQL cannot.
export async function persistStripeWebhookEvent(event: Stripe.Event): Promise<void> {
  const stripeEventId = event.id;
  const stripeCreated = event.created;
  const eventType = event.type;

  let sessionId: string | null = null;
  if (eventType.startsWith("checkout.session.")) {
    sessionId = normalizeSessionId((event.data.object as { id?: unknown }).id);
  }

  const payloadJson = JSON.stringify(event);

  await db.begin(async (tx) => {
    await tx`
    INSERT INTO stripe_order_events (
      stripe_event_id,
      session_id,
      event_type,
      stripe_created,
      payload_json
    )
    VALUES (
      ${stripeEventId},
      ${sessionId},
      ${eventType},
      ${stripeCreated},
      ${payloadJson}
    )
    ON DUPLICATE KEY UPDATE
      stripe_event_id = VALUES(stripe_event_id)
  `;

    const [storedEvent] = await tx<
      { processedAt: Date | null }[]
    >`SELECT processed_at AS processedAt FROM stripe_order_events WHERE stripe_event_id = ${stripeEventId} FOR UPDATE`;
    if (!storedEvent) {
      throw new Error("Persisted Stripe event was not found.");
    }
    if (storedEvent.processedAt !== null) {
      return;
    }

    if (sessionId) {
      const session = event.data.object as Stripe.Checkout.Session;
      await applyCheckoutInventory(tx, session, event.type, event.livemode);
      await upsertCheckoutOrderSnapshot(tx, session);
    }

    await tx`UPDATE stripe_order_events SET processed_at = CURRENT_TIMESTAMP WHERE stripe_event_id = ${stripeEventId}`;
  });
}

export async function getCheckoutOrderSnapshot(
  sessionId: string,
): Promise<CheckoutOrderSnapshot | null> {
  const [orderRow] = (await db`
    SELECT
      session_id,
      status,
      payment_status,
      currency,
      amount_total,
      customer_email,
      locale,
      EXISTS (
        SELECT 1 FROM stripe_order_events
        WHERE stripe_order_events.session_id = stripe_orders.session_id
          AND event_type = 'checkout.session.async_payment_failed'
          AND processed_at IS NOT NULL
      ) AS payment_failed,
      updated_at,
      created_at
    FROM stripe_orders
    WHERE session_id = ${sessionId}
    LIMIT 1
  `) as StripeOrderRow[];

  if (!orderRow) {
    return null;
  }

  const eventRows = (await db`
    SELECT
      stripe_event_id,
      session_id,
      event_type,
      stripe_created,
      payload_json,
      received_at
    FROM stripe_order_events
    WHERE session_id = ${sessionId}
    ORDER BY stripe_created DESC
    LIMIT 25
  `) as StripeOrderEventRow[];

  return {
    sessionId: orderRow.session_id,
    status: orderRow.status,
    paymentStatus: orderRow.payment_status,
    currency: orderRow.currency,
    amountTotal: orderRow.amount_total,
    customerEmail: orderRow.customer_email,
    locale: orderRow.locale,
    paymentFailed: Number(orderRow.payment_failed) === 1,
    updatedAt: toIso(orderRow.updated_at),
    createdAt: toIso(orderRow.created_at),
    events: eventRows.map((row) => ({ type: row.event_type, created: row.stripe_created })),
  };
}

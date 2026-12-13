import { describe, expect, it } from "bun:test";
import type Stripe from "stripe";

const describeDb = process.env.WEBHOOK_DB_TESTS === "1" ? describe : describe.skip;

describeDb("Stripe webhook persistence with MySQL", () => {
  it("handles concurrent retries, legacy events and transaction failures", async () => {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "")
    ) {
      throw new Error("Webhook database tests require the isolated local coello_test database.");
    }

    const { db } = await import("@config/db");
    const { persistStripeWebhookEvent, getCheckoutOrderSnapshot } =
      await import("./persistStripeEvent");
    const eventId = `evt_local_test_${crypto.randomUUID()}`;
    const sessionId = `cs_local_test_${crypto.randomUUID()}`;
    const successEventId = `evt_local_test_${crypto.randomUUID()}`;
    const successSessionId = `cs_local_test_${crypto.randomUUID()}`;
    const legacyEventId = `evt_local_test_${crypto.randomUUID()}`;
    const legacySessionId = `cs_local_test_${crypto.randomUUID()}`;
    const otherEventId = `evt_local_test_${crypto.randomUUID()}`;
    const failedSessionId = `cs_local_test_${crypto.randomUUID()}`;
    const orderingSessions = Array.from(
      { length: 3 },
      () => `cs_local_test_${crypto.randomUUID()}`,
    );
    const event = {
      id: eventId,
      created: 1700000000,
      type: "checkout.session.completed",
      data: { object: { id: sessionId, amount_total: 2147483648 } },
    } as Stripe.Event;

    try {
      const indexes = await db<
        { indexName: string; columnName: string; nonUnique: number }[]
      >`SELECT index_name AS indexName, column_name AS columnName, non_unique AS nonUnique
        FROM information_schema.statistics
        WHERE table_schema = DATABASE()
          AND table_name IN ('stripe_orders', 'stripe_order_events')
          AND index_name NOT IN ('PRIMARY', 'id')
        ORDER BY index_name`;
      expect(
        indexes.map(({ indexName, columnName, nonUnique }) => [indexName, columnName, nonUnique]),
      ).toEqual([
        ["stripe_order_events_event_id_unique", "stripe_event_id", 0],
        ["stripe_order_events_session_idx", "session_id", 1],
        ["stripe_orders_session_id_unique", "session_id", 0],
      ]);

      const successfulEvent = {
        ...event,
        id: successEventId,
        data: { object: { id: successSessionId, amount_total: 1200 } },
      } as Stripe.Event;
      await Promise.all([
        persistStripeWebhookEvent(successfulEvent),
        persistStripeWebhookEvent(successfulEvent),
      ]);
      const savedEvents =
        await db`SELECT stripe_event_id FROM stripe_order_events WHERE stripe_event_id = ${successEventId}`;
      const savedOrders =
        await db`SELECT amount_total FROM stripe_orders WHERE session_id = ${successSessionId}`;
      expect(savedEvents).toHaveLength(1);
      expect(savedOrders).toHaveLength(1);
      expect(savedOrders[0].amount_total).toBe(1200);

      await db`UPDATE stripe_orders SET amount_total = 1300 WHERE session_id = ${successSessionId}`;
      await persistStripeWebhookEvent(successfulEvent);
      const afterReplay =
        await db`SELECT amount_total FROM stripe_orders WHERE session_id = ${successSessionId}`;
      expect(afterReplay[0].amount_total).toBe(1300);

      const legacyEvent = {
        ...event,
        id: legacyEventId,
        data: { object: { id: legacySessionId, amount_total: 1400 } },
      } as Stripe.Event;
      const legacyPayload = JSON.stringify(legacyEvent);
      await db`INSERT INTO stripe_order_events (stripe_event_id, session_id, event_type, stripe_created, payload_json)
        VALUES (${legacyEventId}, ${legacySessionId}, ${legacyEvent.type}, ${legacyEvent.created}, ${legacyPayload})`;
      await persistStripeWebhookEvent(legacyEvent);
      const legacyRows =
        await db`SELECT processed_at FROM stripe_order_events WHERE stripe_event_id = ${legacyEventId}`;
      const legacyOrders =
        await db`SELECT amount_total FROM stripe_orders WHERE session_id = ${legacySessionId}`;
      expect(legacyRows[0].processed_at).not.toBeNull();
      expect(legacyOrders[0].amount_total).toBe(1400);

      const otherEvent = {
        ...event,
        id: otherEventId,
        type: "payment_intent.succeeded",
        data: { object: { id: "pi_local_test" } },
      } as Stripe.Event;
      await persistStripeWebhookEvent(otherEvent);
      await persistStripeWebhookEvent(otherEvent);
      const otherRows =
        await db`SELECT session_id, processed_at FROM stripe_order_events WHERE stripe_event_id = ${otherEventId}`;
      expect(otherRows).toHaveLength(1);
      expect(otherRows[0].session_id).toBeNull();
      expect(otherRows[0].processed_at).not.toBeNull();

      if (event.type !== "checkout.session.completed") throw new Error("Unexpected test event.");
      const failedEvent = {
        ...event,
        id: `evt_local_test_${crypto.randomUUID()}`,
        type: "checkout.session.async_payment_failed",
        data: {
          object: { id: failedSessionId, status: "complete", payment_status: "unpaid" },
        },
      } as Stripe.Event;
      await persistStripeWebhookEvent(failedEvent);
      expect(await getCheckoutOrderSnapshot(failedSessionId)).toMatchObject({
        paymentStatus: "unpaid",
        paymentFailed: true,
      });
      await persistStripeWebhookEvent({
        ...failedEvent,
        id: `evt_local_test_${crypto.randomUUID()}`,
        type: "checkout.session.async_payment_succeeded",
        data: { object: { id: failedSessionId, status: "complete", payment_status: "paid" } },
      } as Stripe.Event);
      expect(await getCheckoutOrderSnapshot(failedSessionId)).toMatchObject({
        paymentStatus: "paid",
        paymentFailed: true,
      });

      for (const [index, orderSessionId] of orderingSessions.entries()) {
        const paidSession: Stripe.Checkout.Session = {
          ...event.data.object,
          id: orderSessionId,
          status: "complete",
          payment_status: "paid",
          currency: "gbp",
          amount_total: 2500,
          metadata: { locale: "en-GB" },
        };
        const unpaidSession: Stripe.Checkout.Session = {
          ...event.data.object,
          id: orderSessionId,
          status: "complete",
          payment_status: "unpaid",
          currency: "gbp",
          amount_total: 2000,
          metadata: { locale: "es-ES" },
        };
        const paid = {
          ...event,
          id: `evt_local_test_${crypto.randomUUID()}`,
          type: "checkout.session.completed",
          data: { object: paidSession },
        } as Stripe.Event;
        const unpaid = {
          ...event,
          id: `evt_local_test_${crypto.randomUUID()}`,
          type: "checkout.session.completed",
          data: { object: unpaidSession },
        } as Stripe.Event;
        if (index === 0) {
          await persistStripeWebhookEvent(paid);
          await persistStripeWebhookEvent(unpaid);
        } else if (index === 1) {
          await persistStripeWebhookEvent(unpaid);
          await persistStripeWebhookEvent(paid);
        } else {
          await Promise.all([persistStripeWebhookEvent(paid), persistStripeWebhookEvent(unpaid)]);
        }

        const orders = await db<
          {
            status: string;
            payment_status: string;
            amount_total: number;
            locale: string;
          }[]
        >`SELECT status, payment_status, amount_total, locale
          FROM stripe_orders WHERE session_id = ${orderSessionId}`;
        expect(orders).toHaveLength(1);
        expect(orders[0]).toMatchObject({
          status: "complete",
          payment_status: "paid",
          amount_total: 2500,
          locale: "en-GB",
        });
        const orderedEvents = await db<
          { processed_at: Date | null }[]
        >`SELECT processed_at FROM stripe_order_events
          WHERE session_id = ${orderSessionId}`;
        expect(orderedEvents).toHaveLength(2);
        expect(orderedEvents.every((row) => row.processed_at !== null)).toBe(true);
      }

      await expect(persistStripeWebhookEvent(event)).rejects.toThrow("Out of range value");
      const rows =
        await db`SELECT stripe_event_id FROM stripe_order_events WHERE stripe_event_id = ${eventId}`;
      expect(rows).toHaveLength(0);
    } finally {
      await db`DELETE FROM stripe_order_events WHERE stripe_event_id = ${eventId}`;
      await db`DELETE FROM stripe_order_events WHERE stripe_event_id = ${successEventId}`;
      await db`DELETE FROM stripe_order_events WHERE stripe_event_id = ${legacyEventId}`;
      await db`DELETE FROM stripe_order_events WHERE stripe_event_id = ${otherEventId}`;
      await db`DELETE FROM stripe_orders WHERE session_id = ${sessionId}`;
      await db`DELETE FROM stripe_orders WHERE session_id = ${successSessionId}`;
      await db`DELETE FROM stripe_orders WHERE session_id = ${legacySessionId}`;
      await db`DELETE FROM stripe_order_events WHERE session_id = ${failedSessionId}`;
      await db`DELETE FROM stripe_orders WHERE session_id = ${failedSessionId}`;
      for (const orderSessionId of orderingSessions) {
        await db`DELETE FROM stripe_order_events WHERE session_id = ${orderSessionId}`;
        await db`DELETE FROM stripe_orders WHERE session_id = ${orderSessionId}`;
      }
    }
  });
});

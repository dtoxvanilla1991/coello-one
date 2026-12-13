import { describe, expect, it } from "bun:test";
import type Stripe from "stripe";

const describeDb = process.env.INVENTORY_DB_TESTS === "1" ? describe : describe.skip;

describeDb("checkout reservations with MySQL", () => {
  it("holds stock atomically, reuses attempts and allocates a paid event once", async () => {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "")
    ) {
      throw new Error("Reservation tests require the isolated local coello_test database.");
    }

    const { db } = await import("@config/db");
    const { reserveCheckoutAttempt, bindCheckoutAttempt, CheckoutAttemptExpiredError } =
      await import("./checkoutAttempt");
    const { reconcileCheckoutAttempt } = await import("./reconcileCheckoutAttempt");
    const { persistStripeWebhookEvent } = await import("@/api/stripe/webhook/persistStripeEvent");
    const slug = `reservation-test-${crypto.randomUUID()}`;
    const attempts = Array.from({ length: 6 }, () => crypto.randomUUID());
    const sessionId = `cs_test_${crypto.randomUUID()}`;
    const expiringSessionId = `cs_test_${crypto.randomUUID()}`;
    const recoverySessionId = `cs_test_${crypto.randomUUID()}`;
    const paidRecoverySessionId = `cs_test_${crypto.randomUUID()}`;
    const eventIds = Array.from({ length: 6 }, () => `evt_test_${crypto.randomUUID()}`);
    const item = {
      productSlug: slug,
      fit: "male" as const,
      color: "Test",
      size: "M",
      quantity: 1,
      reviewedUnitAmount: 4500,
    };
    const cart = {
      items: [item],
      reviewedSubtotal: 4500,
      reviewedShipping: 500,
      deliveryAddress: {
        name: "Test Customer",
        line1: "1 Test Street",
        line2: "",
        city: "London",
        postcode: "SW1A 1AA",
        country: "GB" as const,
      },
    };
    const build = () => ({ mode: "payment" as const });
    let productId: number | undefined;

    try {
      await db`INSERT INTO products
        (name, slug, category, product_type, price_minor, currency_code, default_gender, default_size)
        VALUES ('Reservation test', ${slug}, 'test', 'apparel', 4500, 'GBP', 'male', 'M')`;
      const [product] = await db<{ id: number }[]>`SELECT id FROM products WHERE slug = ${slug}`;
      productId = Number(product.id);
      await db`INSERT INTO inventory_items (product_id, fit, color, size, on_hand, reserved)
        VALUES (${productId}, 'male', 'Test', 'M', 1, 0),
               (${productId}, 'male', 'Test', 'L', 0, 0)`;

      const contested = await Promise.allSettled([
        reserveCheckoutAttempt(attempts[0], cart, build),
        reserveCheckoutAttempt(attempts[1], cart, build),
      ]);
      expect(contested.filter((result) => result.status === "fulfilled")).toHaveLength(1);
      expect(contested.filter((result) => result.status === "rejected")).toHaveLength(1);
      const winner = attempts[contested.findIndex((result) => result.status === "fulfilled")];
      expect(await reserveCheckoutAttempt(winner, cart, build)).toMatchObject({
        params: { mode: "payment" },
        sessionId: null,
      });
      const [storedRequest] = await db<{ requestJson: string }[]>`
        SELECT request_json AS requestJson FROM checkout_attempts WHERE id = ${winner}
      `;
      expect(JSON.parse(storedRequest.requestJson).deliveryAddress).toEqual(cart.deliveryAddress);
      await expect(
        reserveCheckoutAttempt(winner, { ...cart, reviewedShipping: 0 }, build),
      ).rejects.toThrow();
      await expect(
        reserveCheckoutAttempt(
          winner,
          { ...cart, deliveryAddress: { ...cart.deliveryAddress, postcode: "BT1 5GS" } },
          build,
        ),
      ).rejects.toThrow();

      const [held] = await db<{ onHand: number; reserved: number }[]>`
        SELECT on_hand AS onHand, reserved FROM inventory_items
        WHERE product_id = ${productId} AND size = 'M'
      `;
      expect([Number(held.onHand), Number(held.reserved)]).toEqual([1, 1]);
      await bindCheckoutAttempt(winner, sessionId);

      const event = (id: string, amount: number): Stripe.Event =>
        JSON.parse(
          JSON.stringify({
            id,
            object: "event",
            api_version: null,
            created: 1700000000,
            livemode: false,
            pending_webhooks: 1,
            request: null,
            type: "checkout.session.completed",
            data: {
              object: {
                id: sessionId,
                status: "complete",
                payment_status: "paid",
                currency: "gbp",
                amount_total: amount,
                metadata: { checkoutAttemptId: winner, deliveryAddressVersion: "coello-v1" },
              },
            },
          }),
        );

      await expect(
        persistStripeWebhookEvent({
          ...event(`evt_test_${crypto.randomUUID()}`, 5000),
          livemode: true,
        }),
      ).rejects.toThrow("test checkout attempt");
      await expect(persistStripeWebhookEvent(event(eventIds[0], 4999))).rejects.toThrow();
      const wrongAddressMode = event(`evt_test_${crypto.randomUUID()}`, 5000);
      const wrongSession = wrongAddressMode.data.object as Stripe.Checkout.Session;
      wrongSession.shipping_address_collection = { allowed_countries: ["GB"] };
      await expect(persistStripeWebhookEvent(wrongAddressMode)).rejects.toThrow("delivery address");
      const missingAddressMarker = event(`evt_test_${crypto.randomUUID()}`, 5000);
      const sessionWithoutMarker = missingAddressMarker.data.object as Stripe.Checkout.Session;
      sessionWithoutMarker.metadata = { checkoutAttemptId: winner };
      await expect(persistStripeWebhookEvent(missingAddressMarker)).rejects.toThrow(
        "delivery address",
      );
      const missingAttemptMetadata = event(`evt_test_${crypto.randomUUID()}`, 5000);
      (missingAttemptMetadata.data.object as Stripe.Checkout.Session).metadata = null;
      await expect(persistStripeWebhookEvent(missingAttemptMetadata)).rejects.toThrow(
        "checkout attempt",
      );
      const [stillHeld] = await db<{ onHand: number; reserved: number }[]>`
        SELECT on_hand AS onHand, reserved FROM inventory_items
        WHERE product_id = ${productId} AND size = 'M'
      `;
      expect([Number(stillHeld.onHand), Number(stillHeld.reserved)]).toEqual([1, 1]);
      await Promise.all([
        persistStripeWebhookEvent(event(eventIds[1], 5000)),
        persistStripeWebhookEvent(event(eventIds[2], 5000)),
      ]);
      const [paid] = await db<{ onHand: number; reserved: number }[]>`
        SELECT on_hand AS onHand, reserved FROM inventory_items
        WHERE product_id = ${productId} AND size = 'M'
      `;
      expect([Number(paid.onHand), Number(paid.reserved)]).toEqual([0, 0]);
      const [attempt] = await db<{ state: string }[]>`
        SELECT state FROM checkout_attempts WHERE id = ${winner}
      `;
      expect(attempt.state).toBe("paid");
      expect(await reserveCheckoutAttempt(winner, cart, build)).toMatchObject({
        state: "paid",
        sessionId,
      });
      await expect(
        reserveCheckoutAttempt(winner, { ...cart, reviewedShipping: 0 }, build),
      ).rejects.toThrow();

      await db`UPDATE inventory_items SET on_hand = 1
        WHERE product_id = ${productId} AND size = 'M'`;
      await expect(
        reserveCheckoutAttempt(attempts[3], cart, () => {
          throw new Error("Cannot create session parameters");
        }),
      ).rejects.toThrow("Cannot create session parameters");
      const rolledBack = await db`SELECT id FROM checkout_attempts WHERE id = ${attempts[3]}`;
      expect(rolledBack).toHaveLength(0);
      const retries = await Promise.all([
        reserveCheckoutAttempt(attempts[2], cart, build),
        reserveCheckoutAttempt(attempts[2], cart, build),
      ]);
      expect(retries.map((retry) => retry.params)).toEqual([
        { mode: "payment" },
        { mode: "payment" },
      ]);
      const [retried] = await db<{ onHand: number; reserved: number }[]>`
        SELECT on_hand AS onHand, reserved FROM inventory_items
        WHERE product_id = ${productId} AND size = 'M'
      `;
      expect([Number(retried.onHand), Number(retried.reserved)]).toEqual([1, 1]);
      await bindCheckoutAttempt(attempts[2], expiringSessionId);
      const expiryEvent = (id: string, type: string, status: string): Stripe.Event =>
        JSON.parse(
          JSON.stringify({
            id,
            object: "event",
            created: 1700000000,
            livemode: false,
            type,
            data: {
              object: {
                id: expiringSessionId,
                status,
                payment_status: "unpaid",
                metadata: { checkoutAttemptId: attempts[2] },
              },
            },
          }),
        );
      await persistStripeWebhookEvent(
        expiryEvent(eventIds[3], "checkout.session.async_payment_failed", "complete"),
      );
      const [afterFailure] = await db<{ reserved: number }[]>`
        SELECT reserved FROM inventory_items WHERE product_id = ${productId} AND size = 'M'
      `;
      expect(Number(afterFailure.reserved)).toBe(1);
      expect(
        await reconcileCheckoutAttempt(attempts[2], async () =>
          JSON.parse(
            JSON.stringify({
              id: expiringSessionId,
              livemode: false,
              status: "complete",
              payment_status: "unpaid",
              metadata: { checkoutAttemptId: attempts[2] },
            }),
          ),
        ),
      ).toBe("review");
      await Promise.all([
        persistStripeWebhookEvent(expiryEvent(eventIds[4], "checkout.session.expired", "expired")),
        persistStripeWebhookEvent(expiryEvent(eventIds[5], "checkout.session.expired", "expired")),
      ]);
      const [released] = await db<{ onHand: number; reserved: number }[]>`
        SELECT on_hand AS onHand, reserved FROM inventory_items
        WHERE product_id = ${productId} AND size = 'M'
      `;
      expect([Number(released.onHand), Number(released.reserved)]).toEqual([1, 0]);
      await expect(reserveCheckoutAttempt(attempts[2], cart, build)).rejects.toBeInstanceOf(
        CheckoutAttemptExpiredError,
      );
      await expect(
        reserveCheckoutAttempt(attempts[2], { ...cart, reviewedShipping: 0 }, build),
      ).rejects.toBeInstanceOf(CheckoutAttemptExpiredError);
      await db`UPDATE checkout_attempts SET session_id = NULL WHERE id = ${attempts[2]}`;
      await expect(reserveCheckoutAttempt(attempts[2], cart, build)).rejects.toThrow(
        "Released checkout attempt has no Stripe session",
      );
      await db`UPDATE checkout_attempts SET session_id = ${expiringSessionId} WHERE id = ${attempts[2]}`;
      await expect(
        persistStripeWebhookEvent(
          JSON.parse(
            JSON.stringify({
              ...event(`evt_test_${crypto.randomUUID()}`, 5000),
              data: {
                object: {
                  id: expiringSessionId,
                  status: "complete",
                  payment_status: "paid",
                  currency: "gbp",
                  amount_total: 5000,
                  metadata: { checkoutAttemptId: attempts[2] },
                },
              },
            }),
          ),
        ),
      ).rejects.toThrow("released inventory");

      await reserveCheckoutAttempt(attempts[4], cart, build);
      expect(
        await reconcileCheckoutAttempt(attempts[4], async () => {
          throw new Error("Unbound attempts must not query Stripe");
        }),
      ).toBe("unbound");
      await bindCheckoutAttempt(attempts[4], recoverySessionId);
      const retrieve = (status: string, paymentStatus: string) => async () =>
        JSON.parse(
          JSON.stringify({
            id: recoverySessionId,
            livemode: false,
            status,
            payment_status: paymentStatus,
            metadata: { checkoutAttemptId: attempts[4] },
          }),
        );
      expect(await reconcileCheckoutAttempt(attempts[4], retrieve("open", "unpaid"))).toBe("open");
      expect(await reconcileCheckoutAttempt(attempts[4], retrieve("complete", "unpaid"))).toBe(
        "payment_pending",
      );
      expect(
        await reconcileCheckoutAttempt(attempts[4], retrieve("complete", "no_payment_required")),
      ).toBe("review");
      await expect(
        reconcileCheckoutAttempt(attempts[4], async () => {
          throw new Error("Stripe unavailable");
        }),
      ).rejects.toThrow("Stripe unavailable");
      const [beforeRecovery] = await db<{ reserved: number }[]>`
        SELECT reserved FROM inventory_items WHERE product_id = ${productId} AND size = 'M'
      `;
      expect(Number(beforeRecovery.reserved)).toBe(1);
      const missedExpiry = JSON.parse(
        JSON.stringify({
          id: `evt_test_${crypto.randomUUID()}`,
          object: "event",
          created: 1700000000,
          livemode: false,
          type: "checkout.session.expired",
          data: { object: await retrieve("expired", "unpaid")() },
        }),
      );
      const [recoveryResult] = await Promise.all([
        reconcileCheckoutAttempt(attempts[4], retrieve("expired", "unpaid")),
        persistStripeWebhookEvent(missedExpiry),
      ]);
      expect(recoveryResult).toBe("released");
      expect(await reconcileCheckoutAttempt(attempts[4], retrieve("expired", "unpaid"))).toBe(
        "released",
      );
      const [afterRecovery] = await db<{ reserved: number }[]>`
        SELECT reserved FROM inventory_items WHERE product_id = ${productId} AND size = 'M'
      `;
      expect(Number(afterRecovery.reserved)).toBe(0);

      await reserveCheckoutAttempt(attempts[5], cart, build);
      await bindCheckoutAttempt(attempts[5], paidRecoverySessionId);
      await persistStripeWebhookEvent(
        JSON.parse(
          JSON.stringify({
            ...expiryEvent(
              `evt_test_${crypto.randomUUID()}`,
              "checkout.session.async_payment_failed",
              "complete",
            ),
            data: {
              object: {
                id: paidRecoverySessionId,
                status: "complete",
                payment_status: "unpaid",
                metadata: { checkoutAttemptId: attempts[5], deliveryAddressVersion: "coello-v1" },
              },
            },
          }),
        ),
      );
      const retrievePaid = async () =>
        JSON.parse(
          JSON.stringify({
            id: paidRecoverySessionId,
            livemode: false,
            status: "complete",
            payment_status: "paid",
            currency: "gbp",
            amount_total: 5000,
            metadata: { checkoutAttemptId: attempts[5], deliveryAddressVersion: "coello-v1" },
          }),
        );
      expect(await reconcileCheckoutAttempt(attempts[5], retrievePaid)).toBe("paid");
      const [recovered] = await db<{ onHand: number; reserved: number; paymentStatus: string }[]>`
        SELECT i.on_hand AS onHand, i.reserved, o.payment_status AS paymentStatus
        FROM inventory_items i JOIN stripe_orders o ON o.session_id = ${paidRecoverySessionId}
        WHERE i.product_id = ${productId} AND i.size = 'M'
      `;
      expect([
        Number(recovered.onHand),
        Number(recovered.reserved),
        recovered.paymentStatus,
      ]).toEqual([0, 0, "paid"]);
      await persistStripeWebhookEvent({
        ...event(`evt_test_${crypto.randomUUID()}`, 5000),
        data: { object: await retrievePaid() },
      });
      const [afterPaidWebhook] = await db<{ onHand: number; reserved: number }[]>`
        SELECT on_hand AS onHand, reserved FROM inventory_items
        WHERE product_id = ${productId} AND size = 'M'
      `;
      expect([Number(afterPaidWebhook.onHand), Number(afterPaidWebhook.reserved)]).toEqual([0, 0]);
    } finally {
      await db`DELETE FROM stripe_order_events WHERE session_id = ${sessionId}`;
      await db`DELETE FROM stripe_orders WHERE session_id = ${sessionId}`;
      await db`DELETE FROM stripe_order_events WHERE session_id = ${expiringSessionId}`;
      await db`DELETE FROM stripe_orders WHERE session_id = ${expiringSessionId}`;
      await db`DELETE FROM stripe_order_events WHERE session_id = ${recoverySessionId}`;
      await db`DELETE FROM stripe_orders WHERE session_id = ${recoverySessionId}`;
      await db`DELETE FROM stripe_order_events WHERE session_id = ${paidRecoverySessionId}`;
      await db`DELETE FROM stripe_orders WHERE session_id = ${paidRecoverySessionId}`;
      for (const id of attempts) {
        await db`DELETE FROM checkout_attempt_items WHERE attempt_id = ${id}`;
        await db`DELETE FROM checkout_attempts WHERE id = ${id}`;
      }
      if (productId !== undefined) {
        await db`DELETE FROM inventory_items WHERE product_id = ${productId}`;
        await db`DELETE FROM products WHERE id = ${productId} AND slug = ${slug}`;
      }
    }
  });
});

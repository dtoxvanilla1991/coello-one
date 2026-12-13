import { describe, expect, it } from "bun:test";
import { NextRequest } from "next/server";
import Stripe from "stripe";

const describeDb = process.env.WEBHOOK_DB_TESTS === "1" ? describe : describe.skip;

describeDb("signed Stripe webhook with MySQL", () => {
  it("allocates a reserved item only after a valid paid event", async () => {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "")
    ) {
      throw new Error("Webhook tests require the isolated local coello_test database.");
    }

    const originalKey = process.env.STRIPE_SECRET_KEY;
    const originalWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    const webhookSecret = "whsec_synthetic_test";
    process.env.STRIPE_SECRET_KEY = "sk_test_synthetic";
    process.env.STRIPE_WEBHOOK_SECRET = webhookSecret;
    const { db } = await import("@config/db");
    const { reserveCheckoutAttempt, bindCheckoutAttempt } =
      await import("@services/checkoutAttempt");
    const { POST } = await import("./route");
    const stripe = new Stripe("sk_test_synthetic");
    const slug = `signed-reservation-${crypto.randomUUID()}`;
    const attemptId = crypto.randomUUID();
    const sessionId = `cs_test_${crypto.randomUUID()}`;
    let productId: number | undefined;

    try {
      await db`INSERT INTO products
        (name, slug, category, product_type, price_minor, currency_code, default_gender, default_size)
        VALUES ('Signed event test', ${slug}, 'test', 'apparel', 4500, 'GBP', 'male', 'M')`;
      const [product] = await db<{ id: number }[]>`SELECT id FROM products WHERE slug = ${slug}`;
      productId = Number(product.id);
      await db`INSERT INTO inventory_items (product_id, fit, color, size, on_hand, reserved)
        VALUES (${productId}, 'male', 'Test', 'M', 1, 0)`;
      await reserveCheckoutAttempt(
        attemptId,
        {
          items: [
            {
              productSlug: slug,
              fit: "male",
              color: "Test",
              size: "M",
              quantity: 1,
              reviewedUnitAmount: 4500,
            },
          ],
          reviewedSubtotal: 4500,
          reviewedShipping: 500,
          deliveryAddress: {
            name: "Test Customer",
            line1: "1 Test Street",
            line2: "",
            city: "London",
            postcode: "SW1A 1AA",
            country: "GB",
          },
        },
        () => ({ mode: "payment" }),
      );
      await bindCheckoutAttempt(attemptId, sessionId);
      const payload = JSON.stringify({
        id: `evt_test_${crypto.randomUUID()}`,
        object: "event",
        created: 1700000000,
        livemode: false,
        type: "checkout.session.completed",
        data: {
          object: {
            id: sessionId,
            object: "checkout.session",
            status: "complete",
            payment_status: "paid",
            currency: "gbp",
            amount_total: 5000,
            metadata: { checkoutAttemptId: attemptId, deliveryAddressVersion: "coello-v1" },
          },
        },
      });
      const deliver = (signature: string) =>
        POST(
          new NextRequest("http://localhost:3000/api/stripe/webhook", {
            method: "POST",
            headers: { "stripe-signature": signature },
            body: payload,
          }),
        );
      expect((await deliver("invalid")).status).toBe(400);
      const [held] = await db<{ reserved: number }[]>`
        SELECT reserved FROM inventory_items WHERE product_id = ${productId}
      `;
      expect(Number(held.reserved)).toBe(1);
      const signature = await stripe.webhooks.generateTestHeaderStringAsync({
        payload,
        secret: webhookSecret,
      });
      expect((await deliver(signature)).status).toBe(200);
      expect((await deliver(signature)).status).toBe(200);
      const [paid] = await db<{ onHand: number; reserved: number }[]>`
        SELECT on_hand AS onHand, reserved FROM inventory_items WHERE product_id = ${productId}
      `;
      expect([Number(paid.onHand), Number(paid.reserved)]).toEqual([0, 0]);
    } finally {
      await db`DELETE FROM stripe_order_events WHERE session_id = ${sessionId}`;
      await db`DELETE FROM stripe_orders WHERE session_id = ${sessionId}`;
      await db`DELETE FROM checkout_attempt_items WHERE attempt_id = ${attemptId}`;
      await db`DELETE FROM checkout_attempts WHERE id = ${attemptId}`;
      if (productId !== undefined) {
        await db`DELETE FROM inventory_items WHERE product_id = ${productId}`;
        await db`DELETE FROM products WHERE id = ${productId} AND slug = ${slug}`;
      }
      if (originalKey === undefined) delete process.env.STRIPE_SECRET_KEY;
      else process.env.STRIPE_SECRET_KEY = originalKey;
      if (originalWebhookSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
      else process.env.STRIPE_WEBHOOK_SECRET = originalWebhookSecret;
    }
  });

  it("rejects invalid signatures and persists a failure and subsequent paid event", async () => {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "")
    ) {
      throw new Error("Webhook tests require the isolated local coello_test database.");
    }

    const originalKey = process.env.STRIPE_SECRET_KEY;
    const originalWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    const webhookSecret = "whsec_synthetic_test";
    process.env.STRIPE_SECRET_KEY = "sk_test_synthetic";
    process.env.STRIPE_WEBHOOK_SECRET = webhookSecret;

    const { db } = await import("@config/db");
    const { POST } = await import("./route");
    const { GET } = await import("@/api/checkout/order/route");
    const stripe = new Stripe("sk_test_synthetic");
    const sessionId = `cs_test_${crypto.randomUUID()}`;
    const event = (type: string, paymentStatus: string) =>
      JSON.stringify({
        id: `evt_test_${crypto.randomUUID()}`,
        object: "event",
        created: 1700000000,
        type,
        data: {
          object: {
            id: sessionId,
            object: "checkout.session",
            status: "complete",
            payment_status: paymentStatus,
          },
        },
      });
    const deliver = (payload: string, signature: string) =>
      POST(
        new NextRequest("http://localhost:3000/api/stripe/webhook", {
          method: "POST",
          headers: { "stripe-signature": signature },
          body: payload,
        }),
      );
    const sign = (payload: string) =>
      stripe.webhooks.generateTestHeaderStringAsync({ payload, secret: webhookSecret });
    const order = async () => {
      const response = await GET(
        new NextRequest(`http://localhost:3000/api/checkout/order?session_id=${sessionId}`),
      );
      return (await response.json()).order;
    };

    try {
      const failed = event("checkout.session.async_payment_failed", "unpaid");
      expect((await deliver(failed, "invalid")).status).toBe(400);
      expect((await deliver(`${failed} `, await sign(failed))).status).toBe(400);
      expect(await order()).toBeNull();
      expect((await deliver(failed, await sign(failed))).status).toBe(200);
      expect((await deliver(failed, await sign(failed))).status).toBe(200);
      expect(await order()).toMatchObject({ paymentStatus: "unpaid", paymentFailed: true });

      const paid = event("checkout.session.async_payment_succeeded", "paid");
      expect((await deliver(paid, await sign(paid))).status).toBe(200);
      expect(await order()).toMatchObject({ paymentStatus: "paid", paymentFailed: true });
      const rows = await db<
        { count: number }[]
      >`SELECT COUNT(*) AS count FROM stripe_order_events WHERE session_id = ${sessionId}`;
      expect(Number(rows[0].count)).toBe(2);
    } finally {
      await db`DELETE FROM stripe_order_events WHERE session_id = ${sessionId}`;
      await db`DELETE FROM stripe_orders WHERE session_id = ${sessionId}`;
      if (originalKey === undefined) delete process.env.STRIPE_SECRET_KEY;
      else process.env.STRIPE_SECRET_KEY = originalKey;
      if (originalWebhookSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
      else process.env.STRIPE_WEBHOOK_SECRET = originalWebhookSecret;
    }
  });
});

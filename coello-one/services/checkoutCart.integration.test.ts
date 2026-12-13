import { describe, expect, it, mock } from "bun:test";
import { NextRequest } from "next/server";
import type Stripe from "stripe";

const describeDb = process.env.INVENTORY_DB_TESTS === "1" ? describe : describe.skip;

describeDb("checkout cart with MySQL", () => {
  it("uses catalog prices and selected stock, rejects stale totals and unavailable variants", async () => {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "")
    ) {
      throw new Error("Checkout tests require the isolated local coello_test database.");
    }

    const { db } = await import("@config/db");
    const { resolveCheckoutCart } = await import("./checkoutCart");
    const sessionId = `cs_test_${crypto.randomUUID()}`;
    const attemptId = crypto.randomUUID();
    const createSession = mock(async (params: Stripe.Checkout.SessionCreateParams) => {
      expect(params.mode).toBe("payment");
      return { id: sessionId, client_secret: "cs_test_checkout" };
    });
    mock.module("@utils/stripe", () => ({
      getStripeClient: () => ({ checkout: { sessions: { create: createSession } } }),
    }));
    const { POST } = await import("@/api/checkout/session/route");
    const originalKey = process.env.STRIPE_SECRET_KEY;
    process.env.STRIPE_SECRET_KEY = "sk_test_example";
    const slug = `checkout-test-${crypto.randomUUID()}`;
    let productId: number | undefined;
    const item = {
      productSlug: slug,
      fit: "male" as const,
      color: "Test Color",
      size: "M",
      quantity: 1,
      reviewedUnitAmount: 4500,
    };

    try {
      await db`INSERT INTO products
        (name, slug, category, product_type, price_minor, currency_code, default_gender, default_size)
        VALUES ('Checkout test', ${slug}, 'test', 'apparel', 4500, 'GBP', 'male', 'M')`;
      const products = await db<{ id: number }[]>`SELECT id FROM products WHERE slug = ${slug}`;
      productId = Number(products[0].id);
      await db`INSERT INTO inventory_items (product_id, fit, color, size, on_hand, reserved)
        VALUES (${productId}, 'male', 'Test Color', 'M', 2, 1),
               (${productId}, 'male', 'Test Color', 'L', 3, 0)`;

      const cart = { items: [item], reviewedSubtotal: 4500, reviewedShipping: 500 };
      const result = await resolveCheckoutCart(cart);
      expect(result.subtotal).toBe(4500);
      expect(result.shipping).toBe(500);
      expect(result.items[0]).toMatchObject({
        name: "Checkout test",
        description: "male / Test Color / M",
        unitAmount: 4500,
        quantity: 1,
      });

      const multi = await resolveCheckoutCart({
        items: [item, { ...item, size: "L", quantity: 2 }],
        reviewedSubtotal: 13500,
        reviewedShipping: 0,
      });
      expect(multi.items).toHaveLength(2);
      expect(multi.shipping).toBe(0);
      await expect(resolveCheckoutCart({ ...cart, reviewedShipping: 0 })).rejects.toThrow();
      await expect(resolveCheckoutCart({ ...cart, reviewedSubtotal: 4499 })).rejects.toThrow();
      await expect(
        resolveCheckoutCart({ ...cart, items: [{ ...item, quantity: 2 }] }),
      ).rejects.toThrow();
      await expect(resolveCheckoutCart({ ...cart, items: [item, item] })).rejects.toThrow();
      await expect(
        resolveCheckoutCart({ ...cart, items: [{ ...item, size: "XL" }] }),
      ).rejects.toThrow();

      await db`UPDATE products SET price_minor = 4501 WHERE id = ${productId}`;
      await expect(resolveCheckoutCart(cart)).rejects.toThrow();
      const free = await resolveCheckoutCart({
        items: [{ ...item, reviewedUnitAmount: 4501 }],
        reviewedSubtotal: 4501,
        reviewedShipping: 0,
      });
      expect(free.shipping).toBe(0);

      await db`UPDATE inventory_items SET active = 0 WHERE product_id = ${productId}`;
      await expect(
        resolveCheckoutCart({
          items: [{ ...item, reviewedUnitAmount: 4501 }],
          reviewedSubtotal: 4501,
          reviewedShipping: 0,
        }),
      ).rejects.toThrow();

      await db`UPDATE products SET price_minor = 4500 WHERE id = ${productId}`;
      await db`UPDATE inventory_items SET active = 1 WHERE product_id = ${productId}`;
      const request = (body: object) =>
        new NextRequest("http://localhost:3000/api/checkout/session", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": attemptId },
          body: JSON.stringify(body),
        });
      const response = await POST(
        request({
          items: [item, { ...item, size: "L", quantity: 2 }],
          reviewedSubtotal: 13500,
          reviewedShipping: 0,
        }),
      );
      expect(response.status).toBe(200);
      expect(createSession).toHaveBeenCalledTimes(1);
      const params = createSession.mock.calls[0][0];
      expect(params.line_items?.map((line) => line.quantity)).toEqual([1, 2]);
      expect(params.shipping_options?.[0].shipping_rate_data?.fixed_amount?.amount).toBe(0);
      expect((await POST(request({ ...cart, reviewedSubtotal: 4499 }))).status).toBe(409);
      expect(createSession).toHaveBeenCalledTimes(1);
    } finally {
      await db`DELETE FROM checkout_attempt_items WHERE attempt_id = ${attemptId}`;
      await db`DELETE FROM checkout_attempts WHERE id = ${attemptId}`;
      if (productId !== undefined) {
        await db`DELETE FROM inventory_items WHERE product_id = ${productId}`;
        await db`DELETE FROM products WHERE id = ${productId} AND slug = ${slug}`;
      }
      if (originalKey === undefined) delete process.env.STRIPE_SECRET_KEY;
      else process.env.STRIPE_SECRET_KEY = originalKey;
    }
  });
});

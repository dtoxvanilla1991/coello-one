import { describe, expect, it, mock } from "bun:test";
import { SQL } from "bun";
import type Stripe from "stripe";
import { getStagingDatabaseConfig } from "@config/stagingDatabase";

const describeStaging = process.env.STAGING_DB_TESTS === "1" ? describe : describe.skip;

describeStaging("staging checkout reservation and recovery", () => {
  it("reserves stock, rolls back a failed attempt, and releases an expired hold", async () => {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.STAGING_DB_TEST_CONFIRM !== "run-coello-staging-checkout-tests"
    ) {
      throw new Error("Set the staging checkout test confirmation outside production.");
    }

    const config = getStagingDatabaseConfig();
    if (config.username !== "main-staging") {
      throw new Error("Staging checkout tests require the restricted main-staging account.");
    }

    const db = new SQL({
      adapter: "mysql",
      hostname: config.hostname,
      port: config.port,
      username: config.username,
      password: config.password,
      database: config.database,
      tls: {
        ca: Bun.file(config.caCertificatePath),
        rejectUnauthorized: true,
      },
      max: 3,
      connectionTimeout: 10,
    });

    mock.module("@config/db", () => ({ db }));

    const productSlug = `staging-checkout-${crypto.randomUUID()}`;
    const attempts = [crypto.randomUUID(), crypto.randomUUID()];
    const rollbackAttemptId = crypto.randomUUID();
    const sessionId = `cs_test_${crypto.randomUUID()}`;
    const item = {
      productSlug,
      fit: "male" as const,
      color: "Staging test",
      size: "M",
      quantity: 1,
      reviewedUnitAmount: 4500,
    };
    const cart = {
      items: [item],
      reviewedSubtotal: 4500,
      reviewedShipping: 500,
      deliveryAddress: {
        name: "Synthetic Staging Test",
        line1: "1 Test Street",
        line2: "",
        city: "London",
        postcode: "SW1A 1AA",
        country: "GB" as const,
      },
    };
    let productId: number | undefined;

    try {
      const { reserveCheckoutAttempt, bindCheckoutAttempt } = await import("./checkoutAttempt");
      const { reconcileCheckoutAttempt } = await import("./reconcileCheckoutAttempt");

      await db`
        INSERT INTO products
          (name, slug, category, product_type, price_minor, currency_code, default_gender, default_size)
        VALUES ('Synthetic staging product', ${productSlug}, 'test', 'apparel', 4500, 'GBP', 'male', 'M')
      `;
      const [product] = await db<{ id: number }[]>`
        SELECT id FROM products WHERE slug = ${productSlug}
      `;
      if (!product) throw new Error("Synthetic staging product was not inserted.");
      productId = Number(product.id);

      await db`
        INSERT INTO inventory_items (product_id, fit, color, size, on_hand, reserved)
        VALUES (${productId}, 'male', 'Staging test', 'M', 1, 0)
      `;

      const blocker = await db.reserve();
      let competingReservations: PromiseSettledResult<
        Awaited<ReturnType<typeof reserveCheckoutAttempt>>
      >[];
      try {
        await blocker`START TRANSACTION`.simple();
        await blocker`
          SELECT id FROM inventory_items WHERE product_id = ${productId} FOR UPDATE
        `;
        const first = await db.reserve();
        let contenderIds: number[];
        try {
          const second = await db.reserve();
          try {
            const [[firstId], [secondId]] = await Promise.all([
              first<{ id: number }[]>`SELECT CONNECTION_ID() AS id`,
              second<{ id: number }[]>`SELECT CONNECTION_ID() AS id`,
            ]);
            contenderIds = [Number(firstId.id), Number(secondId.id)].sort((a, b) => a - b);
          } finally {
            second.release();
          }
        } finally {
          first.release();
        }
        expect(new Set(contenderIds).size).toBe(2);
        const pending = Promise.allSettled(
          attempts.map((id) => reserveCheckoutAttempt(id, cart, () => ({ mode: "payment" }))),
        );
        try {
          const deadline = Date.now() + 10_000;
          let waitingConnectionIds = new Set<number>();
          while (Date.now() < deadline) {
            const processes = await blocker<{ id: number; info: string | null }[]>`
              SELECT ID AS id, INFO AS info FROM information_schema.PROCESSLIST
            `;
            waitingConnectionIds = new Set(
              processes
                .filter(
                  (row) =>
                    contenderIds.includes(Number(row.id)) &&
                    row.info?.includes("FROM inventory_items i JOIN products p"),
                )
                .map((row) => Number(row.id)),
            );
            if (waitingConnectionIds.size === 2) break;
            await Bun.sleep(50);
          }
          expect([...waitingConnectionIds].sort((a, b) => a - b)).toEqual(contenderIds);
        } finally {
          await blocker`ROLLBACK`.simple();
          competingReservations = await pending;
        }
      } finally {
        blocker.release();
      }
      expect(competingReservations.filter((result) => result.status === "fulfilled")).toHaveLength(
        1,
      );
      expect(competingReservations.filter((result) => result.status === "rejected")).toHaveLength(
        1,
      );
      const rejected = competingReservations.find((result) => result.status === "rejected");
      expect(rejected?.status === "rejected" && rejected.reason).toBeInstanceOf(
        (await import("./checkoutCart")).CheckoutCartChangedError,
      );

      const winnerIndex = competingReservations.findIndex(
        (result) => result.status === "fulfilled",
      );
      const winner = attempts[winnerIndex];
      if (!winner) throw new Error("No staging checkout reservation succeeded.");

      const [held] = await db<{ onHand: number; reserved: number }[]>`
        SELECT on_hand AS onHand, reserved FROM inventory_items WHERE product_id = ${productId}
      `;
      expect([Number(held.onHand), Number(held.reserved)]).toEqual([1, 1]);

      await db`UPDATE inventory_items SET on_hand = 2 WHERE product_id = ${productId}`;
      await expect(
        reserveCheckoutAttempt(rollbackAttemptId, cart, () => {
          throw new Error("Synthetic parameter-building failure");
        }),
      ).rejects.toThrow("Synthetic parameter-building failure");
      const rolledBackAttempt = await db`
        SELECT id FROM checkout_attempts WHERE id = ${rollbackAttemptId}
      `;
      expect(rolledBackAttempt).toHaveLength(0);

      const [stillHeld] = await db<{ onHand: number; reserved: number }[]>`
        SELECT on_hand AS onHand, reserved FROM inventory_items WHERE product_id = ${productId}
      `;
      expect([Number(stillHeld.onHand), Number(stillHeld.reserved)]).toEqual([2, 1]);

      await bindCheckoutAttempt(winner, sessionId);
      const expiredSession = JSON.parse(
        JSON.stringify({
          id: sessionId,
          livemode: false,
          status: "expired",
          payment_status: "unpaid",
          currency: "gbp",
          amount_total: 5000,
          metadata: { checkoutAttemptId: winner },
        }),
      ) as Stripe.Checkout.Session;
      expect(await reconcileCheckoutAttempt(winner, async () => expiredSession)).toBe("released");

      const [released] = await db<{ onHand: number; reserved: number }[]>`
        SELECT on_hand AS onHand, reserved FROM inventory_items WHERE product_id = ${productId}
      `;
      expect([Number(released.onHand), Number(released.reserved)]).toEqual([2, 0]);
    } finally {
      try {
        await db`DELETE FROM stripe_orders WHERE session_id = ${sessionId}`;
        for (const id of [...attempts, rollbackAttemptId]) {
          await db`DELETE FROM checkout_attempt_items WHERE attempt_id = ${id}`;
          await db`DELETE FROM checkout_attempts WHERE id = ${id}`;
        }
        const products = await db<{ id: number }[]>`
          SELECT id FROM products WHERE slug = ${productSlug}
        `;
        for (const product of products) {
          await db`DELETE FROM inventory_items WHERE product_id = ${product.id}`;
        }
        await db`DELETE FROM products WHERE slug = ${productSlug}`;
        expect(await db`SELECT id FROM products WHERE slug = ${productSlug}`).toHaveLength(0);
        for (const id of [...attempts, rollbackAttemptId]) {
          expect(await db`SELECT id FROM checkout_attempts WHERE id = ${id}`).toHaveLength(0);
        }
      } finally {
        await db.close({ timeout: 5 });
      }
    }
  }, 30_000);
});

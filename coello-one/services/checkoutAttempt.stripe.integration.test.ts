import { describe, expect, it, spyOn } from "bun:test";
import { NextRequest } from "next/server";

const describeStripe = process.env.STRIPE_TEST_API_TESTS === "1" ? describe : describe.skip;

describeStripe("Stripe test-mode reservation recovery", () => {
  it("creates and expires a real test session, then releases its hold", async () => {
    const key = process.env.STRIPE_SECRET_KEY;
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "") ||
      !key ||
      (!key.startsWith("sk_test_") && !key.startsWith("rk_test_"))
    ) {
      throw new Error("Stripe integration tests require isolated MySQL and a Stripe test key.");
    }

    const { db } = await import("@config/db");
    const { getStripeClient } = await import("@utils/stripe");
    const { reconcileCheckoutAttempt } = await import("./reconcileCheckoutAttempt");
    const { POST } = await import("@/api/checkout/session/route");
    const stripe = getStripeClient();
    const slug = `stripe-integration-${crypto.randomUUID()}`;
    const attemptId = crypto.randomUUID();
    const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    let productId: number | undefined;
    let createdSessionId: string | undefined;

    try {
      await db`INSERT INTO products
        (name, slug, category, product_type, price_minor, currency_code, default_gender, default_size)
        VALUES ('Synthetic test item', ${slug}, 'test', 'apparel', 4500, 'GBP', 'male', 'M')`;
      const [product] = await db<{ id: number }[]>`SELECT id FROM products WHERE slug = ${slug}`;
      productId = Number(product.id);
      await db`INSERT INTO inventory_items (product_id, fit, color, size, on_hand, reserved)
        VALUES (${productId}, 'male', 'Test', 'M', 1, 0)`;
      const request = (locale: string) =>
        new NextRequest("http://localhost:3000/api/checkout/session", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": attemptId,
            "x-locale": locale,
          },
          body: JSON.stringify({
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
              name: "Synthetic Customer",
              line1: "1 Test Street",
              city: "London",
              postcode: "SW1A 1AA",
              country: "GB",
            },
          }),
        });
      const response = await POST(request("en-GB"));
      expect(response.status).toBe(200);
      const first = await response.json();
      const retryResponse = await POST(request("es-ES"));
      expect(retryResponse.status).toBe(200);
      const retry = await retryResponse.json();
      expect(retry.clientSecret === first.clientSecret).toBe(true);
      const [attempt] = await db<{ sessionId: string | null }[]>`
        SELECT session_id AS sessionId FROM checkout_attempts WHERE id = ${attemptId}
      `;
      if (!attempt?.sessionId) throw new Error("Test session was not bound to its reservation.");
      createdSessionId = attempt.sessionId;
      const session = await stripe.checkout.sessions.retrieve(attempt.sessionId);
      expect([session.livemode, session.status, session.currency, session.amount_total]).toEqual([
        false,
        "open",
        "gbp",
        5000,
      ]);
      expect(session.shipping_address_collection).toBeNull();
      expect(session.metadata?.deliveryAddressVersion).toBe("coello-v1");
      await stripe.checkout.sessions.expire(attempt.sessionId);
      await db`UPDATE checkout_attempts SET session_id = NULL WHERE id = ${attemptId}`;
      const expiredRetry = await POST(request("en-GB"));
      expect(expiredRetry.status).toBe(409);
      const [rebound] = await db<{ sessionId: string | null }[]>`
        SELECT session_id AS sessionId FROM checkout_attempts WHERE id = ${attemptId}
      `;
      expect(rebound.sessionId).toBe(attempt.sessionId);
      await db`UPDATE checkout_attempts SET session_id = NULL WHERE id = ${attemptId}`;
      const lockConnection = await db.reserve();
      try {
        const [lock] = await lockConnection<{ acquired: number }[]>`
          SELECT GET_LOCK('coello.checkout.reconciliation', 0) AS acquired
        `;
        expect(Number(lock.acquired)).toBe(1);
        const overlapping = Bun.spawn(
          [
            process.execPath,
            "--conditions=react-server",
            "scripts/reconcile-test-checkouts.ts",
            attemptId,
          ],
          { stdout: "pipe", stderr: "pipe" },
        );
        const [exitCode, errors] = await Promise.all([
          overlapping.exited,
          new Response(overlapping.stderr).text(),
        ]);
        expect(exitCode).not.toBe(0);
        expect(errors).toContain("already running");
        const [held] = await db<{ state: string; sessionId: string | null }[]>`
          SELECT state, session_id AS sessionId FROM checkout_attempts WHERE id = ${attemptId}
        `;
        expect([held.state, held.sessionId]).toEqual(["held", null]);
      } finally {
        await lockConnection`SELECT RELEASE_LOCK('coello.checkout.reconciliation')`;
        lockConnection.release();
      }
      const recovery = Bun.spawn(
        [
          process.execPath,
          "--conditions=react-server",
          "scripts/reconcile-test-checkouts.ts",
          attemptId,
        ],
        { stdout: "pipe", stderr: "pipe" },
      );
      const [exitCode, output, errors] = await Promise.all([
        recovery.exited,
        new Response(recovery.stdout).text(),
        new Response(recovery.stderr).text(),
      ]);
      if (exitCode !== 0) throw new Error(`Test recovery failed: ${errors}`);
      expect(output).toContain("released");
      const [recovered] = await db<{ sessionId: string | null; state: string }[]>`
        SELECT session_id AS sessionId, state FROM checkout_attempts WHERE id = ${attemptId}
      `;
      expect([recovered.sessionId, recovered.state]).toEqual([attempt.sessionId, "released"]);
      const [inventory] = await db<{ onHand: number; reserved: number }[]>`
        SELECT on_hand AS onHand, reserved FROM inventory_items WHERE product_id = ${productId}
      `;
      expect([Number(inventory.onHand), Number(inventory.reserved)]).toEqual([1, 0]);
    } finally {
      const [attempt] = await db<{ sessionId: string | null; state: string }[]>`
        SELECT session_id AS sessionId, state FROM checkout_attempts WHERE id = ${attemptId}
      `;
      if (attempt?.state === "held" && (attempt.sessionId || createdSessionId)) {
        const sessionId = attempt.sessionId ?? createdSessionId;
        if (!sessionId) throw new Error("Test session ID was not recorded.");
        if (!attempt.sessionId) {
          await db`UPDATE checkout_attempts SET session_id = ${sessionId} WHERE id = ${attemptId}`;
        }
        const session = await stripe.checkout.sessions.retrieve(sessionId);
        if (session.status === "open") await stripe.checkout.sessions.expire(sessionId);
        await reconcileCheckoutAttempt(attemptId, (id) => stripe.checkout.sessions.retrieve(id));
      }
      const [current] = await db<{ state: string }[]>`
        SELECT state FROM checkout_attempts WHERE id = ${attemptId}
      `;
      if (current?.state === "held") {
        throw new Error("Test checkout remains held and requires investigation.");
      }
      if (attempt?.sessionId || createdSessionId) {
        await db`DELETE FROM stripe_orders WHERE session_id = ${attempt.sessionId ?? createdSessionId}`;
      }
      await db`DELETE FROM checkout_attempt_items WHERE attempt_id = ${attemptId}`;
      await db`DELETE FROM checkout_attempts WHERE id = ${attemptId}`;
      if (productId !== undefined) {
        await db`DELETE FROM inventory_items WHERE product_id = ${productId}`;
        await db`DELETE FROM products WHERE id = ${productId} AND slug = ${slug}`;
      }
      if (originalAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
      else process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
    }
  });

  it("bounds recovery batches and continues after the last processed attempt", async () => {
    const key = process.env.STRIPE_SECRET_KEY;
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "") ||
      !key ||
      (!key.startsWith("sk_test_") && !key.startsWith("rk_test_"))
    ) {
      throw new Error("Stripe integration tests require isolated MySQL and a Stripe test key.");
    }

    const { db } = await import("@config/db");
    const prefix = crypto.randomUUID().slice(0, 24);
    const cursor = `${prefix}000000000000`;
    const first = `${prefix}000000000001`;
    const second = `${prefix}000000000002`;
    const firstSession = `cs_test_missing_${crypto.randomUUID()}`;
    const secondSession = `cs_test_missing_${crypto.randomUUID()}`;
    let inserted = false;
    try {
      await db`
        INSERT INTO checkout_attempts (id, request_json, session_params_json, session_id)
        VALUES (${first}, '{}', '{}', ${firstSession}), (${second}, '{}', '{}', ${secondSession})
      `;
      inserted = true;
      const run = async (after: string) => {
        const child = Bun.spawn(
          [
            process.execPath,
            "--conditions=react-server",
            "scripts/reconcile-test-checkouts.ts",
            "--after",
            after,
            "--limit",
            "1",
          ],
          { stdout: "pipe", stderr: "pipe" },
        );
        const [exitCode, errors] = await Promise.all([
          child.exited,
          new Response(child.stderr).text(),
        ]);
        return { exitCode, errors };
      };

      const batch = await run(cursor);
      expect(batch.exitCode).not.toBe(0);
      expect(batch.errors).toContain(`Checkout ${first}: reconciliation failed`);
      expect(batch.errors).toContain(`Continue with --after ${first}`);
      expect(batch.errors).not.toContain(`Checkout ${second}: reconciliation failed`);

      const continuation = await run(first);
      expect(continuation.exitCode).not.toBe(0);
      expect(continuation.errors).toContain(`Checkout ${second}: reconciliation failed`);
      const attempts = await db<{ id: string; state: string }[]>`
        SELECT id, state FROM checkout_attempts WHERE id IN (${first}, ${second}) ORDER BY id
      `;
      expect(attempts.map(({ id, state }) => [id, state])).toEqual([
        [first, "held"],
        [second, "held"],
      ]);
    } finally {
      if (inserted) {
        await db`
          DELETE FROM checkout_attempts
          WHERE (id = ${first} AND session_id = ${firstSession})
             OR (id = ${second} AND session_id = ${secondSession})
        `;
      }
    }
  });

  it("expires the bound test session before releasing its reservation for an address change", async () => {
    const key = process.env.STRIPE_SECRET_KEY;
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "") ||
      !key ||
      (!key.startsWith("sk_test_") && !key.startsWith("rk_test_"))
    ) {
      throw new Error("Stripe integration tests require isolated MySQL and a Stripe test key.");
    }

    const { db } = await import("@config/db");
    const { getStripeClient } = await import("@utils/stripe");
    const { reconcileCheckoutAttempt } = await import("./reconcileCheckoutAttempt");
    const { reserveCheckoutAttempt, bindCheckoutAttempt } = await import("./checkoutAttempt");
    const { applyCheckoutInventory } = await import("./checkoutInventory");
    const { POST: createSession } = await import("@/api/checkout/session/route");
    const { POST: cancelSession } = await import("@/api/checkout/session/cancel/route");
    const stripe = getStripeClient();
    const slug = `stripe-cancel-${crypto.randomUUID()}`;
    const attemptId = crypto.randomUUID();
    const paidAttemptId = crypto.randomUUID();
    const paidSessionId = `cs_test_mock_${crypto.randomUUID().replaceAll("-", "")}`;
    const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    let productId: number | undefined;
    let sessionId: string | undefined;
    let templateSession: Awaited<ReturnType<typeof stripe.checkout.sessions.retrieve>> | undefined;
    try {
      await db`INSERT INTO products
        (name, slug, category, product_type, price_minor, currency_code, default_gender, default_size)
        VALUES ('Synthetic test item', ${slug}, 'test', 'apparel', 4500, 'GBP', 'male', 'M')`;
      const [product] = await db<{ id: number }[]>`SELECT id FROM products WHERE slug = ${slug}`;
      productId = Number(product.id);
      await db`INSERT INTO inventory_items (product_id, fit, color, size, on_hand, reserved)
        VALUES (${productId}, 'male', 'Test', 'M', 1, 0)`;
      const created = await createSession(
        new NextRequest("http://localhost:3000/api/checkout/session", {
          method: "POST",
          headers: { "content-type": "application/json", "idempotency-key": attemptId },
          body: JSON.stringify({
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
              name: "Synthetic Customer",
              line1: "1 Test Street",
              city: "London",
              postcode: "SW1A 1AA",
              country: "GB",
            },
          }),
        }),
      );
      expect(created.status).toBe(200);
      const payload = (await created.json()) as { sessionId: string };
      sessionId = payload.sessionId;
      const request = (id: string) =>
        new NextRequest("http://localhost:3000/api/checkout/session/cancel", {
          method: "POST",
          headers: { "content-type": "application/json", "idempotency-key": attemptId },
          body: JSON.stringify({ sessionId: id }),
        });
      expect((await cancelSession(request("cs_live_wrong"))).status).toBe(400);
      expect((await cancelSession(request("cs_test_wrong"))).status).toBe(404);
      const openSession = await stripe.checkout.sessions.retrieve(sessionId);
      templateSession = openSession;
      try {
        process.env.STRIPE_SECRET_KEY = "sk_live_example";
        expect((await cancelSession(request(sessionId))).status).toBe(503);
      } finally {
        process.env.STRIPE_SECRET_KEY = key;
      }
      const mismatchSpy = spyOn(stripe.checkout.sessions, "retrieve").mockResolvedValue({
        ...openSession,
        livemode: true,
      });
      try {
        expect((await cancelSession(request(sessionId))).status).toBe(500);
      } finally {
        mismatchSpy.mockRestore();
      }
      const unavailableSpy = spyOn(stripe.checkout.sessions, "retrieve").mockRejectedValue(
        new Error("Synthetic provider outage"),
      );
      try {
        expect((await cancelSession(request(sessionId))).status).toBe(500);
      } finally {
        unavailableSpy.mockRestore();
      }
      const retrieveSpy = spyOn(stripe.checkout.sessions, "retrieve").mockResolvedValue({
        ...openSession,
        status: "complete",
        payment_status: "unpaid",
      });
      try {
        expect((await cancelSession(request(sessionId))).status).toBe(409);
      } finally {
        retrieveSpy.mockRestore();
      }
      const [held] = await db<{ reserved: number }[]>`
        SELECT reserved FROM inventory_items WHERE product_id = ${productId}
      `;
      expect(Number(held.reserved)).toBe(1);
      const expire = stripe.checkout.sessions.expire.bind(stripe.checkout.sessions);
      const expireSpy = spyOn(stripe.checkout.sessions, "expire").mockImplementation(async (id) => {
        await expire(id);
        throw new Error("Synthetic lost expiry response");
      });
      let cancelled: Response;
      try {
        cancelled = await cancelSession(request(sessionId));
      } finally {
        expireSpy.mockRestore();
      }
      expect(cancelled.status).toBe(200);
      expect(await cancelled.json()).toEqual({ status: "released" });
      expect((await stripe.checkout.sessions.retrieve(sessionId)).status).toBe("expired");
      expect((await cancelSession(request(sessionId))).status).toBe(200);
      const [inventory] = await db<{ onHand: number; reserved: number }[]>`
        SELECT on_hand AS onHand, reserved FROM inventory_items WHERE product_id = ${productId}
      `;
      expect([Number(inventory.onHand), Number(inventory.reserved)]).toEqual([1, 0]);

      await reserveCheckoutAttempt(
        paidAttemptId,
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
            name: "Synthetic Customer",
            line1: "1 Test Street",
            line2: "",
            city: "London",
            postcode: "SW1A 1AA",
            country: "GB",
          },
        },
        () => ({ mode: "payment" }),
      );
      await bindCheckoutAttempt(paidAttemptId, paidSessionId);
      const paidSession = {
        ...openSession,
        id: paidSessionId,
        status: "complete" as const,
        payment_status: "paid" as const,
        metadata: { checkoutAttemptId: paidAttemptId, deliveryAddressVersion: "coello-v1" },
      };
      const paidSpy = spyOn(stripe.checkout.sessions, "retrieve")
        .mockResolvedValueOnce({ ...paidSession, status: "open", payment_status: "unpaid" })
        .mockResolvedValue(paidSession);
      const paidRaceSpy = spyOn(stripe.checkout.sessions, "expire").mockRejectedValue(
        new Error("Synthetic completion during expiry"),
      );
      try {
        const paid = await cancelSession(
          new NextRequest("http://localhost:3000/api/checkout/session/cancel", {
            method: "POST",
            headers: { "content-type": "application/json", "idempotency-key": paidAttemptId },
            body: JSON.stringify({ sessionId: paidSessionId }),
          }),
        );
        expect(paid.status).toBe(200);
        expect(await paid.json()).toEqual({ status: "paid", sessionId: paidSessionId });
      } finally {
        paidSpy.mockRestore();
        paidRaceSpy.mockRestore();
      }
      const [paidInventory] = await db<{ onHand: number; reserved: number }[]>`
        SELECT on_hand AS onHand, reserved FROM inventory_items WHERE product_id = ${productId}
      `;
      expect([Number(paidInventory.onHand), Number(paidInventory.reserved)]).toEqual([0, 0]);
    } finally {
      const [attempt] = await db<{ sessionId: string | null; state: string }[]>`
        SELECT session_id AS sessionId, state FROM checkout_attempts WHERE id = ${attemptId}
      `;
      if (attempt?.state === "held" && attempt.sessionId) {
        const session = await stripe.checkout.sessions.retrieve(attempt.sessionId);
        if (session.status === "open") await stripe.checkout.sessions.expire(attempt.sessionId);
        await reconcileCheckoutAttempt(attemptId, (id) => stripe.checkout.sessions.retrieve(id));
      }
      const [current] = await db<{ state: string }[]>`
        SELECT state FROM checkout_attempts WHERE id = ${attemptId}
      `;
      if (current?.state === "held") {
        throw new Error("Test checkout remains held and requires investigation.");
      }
      if (attempt?.sessionId || sessionId) {
        await db`DELETE FROM stripe_orders WHERE session_id = ${attempt?.sessionId ?? sessionId}`;
      }
      const [paidAttempt] = await db<{ state: string }[]>`
        SELECT state FROM checkout_attempts WHERE id = ${paidAttemptId}
      `;
      if (paidAttempt?.state === "held") {
        if (!templateSession) throw new Error("Synthetic session template is missing.");
        const expiredSession = {
          ...templateSession,
          id: paidSessionId,
          status: "expired" as const,
          payment_status: "unpaid" as const,
          metadata: { checkoutAttemptId: paidAttemptId },
        };
        await db.begin((tx) =>
          applyCheckoutInventory(tx, expiredSession, "checkout.session.expired", false),
        );
      }
      await db`DELETE FROM stripe_orders WHERE session_id = ${paidSessionId}`;
      await db`DELETE FROM checkout_attempt_items WHERE attempt_id = ${paidAttemptId}`;
      await db`DELETE FROM checkout_attempts WHERE id = ${paidAttemptId}`;
      await db`DELETE FROM checkout_attempt_items WHERE attempt_id = ${attemptId}`;
      await db`DELETE FROM checkout_attempts WHERE id = ${attemptId}`;
      if (productId !== undefined) {
        await db`DELETE FROM inventory_items WHERE product_id = ${productId}`;
        await db`DELETE FROM products WHERE id = ${productId} AND slug = ${slug}`;
      }
      if (originalAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
      else process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
    }
  });

  it("rejects malformed or repeated recovery batch options", async () => {
    const key = process.env.STRIPE_SECRET_KEY;
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "") ||
      !key ||
      (!key.startsWith("sk_test_") && !key.startsWith("rk_test_"))
    ) {
      throw new Error("Stripe integration tests require isolated MySQL and a Stripe test key.");
    }
    for (const options of [
      ["--limit", "0"],
      ["--limit", "101"],
      ["--after", "invalid"],
      ["--limit", "100", "--limit", "1"],
    ]) {
      const child = Bun.spawn(
        [
          process.execPath,
          "--conditions=react-server",
          "scripts/reconcile-test-checkouts.ts",
          ...options,
        ],
        { stdout: "pipe", stderr: "pipe" },
      );
      const [exitCode, errors] = await Promise.all([
        child.exited,
        new Response(child.stderr).text(),
      ]);
      expect(exitCode).not.toBe(0);
      expect(errors).toMatch(/reconciliation limit|optional --after/);
    }
  });
});

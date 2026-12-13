import { afterAll, beforeEach, describe, expect, it, mock, vi } from "bun:test";
import { NextRequest } from "next/server";

const createSpy = vi.fn();
const retrieveSpy = vi.fn();
const resolveCartSpy = vi.fn();
const bindAttemptSpy = vi.fn();
const reserveAttemptSpy = vi.fn();
class CheckoutAttemptExpiredError extends Error {}
const checkoutCart = await import("@services/checkoutCart");

mock.module("@services/checkoutCart", () => ({
  ...checkoutCart,
  resolveCheckoutCart: resolveCartSpy,
}));

mock.module("@services/checkoutAttempt", () => ({
  CheckoutAttemptExpiredError,
  reserveCheckoutAttempt: reserveAttemptSpy,
  bindCheckoutAttempt: bindAttemptSpy,
}));

mock.module("@utils/stripe", () => ({
  getStripeClient: () => ({
    checkout: {
      sessions: {
        create: createSpy,
        retrieve: retrieveSpy,
      },
    },
  }),
  __stripeTestMocks: {
    createSpy,
  },
}));

const { POST } = await import("./route");
const originalSecretKey = process.env.STRIPE_SECRET_KEY;
const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;
const sessionMetadata = {
  checkoutAttemptId: "00000000-0000-4000-8000-000000000001",
  deliveryAddressVersion: "coello-v1",
};
const cart = {
  items: [
    {
      productSlug: "one-sleeve-classic",
      fit: "male",
      color: "Stone Gray",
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
};
const request = () =>
  new NextRequest("http://localhost:3000/api/checkout/session", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": "00000000-0000-4000-8000-000000000001",
    },
    body: JSON.stringify(cart),
  });

describe("POST /api/checkout/session", () => {
  beforeEach(() => {
    createSpy.mockReset();
    retrieveSpy.mockReset();
    retrieveSpy.mockResolvedValue({
      id: "cs_test_session",
      client_secret: "cs_test_ready",
      livemode: false,
      status: "open",
      metadata: sessionMetadata,
    });
    resolveCartSpy.mockReset();
    bindAttemptSpy.mockReset();
    bindAttemptSpy.mockResolvedValue(undefined);
    reserveAttemptSpy.mockReset();
    reserveAttemptSpy.mockImplementation(
      async (_id: string, cart: unknown, buildParams: (resolved: unknown) => unknown) => ({
        params: buildParams(await resolveCartSpy(cart)),
        sessionId: null,
        ageSeconds: 0,
        state: "held",
      }),
    );
    resolveCartSpy.mockResolvedValue({
      items: [
        {
          name: "One Sleeve Classic",
          description: "male / Stone Gray / M",
          inventoryId: 7,
          unitAmount: 4500,
          quantity: 1,
        },
      ],
      subtotal: 4500,
      shipping: 500,
    });
    process.env.STRIPE_SECRET_KEY = "sk_test_example";
    process.env.NEXT_PUBLIC_APP_URL = "https://checkout.coello.com";
  });

  afterAll(() => {
    if (originalSecretKey === undefined) {
      delete process.env.STRIPE_SECRET_KEY;
    } else {
      process.env.STRIPE_SECRET_KEY = originalSecretKey;
    }
    if (originalAppUrl === undefined) {
      delete process.env.NEXT_PUBLIC_APP_URL;
    } else {
      process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
    }
  });

  it("creates an embedded checkout session", async () => {
    createSpy.mockResolvedValue({
      id: "cs_test_session",
      livemode: false,
      metadata: sessionMetadata,
    });

    const checkoutRequest = request();
    checkoutRequest.headers.set("origin", "https://attacker.example");

    const response = await POST(checkoutRequest);
    const payload = await response.json();

    expect(checkoutRequest.headers.get("origin")).toBe("https://attacker.example");
    expect(response.status).toBe(200);
    expect(payload.clientSecret).toBe("cs_test_ready");
    expect(payload.sessionId).toBe("cs_test_session");
    expect(createSpy.mock.calls[0][0].return_url).toBe(
      "https://checkout.coello.com/return?session_id={CHECKOUT_SESSION_ID}",
    );
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        ui_mode: "embedded_page",
        allowed_payment_method_types: ["card"],
        wallet_options: { link: { display: "never" } },
        currency: "gbp",
        adaptive_pricing: { enabled: false },
        automatic_tax: { enabled: false },
        line_items: [
          {
            price_data: {
              currency: "gbp",
              unit_amount: 4500,
              product_data: {
                name: "One Sleeve Classic",
                description: "male / Stone Gray / M",
                metadata: { inventory_item_id: "7" },
              },
            },
            quantity: 1,
          },
        ],
        shipping_options: [
          expect.objectContaining({
            shipping_rate_data: expect.objectContaining({
              display_name: "Standard Shipping",
            }),
          }),
        ],
      }),
      { idempotencyKey: "00000000-0000-4000-8000-000000000001" },
    );
    expect(createSpy.mock.calls[0][0]).not.toHaveProperty("shipping_address_collection");
    expect(JSON.stringify(createSpy.mock.calls[0][0])).not.toContain("1 Test Street");
    expect(resolveCartSpy).toHaveBeenCalledWith(cart);
    expect(bindAttemptSpy).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000001",
      "cs_test_session",
    );
  });

  it("reports an expired reservation distinctly without creating a session", async () => {
    reserveAttemptSpy.mockRejectedValue(new CheckoutAttemptExpiredError());
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "attempt_expired" });
    expect(createSpy).not.toHaveBeenCalled();
  });

  it("rejects unsupported or tampered delivery addresses before reserving stock", async () => {
    for (const deliveryAddress of [
      undefined,
      { ...cart.deliveryAddress, postcode: "JE2 3AA" },
      { ...cart.deliveryAddress, postcode: "GY1 1AA" },
      { ...cart.deliveryAddress, postcode: "IM1 1AA" },
      { ...cart.deliveryAddress, country: "FR" },
      { ...cart.deliveryAddress, line1: "" },
    ]) {
      const checkoutRequest = new NextRequest("http://localhost:3000/api/checkout/session", {
        method: "POST",
        headers: { "Idempotency-Key": "00000000-0000-4000-8000-000000000001" },
        body: JSON.stringify({ ...cart, deliveryAddress }),
      });
      expect((await POST(checkoutRequest)).status).toBe(400);
    }
    expect(reserveAttemptSpy).not.toHaveBeenCalled();
    expect(createSpy).not.toHaveBeenCalled();
  });

  it("normalizes Northern Ireland addresses before storing the reservation", async () => {
    createSpy.mockResolvedValue({
      id: "cs_test_session",
      livemode: false,
      metadata: sessionMetadata,
    });
    const checkoutRequest = new NextRequest("http://localhost:3000/api/checkout/session", {
      method: "POST",
      headers: { "Idempotency-Key": "00000000-0000-4000-8000-000000000001" },
      body: JSON.stringify({
        ...cart,
        deliveryAddress: { ...cart.deliveryAddress, city: "Belfast", postcode: "bt1 5gs" },
      }),
    });
    expect((await POST(checkoutRequest)).status).toBe(200);
    expect(reserveAttemptSpy.mock.calls[0][1].deliveryAddress.postcode).toBe("BT1 5GS");
  });

  it("rejects a quantity above the per-variant limit before calling Stripe", async () => {
    expect(
      checkoutCart.checkoutCartSchema.safeParse({
        ...cart,
        items: [{ ...cart.items[0], quantity: 99 }],
      }).success,
    ).toBe(true);
    const response = await POST(
      new NextRequest("http://localhost:3000/api/checkout/session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "00000000-0000-4000-8000-000000000001",
        },
        body: JSON.stringify({
          ...cart,
          items: [{ ...cart.items[0], quantity: 100 }],
        }),
      }),
    );
    expect(response.status).toBe(400);
    expect(resolveCartSpy).not.toHaveBeenCalled();
    expect(createSpy).not.toHaveBeenCalled();
  });

  it("rejects malformed or insecure configured return origins", async () => {
    for (const appUrl of [
      "not a url",
      "https://user:password@example.com",
      "https://example.com/path",
      "https://example.com/?next=elsewhere",
      "https://example.com/#fragment",
      "http://example.com",
    ]) {
      process.env.NEXT_PUBLIC_APP_URL = appUrl;
      const response = await POST(request());

      expect(response.status).toBe(500);
      expect(createSpy).not.toHaveBeenCalled();
    }
  });

  it("uses localhost when no return origin is configured outside production", async () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    createSpy.mockResolvedValue({
      id: "cs_test_session",
      livemode: false,
      metadata: sessionMetadata,
    });
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(createSpy.mock.calls[0][0].return_url).toBe(
      "http://localhost:3000/return?session_id={CHECKOUT_SESSION_ID}",
    );
  });

  it("requires a configured return origin in production", async () => {
    const originalNodeEnv = process.env.NODE_ENV;
    delete process.env.NEXT_PUBLIC_APP_URL;
    Reflect.set(process.env, "NODE_ENV", "production");

    try {
      const response = await POST(request());

      expect(response.status).toBe(500);
      expect(createSpy).not.toHaveBeenCalled();
    } finally {
      Reflect.set(process.env, "NODE_ENV", originalNodeEnv);
    }
  });

  it("refuses live and missing credentials before creating a session", async () => {
    for (const secretKey of ["sk_live_example", "rk_live_example", ""]) {
      process.env.STRIPE_SECRET_KEY = secretKey;
      const response = await POST(request());

      expect(response.status).toBe(503);
      expect(createSpy).not.toHaveBeenCalled();
    }
  });

  it("returns a 500 when Stripe fails", async () => {
    createSpy.mockRejectedValueOnce(new Error("stripe unavailable"));

    const response = await POST(request());
    const payload = await response.json();

    expect(response.status).toBe(500);
    expect(payload.error).toContain("Unable to initialize");
  });

  it("retrieves an already bound session instead of creating another", async () => {
    reserveAttemptSpy.mockResolvedValue({
      params: {},
      sessionId: "cs_test_existing",
      ageSeconds: 90000,
      state: "held",
    });
    retrieveSpy.mockResolvedValue({
      id: "cs_test_existing",
      client_secret: "cs_test_ready",
      livemode: false,
      status: "open",
      metadata: sessionMetadata,
    });

    expect((await POST(request())).status).toBe(200);
    expect(retrieveSpy).toHaveBeenCalledWith("cs_test_existing");
    expect(createSpy).not.toHaveBeenCalled();

    retrieveSpy.mockResolvedValueOnce({
      id: "cs_test_existing",
      livemode: false,
      status: "complete",
      metadata: sessionMetadata,
    });
    const completed = await POST(request());
    expect(completed.status).toBe(200);
    expect(await completed.json()).toEqual({ completedSessionId: "cs_test_existing" });
    expect(createSpy).not.toHaveBeenCalled();

    retrieveSpy.mockResolvedValueOnce({
      id: "cs_test_existing",
      livemode: false,
      status: "expired",
      metadata: sessionMetadata,
    });
    const expired = await POST(request());
    expect(expired.status).toBe(409);
    expect(await expired.json()).not.toHaveProperty("clientSecret");
    expect(createSpy).not.toHaveBeenCalled();
  });

  it("only sends a paid attempt to its completed paid session", async () => {
    reserveAttemptSpy.mockResolvedValue({
      params: {},
      sessionId: "cs_test_existing",
      ageSeconds: 90000,
      state: "paid",
    });
    const session = {
      id: "cs_test_existing",
      livemode: false,
      status: "complete",
      payment_status: "paid",
      metadata: sessionMetadata,
    };
    retrieveSpy.mockResolvedValueOnce(session);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ completedSessionId: "cs_test_existing" });
    expect(createSpy).not.toHaveBeenCalled();

    for (const inconsistent of [
      { ...session, status: "open", client_secret: "must_not_be_returned" },
      { ...session, payment_status: "unpaid" },
    ]) {
      retrieveSpy.mockResolvedValueOnce(inconsistent);
      const failed = await POST(request());
      expect(failed.status).toBe(500);
      expect(await failed.json()).not.toHaveProperty("clientSecret");
    }
  });

  it("does not retry an old unbound attempt after the safe idempotency window", async () => {
    reserveAttemptSpy.mockResolvedValue({
      params: {},
      sessionId: null,
      ageSeconds: 23 * 60 * 60,
      state: "held",
    });
    expect((await POST(request())).status).toBe(500);
    expect(createSpy).not.toHaveBeenCalled();
    expect(retrieveSpy).not.toHaveBeenCalled();
  });

  it("binds an unbound retry before checking the current Stripe session", async () => {
    createSpy.mockResolvedValue({
      id: "cs_test_session",
      livemode: false,
      status: "open",
      client_secret: "stale_secret",
      metadata: sessionMetadata,
    });
    retrieveSpy.mockImplementation(async () => {
      expect(bindAttemptSpy).toHaveBeenCalledWith(
        "00000000-0000-4000-8000-000000000001",
        "cs_test_session",
      );
      return {
        id: "cs_test_session",
        livemode: false,
        status: "complete",
        metadata: sessionMetadata,
      };
    });

    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ completedSessionId: "cs_test_session" });
  });

  it("keeps a recovered binding when the current Stripe session cannot be retrieved", async () => {
    createSpy.mockResolvedValue({
      id: "cs_test_session",
      livemode: false,
      metadata: sessionMetadata,
    });
    retrieveSpy.mockRejectedValue(new Error("Stripe unavailable"));

    expect((await POST(request())).status).toBe(500);
    expect(bindAttemptSpy).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000001",
      "cs_test_session",
    );
  });

  it("does not bind a create response belonging to another checkout attempt", async () => {
    createSpy.mockResolvedValue({
      id: "cs_test_session",
      livemode: false,
      metadata: { checkoutAttemptId: "another-attempt" },
    });

    expect((await POST(request())).status).toBe(500);
    expect(bindAttemptSpy).not.toHaveBeenCalled();
    expect(retrieveSpy).not.toHaveBeenCalled();
  });

  it("does not return a secret for a session that can collect another shipping address", async () => {
    reserveAttemptSpy.mockResolvedValue({
      params: {},
      sessionId: "cs_test_existing",
      ageSeconds: 0,
      state: "held",
    });
    for (const extra of [
      { metadata: { checkoutAttemptId: sessionMetadata.checkoutAttemptId } },
      { shipping_address_collection: { allowed_countries: ["GB"] } },
    ]) {
      retrieveSpy.mockResolvedValueOnce({
        id: "cs_test_existing",
        client_secret: "must_not_be_returned",
        livemode: false,
        status: "open",
        metadata: sessionMetadata,
        ...extra,
      });
      const response = await POST(request());
      expect(response.status).toBe(500);
      expect(await response.json()).not.toHaveProperty("clientSecret");
    }
    expect(createSpy).not.toHaveBeenCalled();
  });

  it("rejects a changed bag before contacting Stripe", async () => {
    resolveCartSpy.mockRejectedValue(new checkoutCart.CheckoutCartChangedError());
    const response = await POST(request());
    expect(response.status).toBe(409);
    expect(createSpy).not.toHaveBeenCalled();
  });

  it("uses every resolved item and free delivery from the server", async () => {
    resolveCartSpy.mockResolvedValue({
      items: [
        { name: "Top", inventoryId: 7, unitAmount: 4500, quantity: 1 },
        { name: "Accessory", inventoryId: 8, unitAmount: 2000, quantity: 2 },
      ],
      subtotal: 8500,
      shipping: 0,
    });
    createSpy.mockResolvedValue({
      id: "cs_test_session",
      livemode: false,
      metadata: sessionMetadata,
    });

    expect((await POST(request())).status).toBe(200);
    const params = createSpy.mock.calls[0][0];
    expect(params.line_items.map((item: { quantity: number }) => item.quantity)).toEqual([1, 2]);
    expect(
      params.line_items.map(
        (item: { price_data: { unit_amount: number } }) => item.price_data.unit_amount,
      ),
    ).toEqual([4500, 2000]);
    expect(params.shipping_options[0].shipping_rate_data.fixed_amount.amount).toBe(0);
    expect(params.metadata.cartItemCount).toBe("3");
  });

  it("rejects empty bags and missing idempotency keys", async () => {
    const empty = request();
    const missingKey = new NextRequest("http://localhost:3000/api/checkout/session", {
      method: "POST",
      body: JSON.stringify(cart),
    });
    const emptyRequest = new NextRequest(empty.url, {
      method: "POST",
      headers: empty.headers,
      body: JSON.stringify({ ...cart, items: [] }),
    });
    expect((await POST(emptyRequest)).status).toBe(400);
    expect((await POST(missingKey)).status).toBe(400);
    expect(resolveCartSpy).not.toHaveBeenCalled();
    expect(createSpy).not.toHaveBeenCalled();
  });
});

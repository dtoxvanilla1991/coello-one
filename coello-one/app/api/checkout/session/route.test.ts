import { afterAll, beforeEach, describe, expect, it, mock, vi } from "bun:test";
import { NextRequest } from "next/server";

const createSpy = vi.fn();

mock.module("@utils/stripe", () => ({
  getStripeClient: () => ({
    checkout: {
      sessions: {
        create: createSpy,
      },
    },
  }),
  __stripeTestMocks: {
    createSpy,
  },
}));

const { POST } = await import("./route");
const originalSecretKey = process.env.STRIPE_SECRET_KEY;

describe("POST /api/checkout/session", () => {
  beforeEach(() => {
    createSpy.mockReset();
    process.env.STRIPE_SECRET_KEY = "sk_test_example";
  });

  afterAll(() => {
    if (originalSecretKey === undefined) {
      delete process.env.STRIPE_SECRET_KEY;
    } else {
      process.env.STRIPE_SECRET_KEY = originalSecretKey;
    }
  });

  it("creates an embedded checkout session", async () => {
    createSpy.mockResolvedValue({ client_secret: "cs_test_ready" });

    const request = new NextRequest("http://localhost:3000/api/checkout/session", {
      method: "POST",
      headers: new Headers({ origin: "https://checkout.coello.com" }),
    });

    const response = await POST(request);
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.clientSecret).toBe("cs_test_ready");
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        ui_mode: "embedded",
        shipping_address_collection: { allowed_countries: ["GB"] },
        line_items: [{ price: "price_1SjsBbDv2pIVjuXc4Zz0oDOW", quantity: 1 }],
        shipping_options: [
          expect.objectContaining({
            shipping_rate_data: expect.objectContaining({
              display_name: "Standard Shipping",
            }),
          }),
        ],
      }),
    );
  });

  it("refuses live and missing credentials before creating a session", async () => {
    for (const secretKey of ["sk_live_example", "rk_live_example", ""]) {
      process.env.STRIPE_SECRET_KEY = secretKey;
      const request = new NextRequest("http://localhost:3000/api/checkout/session", {
        method: "POST",
      });

      const response = await POST(request);

      expect(response.status).toBe(503);
      expect(createSpy).not.toHaveBeenCalled();
    }
  });

  it("returns a 500 when Stripe fails", async () => {
    createSpy.mockRejectedValueOnce(new Error("stripe unavailable"));

    const request = new NextRequest("http://localhost:3000/api/checkout/session", {
      method: "POST",
    });

    const response = await POST(request);
    const payload = await response.json();

    expect(response.status).toBe(500);
    expect(payload.error).toContain("Unable to initialize");
  });
});

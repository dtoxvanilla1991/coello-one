import { beforeEach, describe, expect, it, mock, vi } from "bun:test";
import { NextRequest } from "next/server";

const constructEventSpy = vi.fn();
const dbSpy = vi.fn(async (query: TemplateStringsArray) =>
  query[0].includes("SELECT processed_at") ? [{ processedAt: null }] : ([] as unknown[]),
);
const beginSpy = vi.fn(async (callback: (tx: typeof dbSpy) => Promise<void>) => callback(dbSpy));

mock.module("@utils/stripe", () => ({
  getStripeClient: () => ({
    webhooks: {
      constructEventAsync: constructEventSpy,
    },
  }),
  __stripeTestMocks: {
    constructEventSpy,
  },
}));

mock.module("@config/db", () => ({
  db: Object.assign(dbSpy, { begin: beginSpy }),
}));

const { POST } = await import("./route");

describe("POST /api/stripe/webhook", () => {
  beforeEach(() => {
    constructEventSpy.mockReset();
    dbSpy.mockReset();
    dbSpy.mockImplementation(async (query) =>
      query[0].includes("SELECT processed_at") ? [{ processedAt: null }] : [],
    );
    beginSpy.mockClear();
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
  });

  it("verifies the event and persists it", async () => {
    constructEventSpy.mockReturnValue({
      id: "evt_test",
      created: 1700000000,
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test",
          status: "complete",
          payment_status: "paid",
          currency: "gbp",
          amount_total: 1234,
          metadata: { locale: "en-GB" },
          customer_details: { email: "test@example.com" },
        },
      },
    });

    const request = new NextRequest("http://localhost:3000/api/stripe/webhook", {
      method: "POST",
      headers: new Headers({
        "stripe-signature": "t=123,v1=fake",
      }),
      body: "{}",
    });

    const response = await POST(request);
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.received).toBe(true);
    expect(constructEventSpy).toHaveBeenCalledTimes(1);
    expect(beginSpy).toHaveBeenCalledTimes(1);
    expect(dbSpy).toHaveBeenCalledTimes(5);
  });

  it("rejects a bound session missing its attempt metadata", async () => {
    constructEventSpy.mockReturnValue({
      id: "evt_test",
      created: 1700000000,
      type: "checkout.session.completed",
      data: { object: { id: "cs_test" } },
    });
    dbSpy
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ processedAt: null }])
      .mockResolvedValueOnce([{ id: "attempt" }]);

    const response = await POST(
      new NextRequest("http://localhost:3000/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "t=123,v1=fake" },
        body: "{}",
      }),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Webhook processing failed." });
  });

  it("returns an error when the order write fails so Stripe can retry", async () => {
    constructEventSpy.mockReturnValue({
      id: "evt_test",
      created: 1700000000,
      type: "checkout.session.completed",
      data: { object: { id: "cs_test" } },
    });
    dbSpy
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ processedAt: null }])
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error("order write failed"));

    const response = await POST(
      new NextRequest("http://localhost:3000/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "t=123,v1=fake" },
        body: "{}",
      }),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Webhook processing failed." });
    expect(beginSpy).toHaveBeenCalledTimes(1);
    expect(dbSpy).toHaveBeenCalledTimes(4);
  });

  it("acknowledges an already-processed event without rewriting its order", async () => {
    constructEventSpy.mockReturnValue({
      id: "evt_test",
      created: 1700000000,
      type: "checkout.session.completed",
      data: { object: { id: "cs_test" } },
    });
    dbSpy.mockResolvedValueOnce([]).mockResolvedValueOnce([{ processedAt: new Date() }]);

    const response = await POST(
      new NextRequest("http://localhost:3000/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "t=123,v1=fake" },
        body: "{}",
      }),
    );

    expect(response.status).toBe(200);
    expect(dbSpy).toHaveBeenCalledTimes(2);
  });

  it("rejects requests with no signature", async () => {
    const request = new NextRequest("http://localhost:3000/api/stripe/webhook", {
      method: "POST",
      body: "{}",
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
  });

  it("rejects an asynchronous signature verification failure", async () => {
    constructEventSpy.mockRejectedValueOnce(new Error("invalid signature"));

    const response = await POST(
      new NextRequest("http://localhost:3000/api/stripe/webhook", {
        method: "POST",
        headers: { "stripe-signature": "invalid" },
        body: "{}",
      }),
    );

    expect(response.status).toBe(400);
    expect(beginSpy).not.toHaveBeenCalled();
  });
});

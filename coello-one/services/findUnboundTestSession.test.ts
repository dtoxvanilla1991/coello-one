import { describe, expect, it } from "bun:test";
import { findUnboundTestSession } from "./findUnboundTestSession";

const session = (id: string, attemptId: string | null) => ({
  id,
  livemode: false,
  metadata: attemptId ? { checkoutAttemptId: attemptId } : null,
});

describe("findUnboundTestSession", () => {
  it("finds a unique attempt only after checking every page", async () => {
    const cursors: (string | undefined)[] = [];
    const result = await findUnboundTestSession("attempt", async (cursor) => {
      cursors.push(cursor);
      return cursor
        ? { data: [session("second", "attempt")], has_more: false }
        : { data: [session("first", null)], has_more: true };
    });
    expect(result).toEqual({ status: "found", sessionId: "second" });
    expect(cursors).toEqual([undefined, "first"]);
  });

  it("refuses ambiguous, missing or incomplete searches", async () => {
    expect(
      await findUnboundTestSession("attempt", async () => ({
        data: [session("first", "attempt"), session("second", "attempt")],
        has_more: false,
      })),
    ).toEqual({ status: "ambiguous" });
    expect(
      await findUnboundTestSession("attempt", async () => ({
        data: [session("first", null)],
        has_more: false,
      })),
    ).toEqual({ status: "not_found" });
    let page = 0;
    expect(
      await findUnboundTestSession("attempt", async () => ({
        data: [session(String(page++), page === 1 ? "attempt" : null)],
        has_more: true,
      })),
    ).toEqual({ status: "limit" });
  });

  it("rejects live sessions and invalid pagination", async () => {
    await expect(
      findUnboundTestSession("attempt", async () => ({
        data: [{ ...session("first", "attempt"), livemode: true }],
        has_more: false,
      })),
    ).rejects.toThrow("live Stripe sessions");
    await expect(
      findUnboundTestSession("attempt", async () => ({ data: [], has_more: true })),
    ).rejects.toThrow("pagination");
    await expect(
      findUnboundTestSession("attempt", async () => {
        throw new Error("Stripe unavailable");
      }),
    ).rejects.toThrow("Stripe unavailable");
  });
});

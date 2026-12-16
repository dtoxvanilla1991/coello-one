import { beforeEach, describe, expect, it } from "bun:test";
import {
  bindStoredCheckoutAttempt,
  discardExpiredCheckoutAttempt,
  finishStoredCheckoutAttempt,
  reuseCheckoutAttempt,
} from "./checkoutAttemptStorage";

describe("checkout attempt storage", () => {
  beforeEach(() => sessionStorage.clear());

  it("reuses an attempt across navigation and clears only its matching paid session", () => {
    const key = reuseCheckoutAttempt("original bag");
    expect(reuseCheckoutAttempt("changed bag")).toBe(key);
    bindStoredCheckoutAttempt(key, "cs_test_original");
    expect(finishStoredCheckoutAttempt("cs_test_other", () => {})).toBe(false);
    expect(reuseCheckoutAttempt("changed bag")).toBe(key);
    let paidCart = "";
    expect(finishStoredCheckoutAttempt("cs_test_original", (cart) => (paidCart = cart))).toBe(true);
    expect(paidCart).toBe("original bag");
    expect(reuseCheckoutAttempt("new bag")).not.toBe(key);
  });

  it("preserves the attempt if paid-bag cleanup fails", () => {
    const key = reuseCheckoutAttempt("bag");
    bindStoredCheckoutAttempt(key, "cs_test_paid");
    expect(() =>
      finishStoredCheckoutAttempt("cs_test_paid", () => {
        throw new Error("storage unavailable");
      }),
    ).toThrow("storage unavailable");
    expect(reuseCheckoutAttempt("bag")).toBe(key);
  });

  it("refuses a session bound to another attempt or a different session", () => {
    const key = reuseCheckoutAttempt("bag");
    expect(() => bindStoredCheckoutAttempt(crypto.randomUUID(), "cs_test")).toThrow();
    bindStoredCheckoutAttempt(key, "cs_test");
    expect(() => bindStoredCheckoutAttempt(key, "cs_test_other")).toThrow();
    expect(reuseCheckoutAttempt("bag")).toBe(key);
  });

  it("discards only the specified expired attempt", () => {
    const key = reuseCheckoutAttempt("bag");
    discardExpiredCheckoutAttempt(crypto.randomUUID());
    expect(reuseCheckoutAttempt("bag")).toBe(key);
    discardExpiredCheckoutAttempt(key);
    expect(() => discardExpiredCheckoutAttempt(key)).not.toThrow();
    expect(reuseCheckoutAttempt("bag")).not.toBe(key);
  });
});

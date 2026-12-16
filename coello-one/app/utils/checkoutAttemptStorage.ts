import { z } from "zod";
import type { CartItem } from "@/store/cartStore";

const storageKey = "coello.checkout.attempt";
const storedAttemptSchema = z.object({
  key: z.uuid(),
  cart: z.string().min(1),
  sessionId: z.string().min(1).optional(),
});

export function checkoutCartFingerprint(items: CartItem[], revision: string): string {
  return JSON.stringify([
    revision,
    items.map((item) => [
      item.productSlug,
      item.fit,
      item.color,
      item.size,
      item.quantity,
      Math.round(item.price * 100),
    ]),
  ]);
}

function readAttempt() {
  const value = sessionStorage.getItem(storageKey);
  return value === null ? null : storedAttemptSchema.parse(JSON.parse(value));
}

export function reuseCheckoutAttempt(cart: string): string {
  const current = readAttempt();
  if (current) return current.key;
  const attempt = { key: crypto.randomUUID(), cart };
  sessionStorage.setItem(storageKey, JSON.stringify(attempt));
  return attempt.key;
}

export function bindStoredCheckoutAttempt(key: string, sessionId: string): void {
  const attempt = readAttempt();
  if (!attempt || attempt.key !== key || (attempt.sessionId && attempt.sessionId !== sessionId)) {
    throw new Error("Stored checkout attempt does not match the session.");
  }
  sessionStorage.setItem(storageKey, JSON.stringify({ ...attempt, sessionId }));
}

export function finishStoredCheckoutAttempt(
  sessionId: string,
  beforeRemoval: (cart: string) => void,
): boolean {
  const attempt = readAttempt();
  if (!attempt || attempt.sessionId !== sessionId) return false;
  beforeRemoval(attempt.cart);
  sessionStorage.removeItem(storageKey);
  return true;
}

export function discardExpiredCheckoutAttempt(key: string): void {
  const attempt = readAttempt();
  if (!attempt || attempt.key !== key) return;
  sessionStorage.removeItem(storageKey);
}

import "server-only";

import type { TransactionSQL } from "bun";
import type Stripe from "stripe";
import { deliveryAddressSchema } from "@config/deliveryAddress";
import { checkoutCartSchema } from "@services/checkoutCart";

// TEST-WAIVER: Signed-webhook and MySQL tests exercise the atomic inventory transitions.
export async function applyCheckoutInventory(
  tx: TransactionSQL,
  session: Stripe.Checkout.Session,
  eventType: string,
  livemode: boolean,
): Promise<void> {
  const attemptId = session.metadata?.checkoutAttemptId;
  if (!attemptId) {
    const [bound] = await tx<{ id: string }[]>`
      SELECT id FROM checkout_attempts WHERE session_id = ${session.id} LIMIT 1
    `;
    if (bound) throw new Error("Stripe event is missing its checkout attempt metadata.");
    return;
  }

  const [attempt] = await tx<
    { sessionId: string | null; state: "held" | "paid" | "released"; requestJson: string }[]
  >`
    SELECT session_id AS sessionId, state, request_json AS requestJson
    FROM checkout_attempts WHERE id = ${attemptId} FOR UPDATE
  `;
  if (!attempt || (attempt.sessionId && attempt.sessionId !== session.id) || livemode !== false) {
    throw new Error("Stripe event does not match a test checkout attempt.");
  }
  if (!attempt.sessionId) {
    await tx`UPDATE checkout_attempts SET session_id = ${session.id} WHERE id = ${attemptId}`;
  }

  const paid = session.status === "complete" && session.payment_status === "paid";
  const expired =
    eventType === "checkout.session.expired" &&
    session.status === "expired" &&
    session.payment_status === "unpaid";
  if (paid) {
    if (attempt.state === "released") {
      throw new Error("Paid checkout has a released inventory reservation.");
    }
    const request: unknown = JSON.parse(attempt.requestJson);
    const cart = checkoutCartSchema.parse(request);
    const deliveryAddress =
      request && typeof request === "object" && "deliveryAddress" in request
        ? request.deliveryAddress
        : undefined;
    if (
      (deliveryAddress !== undefined || session.metadata?.deliveryAddressVersion === "coello-v1") &&
      (session.metadata?.deliveryAddressVersion !== "coello-v1" ||
        !deliveryAddressSchema.safeParse(deliveryAddress).success ||
        session.shipping_address_collection != null)
    ) {
      throw new Error("Paid checkout delivery address does not match the reservation.");
    }
    if (
      session.currency?.toLowerCase() !== "gbp" ||
      session.amount_total !== cart.reviewedSubtotal + cart.reviewedShipping
    ) {
      throw new Error("Paid checkout amount does not match its reserved bag.");
    }
  }
  if ((!paid && !expired) || attempt.state !== "held") return;

  const items = await tx<{ inventoryId: number; quantity: number }[]>`
    SELECT inventory_item_id AS inventoryId, quantity
    FROM checkout_attempt_items WHERE attempt_id = ${attemptId} ORDER BY inventory_item_id
  `;
  if (items.length === 0) throw new Error("Checkout attempt has no reserved items.");
  for (const item of items) {
    const quantity = Number(item.quantity);
    const updated = paid
      ? await tx`
          UPDATE inventory_items SET on_hand = on_hand - ${quantity},
            reserved = reserved - ${quantity}
          WHERE id = ${item.inventoryId} AND on_hand >= ${quantity} AND reserved >= ${quantity}
        `
      : await tx`
          UPDATE inventory_items SET reserved = reserved - ${quantity}
          WHERE id = ${item.inventoryId} AND reserved >= ${quantity}
        `;
    if (updated.affectedRows !== 1) {
      throw new Error("Checkout inventory transition failed.");
    }
  }
  const state = paid ? "paid" : "released";
  await tx`UPDATE checkout_attempts SET state = ${state} WHERE id = ${attemptId}`;
}

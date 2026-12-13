import "server-only";

import type Stripe from "stripe";
import { db } from "@config/db";
import type { DeliveryAddress } from "@config/deliveryAddress";
import { CheckoutCartChangedError, resolveCheckoutCart } from "@services/checkoutCart";

type Cart = Parameters<typeof resolveCheckoutCart>[0] & { deliveryAddress: DeliveryAddress };
type ResolvedCart = Awaited<ReturnType<typeof resolveCheckoutCart>>;
type SessionParams = Stripe.Checkout.SessionCreateParams;
type AttemptRow = {
  requestJson: string;
  sessionParamsJson: string;
  sessionId: string | null;
  ageSeconds: number;
  state: "held" | "paid" | "released";
};
type CheckoutReservation = {
  params: SessionParams;
  sessionId: string | null;
  ageSeconds: number;
  state: "held" | "paid";
};

export class CheckoutAttemptExpiredError extends Error {}

function readAttempt(row: AttemptRow, requestJson: string): CheckoutReservation {
  if (row.state === "released") {
    if (!row.sessionId) throw new Error("Released checkout attempt has no Stripe session.");
    throw new CheckoutAttemptExpiredError("Checkout attempt has expired.");
  }
  if (row.requestJson !== requestJson || (row.state === "paid" && !row.sessionId)) {
    throw new CheckoutCartChangedError("Checkout attempt cannot be reused.");
  }
  return {
    params: JSON.parse(row.sessionParamsJson) as SessionParams,
    sessionId: row.sessionId,
    ageSeconds: Number(row.ageSeconds),
    state: row.state,
  };
}

// TEST-WAIVER: Real MySQL tests cover transactional locking and rollback, which SQL mocks cannot.
export async function reserveCheckoutAttempt(
  id: string,
  cart: Cart,
  buildParams: (cart: ResolvedCart) => SessionParams,
): Promise<CheckoutReservation> {
  const requestJson = JSON.stringify(cart);
  return db.begin(async (tx) => {
    const inserted = await tx`
      INSERT INTO checkout_attempts (id, request_json, session_params_json)
      VALUES (${id}, ${requestJson}, '{}')
      ON DUPLICATE KEY UPDATE id = id
    `;
    const [attempt] = await tx<AttemptRow[]>`
      SELECT request_json AS requestJson, session_params_json AS sessionParamsJson,
        session_id AS sessionId, TIMESTAMPDIFF(SECOND, created_at, CURRENT_TIMESTAMP) AS ageSeconds,
        state
      FROM checkout_attempts WHERE id = ${id} FOR UPDATE
    `;
    if (!attempt) throw new Error("Checkout attempt was not persisted.");
    if (inserted.affectedRows !== 1) return readAttempt(attempt, requestJson);

    const resolved = await resolveCheckoutCart(cart, tx);
    const params = buildParams(resolved);
    const paramsJson = JSON.stringify(params);
    const items = resolved.items.map((item, index) => ({ item, requested: cart.items[index] }));
    items.sort((a, b) => a.item.inventoryId - b.item.inventoryId);
    for (const { item, requested } of items) {
      const rows = await tx<
        {
          available: number;
          active: number;
          price: number;
          currency: string;
          slug: string;
          fit: string;
          color: string;
          size: string;
        }[]
      >`
        SELECT i.on_hand - i.reserved AS available, i.active, p.price_minor AS price,
          p.currency_code AS currency, p.slug, i.fit, i.color, i.size
        FROM inventory_items i JOIN products p ON p.id = i.product_id
        WHERE i.id = ${item.inventoryId} FOR UPDATE
      `;
      const row = rows[0];
      if (
        !row ||
        Number(row.active) !== 1 ||
        Number(row.available) < item.quantity ||
        Number(row.price) !== item.unitAmount ||
        row.currency.toUpperCase() !== "GBP" ||
        row.slug !== requested.productSlug ||
        row.fit !== requested.fit ||
        row.color !== requested.color ||
        row.size !== requested.size
      ) {
        throw new CheckoutCartChangedError("Cart price or availability changed.");
      }
      await tx`UPDATE inventory_items SET reserved = reserved + ${item.quantity}
        WHERE id = ${item.inventoryId}`;
      await tx`INSERT INTO checkout_attempt_items (attempt_id, inventory_item_id, quantity)
        VALUES (${id}, ${item.inventoryId}, ${item.quantity})`;
    }
    await tx`UPDATE checkout_attempts SET session_params_json = ${paramsJson} WHERE id = ${id}`;
    return { params, sessionId: null, ageSeconds: 0, state: "held" };
  });
}

// TEST-WAIVER: Session binding is exercised against MySQL in checkout and recovery integration tests.
export async function bindCheckoutAttempt(id: string, sessionId: string): Promise<void> {
  const result = await db`
    UPDATE checkout_attempts SET session_id = ${sessionId}
    WHERE id = ${id} AND (session_id IS NULL OR session_id = ${sessionId})
  `;
  if (result.affectedRows === 0) {
    const [attempt] = await db<{ sessionId: string | null }[]>`
      SELECT session_id AS sessionId FROM checkout_attempts WHERE id = ${id}
    `;
    if (attempt?.sessionId !== sessionId) {
      throw new Error("Checkout attempt is bound to another session.");
    }
  }
}

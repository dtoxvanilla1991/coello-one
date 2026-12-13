import "server-only";

import { z } from "zod";
import { db } from "@config/db";
import { MAX_CART_ITEM_QUANTITY } from "@config/cart";
import { FREE_SHIPPING_ABOVE_PENCE, UK_SHIPPING_PENCE } from "@config/shipping";

const checkoutItemSchema = z.object({
  productSlug: z.string().min(1).max(255),
  fit: z.enum(["male", "female", "unisex"]),
  color: z.string().min(1).max(64),
  size: z.string().min(1).max(64),
  quantity: z.number().int().min(1).max(MAX_CART_ITEM_QUANTITY),
  reviewedUnitAmount: z.number().int().min(1).max(10000000),
});

export const checkoutCartSchema = z.object({
  items: z.array(checkoutItemSchema).min(1).max(20),
  reviewedSubtotal: z.number().int().min(1).max(19800000000),
  reviewedShipping: z.number().int().min(0).max(UK_SHIPPING_PENCE),
});

type CheckoutCart = z.infer<typeof checkoutCartSchema>;
type CheckoutRow = {
  id: number | null;
  active: number | null;
  available: number | null;
  name: string;
  productType: "apparel" | "accessory";
  priceMinor: number;
  currencyCode: string;
};

export class CheckoutCartChangedError extends Error {}

export async function resolveCheckoutCart(cart: CheckoutCart, query: typeof db = db) {
  const resolved = [];
  const inventoryIds = new Set<number>();
  let subtotal = 0;

  for (const item of cart.items) {
    const rows = await query<CheckoutRow[]>`
      SELECT i.id, i.active, i.on_hand - i.reserved AS available,
        p.name, p.product_type AS productType, p.price_minor AS priceMinor,
        p.currency_code AS currencyCode
      FROM products p
      LEFT JOIN inventory_items i ON i.product_id = p.id
        AND i.fit = ${item.fit} AND i.color = ${item.color} AND i.size = ${item.size}
      WHERE p.slug = ${item.productSlug}
      LIMIT 2
    `;
    const row = rows[0];
    if (
      rows.length !== 1 ||
      !row ||
      row.id === null ||
      !Number.isSafeInteger(Number(row.id)) ||
      Number(row.active) !== 1 ||
      row.available === null ||
      !Number.isSafeInteger(Number(row.available)) ||
      Number(row.available) < item.quantity ||
      row.currencyCode.toUpperCase() !== "GBP" ||
      !Number.isSafeInteger(Number(row.priceMinor)) ||
      Number(row.priceMinor) !== item.reviewedUnitAmount ||
      inventoryIds.has(Number(row.id))
    ) {
      throw new CheckoutCartChangedError("Cart price or availability changed.");
    }

    inventoryIds.add(Number(row.id));
    subtotal += Number(row.priceMinor) * item.quantity;
    resolved.push({
      name: row.name,
      description:
        row.productType === "apparel" ? `${item.fit} / ${item.color} / ${item.size}` : undefined,
      inventoryId: Number(row.id),
      unitAmount: Number(row.priceMinor),
      quantity: item.quantity,
    });
  }

  const shipping = subtotal > FREE_SHIPPING_ABOVE_PENCE ? 0 : UK_SHIPPING_PENCE;
  if (subtotal !== cart.reviewedSubtotal || shipping !== cart.reviewedShipping) {
    throw new CheckoutCartChangedError("Cart totals changed.");
  }

  return { items: resolved, subtotal, shipping };
}

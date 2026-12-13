import { db } from "@config/db";

export type InventoryAvailability = "in_stock" | "unavailable" | "unknown";

export interface InventoryVariant {
  product: string;
  fit: "male" | "female" | "unisex";
  color: string;
  size: string;
}

export async function getInventoryAvailability(
  variant: InventoryVariant,
): Promise<InventoryAvailability> {
  const rows = await db<{ active: number | null; inStock: number | null }[]>`
    SELECT i.active, i.on_hand > i.reserved AS inStock
    FROM products p
    LEFT JOIN inventory_items i ON i.product_id = p.id
      AND i.fit = ${variant.fit} AND i.color = ${variant.color} AND i.size = ${variant.size}
    WHERE p.slug = ${variant.product}
    LIMIT 2
  `;

  if (rows.length > 1) {
    throw new Error("Inventory variant matches multiple catalog products.");
  }
  const row = rows[0];
  if (!row || row.active === null) return "unknown";
  return Number(row.active) === 1 && Number(row.inStock) === 1 ? "in_stock" : "unavailable";
}

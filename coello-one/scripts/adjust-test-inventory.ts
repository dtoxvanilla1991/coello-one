import { z } from "zod";
import { db } from "@config/db";

const unsignedInteger = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().int().min(0).max(4_294_967_295));

const argumentsSchema = z.tuple([
  z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().positive().max(Number.MAX_SAFE_INTEGER)),
  unsignedInteger,
  unsignedInteger,
  z.string().trim().min(1).max(64),
  z.string().trim().min(1).max(255),
]);

async function main() {
  try {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "")
    ) {
      throw new Error("Inventory adjustments require the isolated local coello_test database.");
    }

    const [id, expected, next, operator, reason] = argumentsSchema.parse(process.argv.slice(2));
    if (expected === next)
      throw new Error("The new quantity must differ from the current quantity.");

    await db.begin(async (tx) => {
      const rows = await tx<{ on_hand: number; reserved: number }[]>`
        SELECT on_hand, reserved FROM inventory_items WHERE id = ${id} FOR UPDATE`;
      const item = rows[0];
      if (!item) throw new Error("Inventory item does not exist.");
      if (Number(item.on_hand) !== expected) {
        throw new Error("Inventory changed; review the current quantity before retrying.");
      }
      if (next < Number(item.reserved)) {
        throw new Error("The new quantity cannot be lower than reserved stock.");
      }

      await tx`UPDATE inventory_items SET on_hand = ${next} WHERE id = ${id}`;
      await tx`INSERT INTO inventory_adjustments
        (inventory_item_id, previous_on_hand, new_on_hand, reserved_at_change, operator, reason)
        VALUES (${id}, ${expected}, ${next}, ${item.reserved}, ${operator}, ${reason})`;
    });
    console.log("Test inventory adjusted and recorded.");
  } catch (error) {
    console.error("Test inventory adjustment failed:", error);
    process.exitCode = 1;
  } finally {
    await db.close();
  }
}

if (import.meta.main) await main();

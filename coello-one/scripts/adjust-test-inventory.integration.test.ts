import { describe, expect, it } from "bun:test";

const describeDb = process.env.INVENTORY_DB_TESTS === "1" ? describe : describe.skip;

async function adjust(args: string[], env: Record<string, string | undefined> = process.env) {
  const child = Bun.spawn([process.execPath, "scripts/adjust-test-inventory.ts", ...args], {
    env,
    stdout: "ignore",
    stderr: "pipe",
  });
  const [code, error] = await Promise.all([child.exited, new Response(child.stderr).text()]);
  return { code, error };
}

describe("test inventory adjustment safety", () => {
  it("refuses a non-isolated database before connecting", async () => {
    for (const override of [
      { DB_NAME_DEV: "coello" },
      { DB_HOST_DEV: "example.com" },
      { NODE_ENV: "production" },
    ]) {
      const result = await adjust(["1", "3", "4", "test", "count"], {
        ...process.env,
        DB_NAME_DEV: "coello_test",
        DB_HOST_DEV: "127.0.0.1",
        NODE_ENV: "test",
        ...override,
      });
      expect(result.code).toBe(1);
      expect(result.error).toContain("isolated local coello_test database");
    }
  });
});

describeDb("test inventory adjustments with MySQL", () => {
  it("records changes atomically and rejects stale or unsafe adjustments", async () => {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "")
    ) {
      throw new Error("Inventory tests require the isolated local coello_test database.");
    }

    const { db } = await import("@config/db");
    const slug = `adjust-inventory-test-${crypto.randomUUID()}`;
    let productId: number | undefined;
    let inventoryId: number | undefined;
    try {
      await db`INSERT INTO products
        (name, slug, category, product_type, price_minor, currency_code, default_gender, default_size)
        VALUES ('Adjustment test', ${slug}, 'test', 'apparel', 1000, 'GBP', 'male', 'M')`;
      const products = await db<{ id: number }[]>`SELECT id FROM products WHERE slug = ${slug}`;
      productId = Number(products[0].id);
      await db`INSERT INTO inventory_items (product_id, fit, color, size, on_hand, reserved)
        VALUES (${productId}, 'male', 'Test', 'M', 5, 2)`;
      const items = await db<
        { id: number }[]
      >`SELECT id FROM inventory_items WHERE product_id = ${productId}`;
      inventoryId = Number(items[0].id);
      const id = String(inventoryId);

      expect((await adjust([id, "5", "1", "tester", "below reserved"])).code).toBe(1);
      expect((await adjust([id, "4", "6", "tester", "stale count"])).code).toBe(1);
      expect((await adjust([id, "5", "6", " ", "empty operator"])).code).toBe(1);
      expect((await adjust([id, "5", "-1", "tester", "negative count"])).code).toBe(1);
      expect((await adjust([id, "5", "5", "tester", "no change"])).code).toBe(1);
      const rejected =
        await db`SELECT id FROM inventory_adjustments WHERE inventory_item_id = ${inventoryId}`;
      expect(rejected).toHaveLength(0);

      const results = await Promise.all([
        adjust([id, "5", "6", "tester", "first count"]),
        adjust([id, "5", "7", "tester", "second count"]),
      ]);
      expect(results.map((result) => result.code).sort()).toEqual([0, 1]);
      expect(results.find((result) => result.code === 1)?.error).toContain(
        "Inventory changed; review the current quantity",
      );
      const inventory = await db<{ on_hand: number; reserved: number }[]>`
        SELECT on_hand, reserved FROM inventory_items WHERE id = ${inventoryId}`;
      const changes = await db<
        {
          previous_on_hand: number;
          new_on_hand: number;
          reserved_at_change: number;
          operator: string;
          reason: string;
        }[]
      >`SELECT previous_on_hand, new_on_hand, reserved_at_change, operator, reason
        FROM inventory_adjustments WHERE inventory_item_id = ${inventoryId}`;
      expect(changes).toHaveLength(1);
      expect(Number(changes[0].previous_on_hand)).toBe(5);
      expect(Number(changes[0].new_on_hand)).toBe(Number(inventory[0].on_hand));
      expect(Number(changes[0].reserved_at_change)).toBe(2);
      expect(changes[0].operator).toBe("tester");
      expect(["first count", "second count"]).toContain(changes[0].reason);
      expect(Number(inventory[0].reserved)).toBe(2);
    } finally {
      if (inventoryId !== undefined) {
        await db`DELETE FROM inventory_adjustments WHERE inventory_item_id = ${inventoryId}`;
        await db`DELETE FROM inventory_items WHERE id = ${inventoryId}`;
      }
      if (productId !== undefined) await db`DELETE FROM products WHERE id = ${productId}`;
    }
  });
});

import { describe, expect, it } from "bun:test";

const describeDb = process.env.INVENTORY_DB_TESTS === "1" ? describe : describe.skip;

describeDb("inventory availability with MySQL", () => {
  it("uses the selected variant, reserved stock and enforced database constraints", async () => {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "")
    ) {
      throw new Error("Inventory tests require the isolated local coello_test database.");
    }

    const { db } = await import("@config/db");
    const { getInventoryAvailability } = await import("./inventoryAvailability");
    const slug = `inventory-test-${crypto.randomUUID()}`;
    const variant = { product: slug, fit: "male", color: "Test Color", size: "M" } as const;
    let productId: number | undefined;

    try {
      await db`INSERT INTO products
        (name, slug, category, product_type, price_minor, currency_code, default_gender, default_size)
        VALUES ('Inventory test', ${slug}, 'test', 'apparel', 1000, 'GBP', 'male', 'M')`;
      const products = await db<{ id: number }[]>`SELECT id FROM products WHERE slug = ${slug}`;
      expect(products).toHaveLength(1);
      productId = Number(products[0].id);

      expect(await getInventoryAvailability(variant)).toBe("unknown");
      await db`INSERT INTO inventory_items (product_id, fit, color, size, on_hand, reserved)
        VALUES (${productId}, 'male', 'Test Color', 'M', 2, 1)`;
      expect(await getInventoryAvailability(variant)).toBe("in_stock");
      expect(await getInventoryAvailability({ ...variant, size: "L" })).toBe("unknown");

      await expect(
        db`INSERT INTO inventory_items (product_id, fit, color, size)
          VALUES (${productId}, 'male', 'Test Color', 'M')`,
      ).rejects.toThrow();
      await expect(
        db`UPDATE inventory_items SET reserved = 3 WHERE product_id = ${productId}`,
      ).rejects.toThrow();
      await expect(
        db`UPDATE inventory_items SET on_hand = -1 WHERE product_id = ${productId}`,
      ).rejects.toThrow();

      await db`UPDATE inventory_items SET reserved = 2 WHERE product_id = ${productId}`;
      expect(await getInventoryAvailability(variant)).toBe("unavailable");
      await db`UPDATE inventory_items SET reserved = 0, active = 0 WHERE product_id = ${productId}`;
      expect(await getInventoryAvailability(variant)).toBe("unavailable");

      await db`INSERT INTO products
        (name, slug, category, product_type, price_minor, currency_code, default_gender, default_size)
        VALUES ('Duplicate inventory test', ${slug}, 'test', 'apparel', 1000, 'GBP', 'male', 'M')`;
      await expect(getInventoryAvailability(variant)).rejects.toThrow(
        "Inventory variant matches multiple catalog products.",
      );
    } finally {
      if (productId !== undefined) {
        await db`DELETE FROM inventory_items WHERE product_id = ${productId}`;
        await db`DELETE FROM products WHERE slug = ${slug} AND name = 'Duplicate inventory test'`;
        await db`DELETE FROM products WHERE id = ${productId} AND slug = ${slug}`;
      }
    }
  });
});

import { describe, expect, it } from "bun:test";

describe("inventory seed safety", () => {
  it("refuses a database other than the isolated test database", async () => {
    const child = Bun.spawn([process.execPath, "scripts/seed-inventory.ts"], {
      env: {
        ...process.env,
        NODE_ENV: "development",
        DB_HOST_DEV: "127.0.0.1",
        DB_NAME_DEV: "not_the_test_database",
      },
      stdout: "ignore",
      stderr: "pipe",
    });
    const error = await new Response(child.stderr).text();
    expect(await child.exited).toBe(1);
    expect(error).toContain("Inventory seeding requires the isolated local coello_test database.");
  });
});

const describeDb = process.env.INVENTORY_DB_TESTS === "1" ? describe : describe.skip;

describeDb("isolated inventory seeding", () => {
  it("rolls back invalid fixtures and prevents concurrent or repeated overwrites", async () => {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "")
    ) {
      throw new Error("Inventory tests require the isolated local coello_test database.");
    }

    const { db } = await import("@config/db");
    const slug = `seed-inventory-test-${crypto.randomUUID()}`;
    const path = `/tmp/coello-inventory-${crypto.randomUUID()}.json`;
    const row = { product: slug, fit: "unisex", color: "Test", size: "One Size", onHand: 3 };
    const runSeed = async () => {
      const child = Bun.spawn([process.execPath, "scripts/seed-inventory.ts", path], {
        env: process.env,
        stdout: "ignore",
        stderr: "pipe",
      });
      const [code, error] = await Promise.all([child.exited, new Response(child.stderr).text()]);
      return { code, error };
    };
    let createdProduct = false;
    try {
      const current = await db`SELECT COUNT(*) AS count FROM inventory_items`;
      expect(Number(current[0].count)).toBe(0);
      await db`INSERT INTO products
        (name, slug, category, product_type, price_minor, currency_code, default_gender, default_color, default_size)
        VALUES ('Inventory seed test', ${slug}, 'test', 'accessory', 1000, 'GBP', 'unisex', 'Test', 'One Size')`;
      createdProduct = true;

      await Bun.write(path, JSON.stringify([row, { ...row, size: "Invalid" }]));
      const invalid = await runSeed();
      expect(invalid.code).toBe(1);
      expect(invalid.error).toContain("Fixture accessory variant does not match the catalog.");
      const afterFailure = await db`SELECT COUNT(*) AS count FROM inventory_items`;
      expect(Number(afterFailure[0].count)).toBe(0);

      await Bun.write(path, JSON.stringify([row]));
      const results = await Promise.all([runSeed(), runSeed()]);
      expect(results.map((result) => result.code).sort()).toEqual([0, 1]);
      expect(results.find((result) => result.code === 1)?.error).toContain(
        "Inventory is not empty",
      );
      const seeded = await db`SELECT on_hand, reserved FROM inventory_items i
        JOIN products p ON p.id = i.product_id WHERE p.slug = ${slug}`;
      expect(seeded).toHaveLength(1);
      expect(Number(seeded[0].on_hand)).toBe(3);
      expect(Number(seeded[0].reserved)).toBe(0);
      expect((await runSeed()).code).toBe(1);
    } finally {
      if (createdProduct) {
        await db`DELETE FROM inventory_items WHERE product_id IN (SELECT id FROM products WHERE slug = ${slug})`;
        await db`DELETE FROM products WHERE slug = ${slug}`;
      }
      if (await Bun.file(path).exists()) await Bun.file(path).delete();
    }
  });
});

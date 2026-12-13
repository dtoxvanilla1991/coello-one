import { describe, expect, it } from "bun:test";

describe("catalog seed safety", () => {
  it("refuses a database other than the isolated test database", async () => {
    const child = Bun.spawn([process.execPath, "scripts/seed.ts"], {
      env: {
        ...process.env,
        NODE_ENV: "development",
        DB_HOST_DEV: "127.0.0.1",
        DB_NAME_DEV: "not_the_test_database",
        DB_USER_DEV: "invalid_test_user",
        DB_PASS_DEV: "invalid_test_password",
      },
      stdout: "ignore",
      stderr: "pipe",
    });

    const message = await new Response(child.stderr).text();
    expect(await child.exited).toBe(1);
    expect(message).toContain("Seeding requires the isolated local coello_test database.");
  });
});

const describeDb = process.env.CATALOG_DB_TESTS === "1" ? describe : describe.skip;

describeDb("isolated catalog seeding", () => {
  it("seeds an empty test catalog and refuses to overwrite it", async () => {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "")
    ) {
      throw new Error("Catalog tests require the isolated local coello_test database.");
    }

    const { db } = await import("@config/db");
    const before = await db`SELECT COUNT(*) AS count FROM products`;
    expect(Number(before[0].count)).toBe(0);

    const runSeed = async () => {
      const child = Bun.spawn([process.execPath, "scripts/seed.ts"], {
        env: process.env,
        stdout: "ignore",
        stderr: "pipe",
      });
      const [code, error] = await Promise.all([child.exited, new Response(child.stderr).text()]);
      return { code, error };
    };

    let seeded = false;
    try {
      const first = await runSeed();
      if (first.code !== 0) {
        throw new Error(`Test catalog seed failed: ${first.error}`);
      }
      seeded = true;
      const products = await db<
        { public_id: number; price_minor: number }[]
      >`SELECT public_id, price_minor FROM products ORDER BY public_id`;
      expect(products.map((product) => [product.public_id, product.price_minor])).toEqual([
        [6000, 4500],
        [6301, 2000],
      ]);
      const variants = await db`SELECT COUNT(*) AS count FROM product_variants`;
      expect(Number(variants[0].count)).toBe(2);
      const second = await runSeed();
      expect(second.code).toBe(1);
      expect(second.error).toContain("The test catalog is not empty");
      const after = await db`SELECT COUNT(*) AS count FROM products`;
      expect(Number(after[0].count)).toBe(2);
    } finally {
      if (seeded) {
        await db`DELETE FROM products WHERE public_id IN (6000, 6301)`;
      }
    }
  });
});

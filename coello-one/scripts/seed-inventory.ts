import { z } from "zod";
import { db } from "@config/db";

const inventoryFixture = z
  .array(
    z.strictObject({
      product: z.string().min(1).max(255),
      fit: z.enum(["male", "female", "unisex"]),
      color: z.string().min(1).max(64),
      size: z.string().min(1).max(64),
      onHand: z.number().int().min(0).max(4_294_967_295),
    }),
  )
  .min(1)
  .max(500);

async function main() {
  try {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.DB_NAME_DEV !== "coello_test" ||
      !["127.0.0.1", "localhost"].includes(process.env.DB_HOST_DEV ?? "")
    ) {
      throw new Error("Inventory seeding requires the isolated local coello_test database.");
    }

    const fixturePath = process.argv[2];
    if (!fixturePath) throw new Error("Provide a path to the private inventory fixture.");
    const items = inventoryFixture.parse(await Bun.file(fixturePath).json());

    await db.begin(async (tx) => {
      await tx`SELECT id FROM products FOR UPDATE`;
      const current = await tx<
        { count: number | bigint }[]
      >`SELECT COUNT(*) AS count FROM inventory_items`;
      if (Number(current[0]?.count) !== 0) {
        throw new Error("Inventory is not empty; existing stock will not be changed.");
      }

      for (const item of items) {
        const products = await tx<
          {
            id: number;
            product_type: string;
            default_gender: string;
            default_color: string | null;
            default_size: string;
          }[]
        >`SELECT id, product_type, default_gender, default_color, default_size
          FROM products WHERE slug = ${item.product}`;
        if (products.length !== 1) throw new Error("Fixture product is missing or ambiguous.");
        const product = products[0];

        if (product.product_type === "apparel") {
          const variants = await tx`SELECT v.id
            FROM product_variants v
            JOIN variant_colors c ON c.variant_id = v.id
            JOIN variant_size_guides s ON s.variant_id = v.id
            WHERE v.product_id = ${product.id} AND v.variant_gender = ${item.fit}
              AND c.color_name = ${item.color} AND s.size_key = ${item.size}
            LIMIT 2`;
          if (variants.length !== 1)
            throw new Error("Fixture apparel variant is missing or ambiguous.");
        } else if (
          product.product_type !== "accessory" ||
          product.default_gender !== item.fit ||
          product.default_color !== item.color ||
          product.default_size !== item.size
        ) {
          throw new Error("Fixture accessory variant does not match the catalog.");
        }

        await tx`INSERT INTO inventory_items (product_id, fit, color, size, on_hand)
          VALUES (${product.id}, ${item.fit}, ${item.color}, ${item.size}, ${item.onHand})`;
      }
    });
    console.log("Test inventory seeded.");
  } catch (error) {
    console.error("Test inventory seeding failed:", error);
    process.exitCode = 1;
  } finally {
    await db.close();
  }
}

await main();

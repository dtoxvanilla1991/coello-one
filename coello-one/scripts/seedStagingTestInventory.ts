import { SQL } from "bun";
import { getStagingTestInventoryConfig } from "../config/stagingDatabase";

const PRODUCT = {
  name: "One Sleeve Classic",
  slug: "one-sleeve-classic",
  category: "one-sleeve-classic",
  productType: "apparel",
  priceMinor: 4500,
  currencyCode: "GBP",
  heroImage: "/athletes/vertical/coello_one_classic_gray_front.png",
  defaultGender: "male",
  defaultSize: "M",
  defaultColor: "Stone Gray",
} as const;

const VARIANT = {
  fit: "male",
  color: "Sea Blue",
  size: "M",
} as const;

const seedStagingTestInventory = async () => {
  const config = getStagingTestInventoryConfig();
  const caCertificate = Bun.file(config.caCertificatePath);
  if (!(await caCertificate.exists())) {
    throw new Error("STAGING_DB_CA_CERT does not point to an existing CA certificate.");
  }

  const sql = new SQL({
    adapter: "mysql",
    hostname: config.hostname,
    port: config.port,
    username: config.username,
    password: config.password,
    database: config.database,
    tls: {
      ca: caCertificate,
      rejectUnauthorized: true,
    },
    max: 1,
    connectionTimeout: 10,
  });

  try {
    const [identity] = await sql<{ database_name: string; current_account: string }[]>`
      SELECT DATABASE() AS database_name, CURRENT_USER() AS current_account
    `;
    if (identity?.database_name !== config.database) {
      throw new Error("Connected database does not match coello_staging.");
    }
    if (!identity.current_account.startsWith(`${config.username}@`)) {
      throw new Error("Connected MySQL account does not match main-staging.");
    }

    await sql.begin(async (tx) => {
      const products = await tx<
        {
          id: number;
          name: string;
          category: string;
          product_type: string;
          price_minor: number;
          currency_code: string;
          default_gender: string;
          default_size: string;
          default_color: string | null;
        }[]
      >`
        SELECT
          id,
          name,
          category,
          product_type,
          price_minor,
          currency_code,
          default_gender,
          default_size,
          default_color
        FROM products
        WHERE slug = ${PRODUCT.slug}
        FOR UPDATE
      `;

      if (products.length > 1) {
        throw new Error("Multiple products use the expected staging fixture slug.");
      }

      let productId: number;
      const existingProduct = products[0];
      if (existingProduct) {
        const matchesExpectedProduct =
          existingProduct.name === PRODUCT.name &&
          existingProduct.category === PRODUCT.category &&
          existingProduct.product_type === PRODUCT.productType &&
          Number(existingProduct.price_minor) === PRODUCT.priceMinor &&
          existingProduct.currency_code === PRODUCT.currencyCode &&
          existingProduct.default_gender === PRODUCT.defaultGender &&
          existingProduct.default_size === PRODUCT.defaultSize &&
          existingProduct.default_color === PRODUCT.defaultColor;
        if (!matchesExpectedProduct) {
          throw new Error(
            "Existing product does not match the expected One Sleeve Classic fixture.",
          );
        }
        productId = Number(existingProduct.id);
      } else {
        await tx`
          INSERT INTO products (
            name,
            slug,
            category,
            product_type,
            price_minor,
            currency_code,
            hero_image,
            default_gender,
            default_size,
            default_color
          )
          VALUES (
            ${PRODUCT.name},
            ${PRODUCT.slug},
            ${PRODUCT.category},
            ${PRODUCT.productType},
            ${PRODUCT.priceMinor},
            ${PRODUCT.currencyCode},
            ${PRODUCT.heroImage},
            ${PRODUCT.defaultGender},
            ${PRODUCT.defaultSize},
            ${PRODUCT.defaultColor}
          )
        `;
        const [insertedProduct] = await tx<{ id: number }[]>`
          SELECT id FROM products WHERE slug = ${PRODUCT.slug} FOR UPDATE
        `;
        if (!insertedProduct) {
          throw new Error("The staging product fixture was not inserted.");
        }
        productId = Number(insertedProduct.id);
      }

      const inventory = await tx<{ id: number }[]>`
        SELECT id
        FROM inventory_items
        WHERE product_id = ${productId}
          AND fit = ${VARIANT.fit}
          AND color = ${VARIANT.color}
          AND size = ${VARIANT.size}
        FOR UPDATE
      `;
      if (inventory.length > 0) {
        throw new Error(
          "The staging variant already has an inventory row; refusing to overwrite its stock.",
        );
      }

      await tx`
        INSERT INTO inventory_items (product_id, fit, color, size, on_hand, reserved, active)
        VALUES (${productId}, ${VARIANT.fit}, ${VARIANT.color}, ${VARIANT.size}, 1, 0, 1)
      `;
    });

    console.info(
      "Created the staging-only One Sleeve Classic / male / Sea Blue / M fixture with one unit.",
    );
  } finally {
    await sql.close({ timeout: 5 });
  }
};

if (import.meta.main) {
  seedStagingTestInventory().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}

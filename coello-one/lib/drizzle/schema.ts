import { sql } from "drizzle-orm";
import {
  bigint,
  char,
  check,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  serial,
  text,
  timestamp,
  tinyint,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

const genderEnum = ["male", "female", "unisex"] as const;
const productTypeEnum = ["apparel", "accessory"] as const;

export const products = mysqlTable("products", {
  id: serial("id").primaryKey(),
  publicId: int("public_id").unique(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull(),
  category: varchar("category", { length: 128 }).notNull(),
  productType: mysqlEnum("product_type", productTypeEnum).notNull(),
  description: text("description"),
  priceMinor: int("price_minor").notNull(),
  currencyCode: char("currency_code", { length: 3 }).notNull(),
  heroImage: varchar("hero_image", { length: 512 }),
  defaultGender: mysqlEnum("default_gender", genderEnum).notNull(),
  defaultSize: varchar("default_size", { length: 64 }).notNull(),
  defaultColor: varchar("default_color", { length: 64 }),
  includeInPopularFeed: tinyint("include_in_popular_feed").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const productsSlugIdx = uniqueIndex("products_slug_unique").on(products.slug);
export const productsPublicIdIdx = uniqueIndex("products_public_id_unique").on(products.publicId);

export const inventoryItems = mysqlTable(
  "inventory_items",
  {
    id: serial("id").primaryKey(),
    productId: bigint("product_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    fit: mysqlEnum("fit", genderEnum).notNull(),
    color: varchar("color", { length: 64 }).notNull(),
    size: varchar("size", { length: 64 }).notNull(),
    onHand: int("on_hand", { unsigned: true }).notNull().default(0),
    reserved: int("reserved", { unsigned: true }).notNull().default(0),
    active: tinyint("active").notNull().default(1),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (table) => [
    uniqueIndex("inventory_items_variant_unique").on(
      table.productId,
      table.fit,
      table.color,
      table.size,
    ),
    check("inventory_items_reserved_check", sql`${table.reserved} <= ${table.onHand}`),
    check("inventory_items_active_check", sql`${table.active} IN (0, 1)`),
  ],
);

export const inventoryAdjustments = mysqlTable("inventory_adjustments", {
  id: serial("id").primaryKey(),
  inventoryItemId: bigint("inventory_item_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => inventoryItems.id, { onDelete: "restrict" }),
  previousOnHand: int("previous_on_hand", { unsigned: true }).notNull(),
  newOnHand: int("new_on_hand", { unsigned: true }).notNull(),
  reservedAtChange: int("reserved_at_change", { unsigned: true }).notNull(),
  operator: varchar("operator", { length: 64 }).notNull(),
  reason: varchar("reason", { length: 255 }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const checkoutAttempts = mysqlTable("checkout_attempts", {
  id: char("id", { length: 36 }).primaryKey(),
  requestJson: text("request_json").notNull(),
  sessionParamsJson: text("session_params_json").notNull(),
  sessionId: varchar("session_id", { length: 255 }).unique(),
  state: mysqlEnum("state", ["held", "paid", "released"]).notNull().default("held"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
});

export const checkoutAttemptItems = mysqlTable(
  "checkout_attempt_items",
  {
    attemptId: char("attempt_id", { length: 36 })
      .notNull()
      .references(() => checkoutAttempts.id, { onDelete: "restrict" }),
    inventoryItemId: bigint("inventory_item_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => inventoryItems.id, { onDelete: "restrict" }),
    quantity: int("quantity", { unsigned: true }).notNull(),
  },
  (table) => [
    uniqueIndex("checkout_attempt_items_unique").on(table.attemptId, table.inventoryItemId),
    check("checkout_attempt_items_quantity_check", sql`${table.quantity} > 0`),
  ],
);

export const productMedia = mysqlTable("product_media", {
  id: serial("id").primaryKey(),
  productId: bigint("product_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  imageUrl: varchar("image_url", { length: 512 }).notNull(),
  altText: varchar("alt_text", { length: 255 }),
  sortOrder: int("sort_order").notNull().default(0),
});

export const productVariants = mysqlTable("product_variants", {
  id: serial("id").primaryKey(),
  productId: bigint("product_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  gender: mysqlEnum("variant_gender", genderEnum).notNull(),
  label: varchar("label", { length: 64 }).notNull(),
  defaultColorName: varchar("default_color_name", { length: 64 }),
  isDefault: tinyint("is_default").notNull().default(0),
});

export const productVariantUniqueIdx = uniqueIndex("product_variant_gender_unique").on(
  productVariants.productId,
  productVariants.gender,
);

export const variantColors = mysqlTable("variant_colors", {
  id: serial("id").primaryKey(),
  variantId: bigint("variant_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => productVariants.id, { onDelete: "cascade" }),
  publicId: int("public_id").notNull(),
  colorName: varchar("color_name", { length: 64 }).notNull(),
  swatchClass: varchar("swatch_class", { length: 64 }).notNull(),
  ringClass: varchar("ring_class", { length: 64 }),
  imageUrl: varchar("image_url", { length: 512 }),
  isPopularPick: tinyint("is_popular_pick").notNull().default(0),
  popularRank: int("popular_rank"),
});

export const variantColorPublicIdIdx = uniqueIndex("variant_color_public_id_unique").on(
  variantColors.publicId,
);
export const variantColorNameIdx = uniqueIndex("variant_color_name_unique").on(
  variantColors.variantId,
  variantColors.colorName,
);

export const variantSizeGuides = mysqlTable("variant_size_guides", {
  id: serial("id").primaryKey(),
  variantId: bigint("variant_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => productVariants.id, { onDelete: "cascade" }),
  sizeKey: varchar("size_key", { length: 8 }).notNull(),
  sizeLabel: varchar("size_label", { length: 32 }).notNull(),
  chestCm: varchar("chest_cm", { length: 16 }).notNull(),
  waistCm: varchar("waist_cm", { length: 16 }).notNull(),
  hipsCm: varchar("hips_cm", { length: 16 }).notNull(),
});

export const variantSizeGuideIdx = uniqueIndex("variant_size_key_unique").on(
  variantSizeGuides.variantId,
  variantSizeGuides.sizeKey,
);

export const accessorySpecs = mysqlTable("accessory_specs", {
  id: serial("id").primaryKey(),
  productId: bigint("product_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  subtitle: varchar("subtitle", { length: 128 }),
  description: text("description"),
  defaultFit: varchar("default_fit", { length: 32 }),
});

export const accessorySpecsUniqueIdx = uniqueIndex("accessory_specs_product_unique").on(
  accessorySpecs.productId,
);

export const accessoryStrengthLevels = mysqlTable("accessory_strength_levels", {
  id: serial("id").primaryKey(),
  productId: bigint("product_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  levelKey: varchar("level_key", { length: 32 }).notNull(),
  badgeLabel: varchar("badge_label", { length: 128 }).notNull(),
  resistanceRange: varchar("resistance_range", { length: 64 }).notNull(),
  focusText: varchar("focus_text", { length: 255 }).notNull(),
  sortOrder: int("sort_order").notNull().default(0),
});

export const accessoryStrengthLevelIdx = uniqueIndex("accessory_strength_level_unique").on(
  accessoryStrengthLevels.productId,
  accessoryStrengthLevels.levelKey,
);

export const accessoryKitItems = mysqlTable("accessory_kit_items", {
  id: serial("id").primaryKey(),
  productId: bigint("product_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  description: varchar("description", { length: 255 }).notNull(),
  sortOrder: int("sort_order").notNull().default(0),
});

export const accessoryKitItemIdx = uniqueIndex("accessory_kit_item_unique").on(
  accessoryKitItems.productId,
  accessoryKitItems.sortOrder,
);

export const stripeOrders = mysqlTable(
  "stripe_orders",
  {
    id: serial("id").primaryKey(),
    sessionId: varchar("session_id", { length: 255 }).notNull(),
    status: varchar("status", { length: 32 }),
    paymentStatus: varchar("payment_status", { length: 32 }),
    currency: char("currency", { length: 3 }),
    amountTotal: int("amount_total"),
    customerEmail: varchar("customer_email", { length: 255 }),
    locale: varchar("locale", { length: 16 }),
    metadataJson: text("metadata_json"),
    createdAt: timestamp("created_at").defaultNow(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (table) => [uniqueIndex("stripe_orders_session_id_unique").on(table.sessionId)],
);

export const stripeOrderEvents = mysqlTable(
  "stripe_order_events",
  {
    id: serial("id").primaryKey(),
    stripeEventId: varchar("stripe_event_id", { length: 255 }).notNull(),
    sessionId: varchar("session_id", { length: 255 }),
    eventType: varchar("event_type", { length: 255 }).notNull(),
    stripeCreated: int("stripe_created").notNull(),
    payloadJson: text("payload_json").notNull(),
    receivedAt: timestamp("received_at").defaultNow(),
    processedAt: timestamp("processed_at"),
  },
  (table) => [
    uniqueIndex("stripe_order_events_event_id_unique").on(table.stripeEventId),
    index("stripe_order_events_session_idx").on(table.sessionId),
  ],
);

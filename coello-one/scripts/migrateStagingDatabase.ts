import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql, { type RowDataPacket } from "mysql2/promise";
import { getStagingMigrationDatabaseConfig } from "../config/stagingDatabase";

type MigrationJournal = {
  entries: { tag: string; when: number }[];
};

const expectedApplicationTables = [
  "accessory_kit_items",
  "accessory_specs",
  "accessory_strength_levels",
  "checkout_attempt_items",
  "checkout_attempts",
  "inventory_adjustments",
  "inventory_items",
  "product_media",
  "product_variants",
  "products",
  "stripe_order_events",
  "stripe_orders",
  "variant_colors",
  "variant_size_guides",
];

const migrateStagingDatabase = async () => {
  const config = getStagingMigrationDatabaseConfig();
  const caCertificate = Bun.file(config.caCertificatePath);
  if (!(await caCertificate.exists())) {
    throw new Error("STAGING_DB_CA_CERT does not point to an existing CA certificate.");
  }

  const journal = (await Bun.file("./drizzle/migrations/meta/_journal.json").json()) as
    MigrationJournal | undefined;
  if (
    !journal ||
    !Array.isArray(journal.entries) ||
    journal.entries.length === 0 ||
    journal.entries.some(
      (entry) => !entry || typeof entry.tag !== "string" || !Number.isSafeInteger(entry.when),
    )
  ) {
    throw new Error("The Drizzle migration journal is missing or invalid.");
  }
  const expectedTimestamps = journal.entries.map((entry) => entry.when);
  if (
    expectedTimestamps.some(
      (timestamp, index) => index > 0 && timestamp <= expectedTimestamps[index - 1],
    )
  ) {
    throw new Error("The Drizzle migration journal is not in chronological order.");
  }

  const connection = await mysql.createConnection({
    host: config.hostname,
    port: config.port,
    user: config.username,
    password: config.password,
    database: config.database,
    ssl: {
      ca: await caCertificate.text(),
      rejectUnauthorized: true,
    },
    connectTimeout: 10_000,
  });
  let primaryKeyPolicyDisabled = false;

  try {
    const [identityRows] = await connection.query<
      (RowDataPacket & {
        database_name: string;
        account: string;
        require_primary_key: number;
      })[]
    >(
      "SELECT DATABASE() AS database_name, CURRENT_USER() AS account, " +
        "@@SESSION.sql_require_primary_key AS require_primary_key",
    );
    const identity = identityRows[0];
    if (
      !identity ||
      identity.database_name !== "coello_staging" ||
      !identity.account.startsWith("doadmin@") ||
      Number(identity.require_primary_key) !== 1
    ) {
      throw new Error(
        "Staging database identity or primary-key policy did not match expectations.",
      );
    }

    const readTableNames = async () => {
      const [rows] = await connection.query<(RowDataPacket & { table_name: string })[]>(
        "SELECT TABLE_NAME AS table_name FROM information_schema.tables " +
          "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME",
      );
      return rows.map((row) => row.table_name);
    };
    const readAppliedTimestamps = async () => {
      const [rows] = await connection.query<(RowDataPacket & { created_at: number | string })[]>(
        "SELECT created_at FROM __drizzle_migrations ORDER BY created_at ASC",
      );
      return rows.map((row) => Number(row.created_at));
    };
    const expectedTableNames = [...expectedApplicationTables, "__drizzle_migrations"].sort();
    const sameValues = (actual: string[] | number[], expected: string[] | number[]) =>
      JSON.stringify(actual) === JSON.stringify(expected);

    const initialTables = await readTableNames();
    let migrationState: "fresh" | "resume" | "complete";
    if (initialTables.length === 0) {
      migrationState = "fresh";
    } else {
      if (!sameValues(initialTables, expectedTableNames)) {
        throw new Error(
          "Staging contains an unexpected schema. Refusing to migrate; inspect it before proceeding.",
        );
      }

      const appliedTimestamps = await readAppliedTimestamps();
      if (sameValues(appliedTimestamps, expectedTimestamps)) {
        migrationState = "complete";
      } else if (
        sameValues(appliedTimestamps, expectedTimestamps.slice(0, -1)) &&
        expectedTimestamps.length > 1
      ) {
        const [tablesWithoutPrimaryKeys] = await connection.query<
          (RowDataPacket & { table_name: string })[]
        >(
          "SELECT t.TABLE_NAME AS table_name FROM information_schema.tables t " +
            "LEFT JOIN information_schema.table_constraints c " +
            "ON c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME " +
            "AND c.CONSTRAINT_TYPE = 'PRIMARY KEY' " +
            "WHERE t.TABLE_SCHEMA = DATABASE() AND t.TABLE_TYPE = 'BASE TABLE' " +
            "AND c.CONSTRAINT_NAME IS NULL",
        );
        const [indexRows] = await connection.query<
          (RowDataPacket & {
            index_name: string;
            column_name: string;
            seq_in_index: number;
            non_unique: number;
          })[]
        >(
          "SELECT INDEX_NAME AS index_name, COLUMN_NAME AS column_name, " +
            "SEQ_IN_INDEX AS seq_in_index, NON_UNIQUE AS non_unique " +
            "FROM information_schema.statistics WHERE TABLE_SCHEMA = DATABASE() " +
            "AND TABLE_NAME = 'checkout_attempt_items' " +
            "AND INDEX_NAME = 'checkout_attempt_items_unique' ORDER BY SEQ_IN_INDEX",
        );
        const oldUniqueIndex = indexRows.filter((row) => Number(row.non_unique) === 0);
        if (
          !sameValues(
            tablesWithoutPrimaryKeys.map((row) => row.table_name),
            ["checkout_attempt_items"],
          ) ||
          !sameValues(
            oldUniqueIndex.map((row) => row.column_name),
            ["attempt_id", "inventory_item_id"],
          )
        ) {
          throw new Error(
            "The partially migrated staging schema does not match the safe resume state.",
          );
        }
        migrationState = "resume";
      } else {
        throw new Error(
          "Staging migration history is partial or unexpected. Inspect the schema before retrying.",
        );
      }
    }

    if (migrationState !== "complete") {
      if (migrationState === "fresh") {
        await connection.query("SET SESSION sql_require_primary_key = 0");
        primaryKeyPolicyDisabled = true;
      }
      try {
        await migrate(drizzle({ client: connection }), {
          migrationsFolder: "./drizzle/migrations",
        });
      } finally {
        if (primaryKeyPolicyDisabled) {
          await connection.query("SET SESSION sql_require_primary_key = 1");
          primaryKeyPolicyDisabled = false;
        }
      }
    }

    const appliedTimestamps = await readAppliedTimestamps();
    if (!sameValues(appliedTimestamps, expectedTimestamps)) {
      throw new Error("Applied migration history does not match the repository journal.");
    }

    const actualTables = await readTableNames();
    if (!sameValues(actualTables, expectedTableNames)) {
      throw new Error("Migration verification found missing or unexpected tables.");
    }

    const [tablesWithoutPrimaryKeys] = await connection.query<
      (RowDataPacket & { table_name: string })[]
    >(
      "SELECT t.TABLE_NAME AS table_name FROM information_schema.tables t " +
        "LEFT JOIN information_schema.table_constraints c " +
        "ON c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME " +
        "AND c.CONSTRAINT_TYPE = 'PRIMARY KEY' " +
        "WHERE t.TABLE_SCHEMA = DATABASE() AND t.TABLE_TYPE = 'BASE TABLE' " +
        "AND c.CONSTRAINT_NAME IS NULL",
    );
    if (tablesWithoutPrimaryKeys.length > 0) {
      throw new Error(
        `Migration verification found tables without primary keys: ${tablesWithoutPrimaryKeys
          .map((table) => table.table_name)
          .join(", ")}.`,
      );
    }

    const [checkoutPrimaryKeyRows] = await connection.query<
      (RowDataPacket & { column_name: string })[]
    >(
      "SELECT COLUMN_NAME AS column_name FROM information_schema.statistics " +
        "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'checkout_attempt_items' " +
        "AND INDEX_NAME = 'PRIMARY' ORDER BY SEQ_IN_INDEX",
    );
    if (
      !sameValues(
        checkoutPrimaryKeyRows.map((column) => column.column_name),
        ["attempt_id", "inventory_item_id"],
      )
    ) {
      throw new Error("checkout_attempt_items does not have the expected composite primary key.");
    }

    const [policyRows] = await connection.query<
      (RowDataPacket & { require_primary_key: number })[]
    >("SELECT @@SESSION.sql_require_primary_key AS require_primary_key");
    if (Number(policyRows[0]?.require_primary_key) !== 1) {
      throw new Error("The staging primary-key policy was not restored.");
    }

    console.log(
      `Staging migrations ${migrationState === "complete" ? "already applied and verified" : "applied and verified"}: ` +
        `${expectedTimestamps.length} migrations, ${expectedApplicationTables.length} application tables, all with primary keys.`,
    );
  } finally {
    if (primaryKeyPolicyDisabled) {
      await connection.query("SET SESSION sql_require_primary_key = 1");
    }
    await connection.end();
  }
};

if (import.meta.main) {
  migrateStagingDatabase().catch((error: unknown) => {
    console.error(
      "Staging migrations failed. MySQL may have committed earlier DDL; inspect the schema before retrying.",
      error instanceof Error ? error.message : "Unknown error",
    );
    process.exitCode = 1;
  });
}

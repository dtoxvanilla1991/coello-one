export type StagingDatabaseConfig = {
  hostname: string;
  port: number;
  username: string;
  password: string;
  database: string;
  caCertificatePath: string;
};

const requiredValue = (env: Record<string, string | undefined>, key: string) => {
  const value = env[key];
  if (!value) {
    throw new Error(`Missing required staging setting: ${key}`);
  }
  return value;
};

type StagingDatabaseTarget = Pick<
  StagingDatabaseConfig,
  "hostname" | "port" | "database" | "caCertificatePath"
>;

const getStagingDatabaseTarget = (
  env: Record<string, string | undefined>,
): StagingDatabaseTarget => {
  if (env.NODE_ENV === "production") {
    throw new Error("Staging database operations cannot run in production.");
  }

  const hostname = requiredValue(env, "STAGING_DB_HOST");
  if (!hostname.endsWith(".db.ondigitalocean.com")) {
    throw new Error("STAGING_DB_HOST must be a DigitalOcean managed database host.");
  }

  const database = requiredValue(env, "STAGING_DB_NAME");
  if (database !== "coello_staging") {
    throw new Error("STAGING_DB_NAME must be coello_staging.");
  }

  const port = Number(requiredValue(env, "STAGING_DB_PORT"));
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("STAGING_DB_PORT must be an integer between 1 and 65535.");
  }

  return {
    hostname,
    port,
    database,
    caCertificatePath: requiredValue(env, "STAGING_DB_CA_CERT"),
  };
};

export const getStagingDatabaseConfig = (
  env: Record<string, string | undefined> = process.env,
): StagingDatabaseConfig => {
  if (env.STAGING_DB_CONFIRM !== "coello-staging-read-only") {
    throw new Error(
      "Set STAGING_DB_CONFIRM=coello-staging-read-only to explicitly enable this check.",
    );
  }

  return {
    ...getStagingDatabaseTarget(env),
    username: requiredValue(env, "STAGING_DB_USER"),
    password: requiredValue(env, "STAGING_DB_PASSWORD"),
  };
};

export const getStagingTestInventoryConfig = (
  env: Record<string, string | undefined> = process.env,
): StagingDatabaseConfig => {
  if (env.STAGING_TEST_INVENTORY_CONFIRM !== "seed-one-coello-staging-test-unit") {
    throw new Error(
      "Set STAGING_TEST_INVENTORY_CONFIRM=seed-one-coello-staging-test-unit to explicitly enable the staging fixture.",
    );
  }

  const username = requiredValue(env, "STAGING_DB_USER");
  if (username !== "main-staging") {
    throw new Error("Staging test inventory requires the restricted main-staging account.");
  }

  return {
    ...getStagingDatabaseTarget(env),
    username,
    password: requiredValue(env, "STAGING_DB_PASSWORD"),
  };
};

export const getStagingMigrationDatabaseConfig = (
  env: Record<string, string | undefined> = process.env,
): StagingDatabaseConfig => {
  if (env.STAGING_MIGRATION_CONFIRM !== "apply-coello-staging-migrations") {
    throw new Error(
      "Set STAGING_MIGRATION_CONFIRM=apply-coello-staging-migrations to explicitly enable staging migrations.",
    );
  }

  const username = requiredValue(env, "STAGING_ADMIN_USER");
  if (username !== "doadmin") {
    throw new Error("STAGING_ADMIN_USER must be doadmin for staging migrations.");
  }

  return {
    ...getStagingDatabaseTarget(env),
    username,
    password: requiredValue(env, "STAGING_ADMIN_PASSWORD"),
  };
};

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

export const getStagingDatabaseConfig = (
  env: Record<string, string | undefined> = process.env,
): StagingDatabaseConfig => {
  if (env.NODE_ENV === "production") {
    throw new Error("The staging database check cannot run in production.");
  }

  if (env.STAGING_DB_CONFIRM !== "coello-staging-read-only") {
    throw new Error(
      "Set STAGING_DB_CONFIRM=coello-staging-read-only to explicitly enable this check.",
    );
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
    username: requiredValue(env, "STAGING_DB_USER"),
    password: requiredValue(env, "STAGING_DB_PASSWORD"),
    caCertificatePath: requiredValue(env, "STAGING_DB_CA_CERT"),
  };
};

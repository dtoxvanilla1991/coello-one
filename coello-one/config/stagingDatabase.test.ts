import { describe, expect, it } from "bun:test";
import { getStagingDatabaseConfig, getStagingMigrationDatabaseConfig } from "./stagingDatabase";

const validEnv = {
  STAGING_DB_CONFIRM: "coello-staging-read-only",
  STAGING_DB_HOST: "mysql-example.db.ondigitalocean.com",
  STAGING_DB_PORT: "25060",
  STAGING_DB_NAME: "coello_staging",
  STAGING_DB_USER: "staging_user",
  STAGING_DB_PASSWORD: "test-password",
  STAGING_DB_CA_CERT: "/private/ca.crt",
  STAGING_MIGRATION_CONFIRM: "apply-coello-staging-migrations",
  STAGING_ADMIN_USER: "doadmin",
  STAGING_ADMIN_PASSWORD: "admin-test-password",
};

describe("getStagingDatabaseConfig", () => {
  it("requires explicit confirmation before allowing a staging connection", () => {
    expect(() =>
      getStagingDatabaseConfig({
        ...validEnv,
        STAGING_DB_CONFIRM: undefined,
      }),
    ).toThrow("STAGING_DB_CONFIRM");
  });

  it("refuses production and non-DigitalOcean or non-staging targets", () => {
    expect(() => getStagingDatabaseConfig({ ...validEnv, NODE_ENV: "production" })).toThrow(
      "cannot run in production",
    );
    expect(() =>
      getStagingDatabaseConfig({
        ...validEnv,
        STAGING_DB_HOST: "database.example.com",
      }),
    ).toThrow("DigitalOcean managed database host");
    expect(() => getStagingDatabaseConfig({ ...validEnv, STAGING_DB_NAME: "defaultdb" })).toThrow(
      "must be coello_staging",
    );
  });

  it("rejects malformed ports and missing connection settings", () => {
    expect(() => getStagingDatabaseConfig({ ...validEnv, STAGING_DB_PORT: "3306.5" })).toThrow(
      "integer between 1 and 65535",
    );
    expect(() => getStagingDatabaseConfig({ ...validEnv, STAGING_DB_PASSWORD: undefined })).toThrow(
      "STAGING_DB_PASSWORD",
    );
  });

  it("returns the validated staging-only connection settings", () => {
    expect(getStagingDatabaseConfig(validEnv)).toEqual({
      hostname: validEnv.STAGING_DB_HOST,
      port: 25060,
      username: validEnv.STAGING_DB_USER,
      password: validEnv.STAGING_DB_PASSWORD,
      database: "coello_staging",
      caCertificatePath: validEnv.STAGING_DB_CA_CERT,
    });
  });
});

describe("getStagingMigrationDatabaseConfig", () => {
  it("requires migration-specific confirmation", () => {
    expect(() =>
      getStagingMigrationDatabaseConfig({
        ...validEnv,
        STAGING_MIGRATION_CONFIRM: undefined,
      }),
    ).toThrow("STAGING_MIGRATION_CONFIRM");
  });

  it("refuses production, non-admin users, and missing admin credentials", () => {
    expect(() =>
      getStagingMigrationDatabaseConfig({ ...validEnv, NODE_ENV: "production" }),
    ).toThrow("cannot run in production");
    expect(() =>
      getStagingMigrationDatabaseConfig({ ...validEnv, STAGING_ADMIN_USER: "main-staging" }),
    ).toThrow("must be doadmin");
    expect(() =>
      getStagingMigrationDatabaseConfig({ ...validEnv, STAGING_ADMIN_PASSWORD: undefined }),
    ).toThrow("STAGING_ADMIN_PASSWORD");
  });

  it("returns the validated staging target with separate migration credentials", () => {
    expect(getStagingMigrationDatabaseConfig(validEnv)).toEqual({
      hostname: validEnv.STAGING_DB_HOST,
      port: 25060,
      username: "doadmin",
      password: validEnv.STAGING_ADMIN_PASSWORD,
      database: "coello_staging",
      caCertificatePath: validEnv.STAGING_DB_CA_CERT,
    });
  });
});

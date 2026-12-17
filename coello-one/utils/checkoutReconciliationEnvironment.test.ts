import { describe, expect, it } from "bun:test";
import { getCheckoutReconciliationMode } from "./checkoutReconciliationEnvironment";

const localTestEnvironment: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  DB_NAME_DEV: "coello_test",
  DB_HOST_DEV: "localhost",
  STRIPE_SECRET_KEY: "sk_test_unit",
};

const stagingTestEnvironment: NodeJS.ProcessEnv = {
  NODE_ENV: "production",
  DB_URL_PROD: "mysql://main-staging:password@db.example:25060/coello_staging",
  DB_CA_CERT_PROD: "-----BEGIN CERTIFICATE-----\ntest\n-----END CERTIFICATE-----",
  STAGING_RECOVERY_CONFIRM: "run-coello-staging-checkouts",
  STRIPE_SECRET_KEY: "rk_test_unit",
};

describe("checkout reconciliation environment guard", () => {
  it("allows only the isolated local test database for local runs", () => {
    expect(getCheckoutReconciliationMode(localTestEnvironment)).toBe("local-test");
  });

  it("allows an explicitly confirmed staging database with TLS and a test key", () => {
    expect(getCheckoutReconciliationMode(stagingTestEnvironment)).toBe("staging-test");
  });

  it("rejects production databases, live Stripe keys and incomplete staging settings", () => {
    const unsafeEnvironments: NodeJS.ProcessEnv[] = [
      { ...stagingTestEnvironment, DB_URL_PROD: "mysql://user:pass@db.example:25060/production" },
      {
        ...stagingTestEnvironment,
        DB_URL_PROD: "mysql://doadmin:password@db.example:25060/coello_staging",
      },
      {
        ...stagingTestEnvironment,
        DB_URL_PROD: "mysql://main-staging:password@[::1]:25060/coello_staging",
      },
      { ...stagingTestEnvironment, STRIPE_SECRET_KEY: "sk_live_unit" },
      { ...stagingTestEnvironment, STAGING_RECOVERY_CONFIRM: undefined },
      { ...stagingTestEnvironment, DB_CA_CERT_PROD: undefined },
      { ...stagingTestEnvironment, NODE_ENV: "development" },
      { ...stagingTestEnvironment, DB_URL_PROD: "not-a-database-url" },
    ];

    for (const env of unsafeEnvironments) {
      expect(() => getCheckoutReconciliationMode(env)).toThrow();
    }
  });
});

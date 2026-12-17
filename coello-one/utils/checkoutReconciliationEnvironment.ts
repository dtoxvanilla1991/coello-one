import { isLocalHost } from "./env";

const STAGING_CONFIRMATION = "run-coello-staging-checkouts";

export type CheckoutReconciliationMode = "local-test" | "staging-test";

export function getCheckoutReconciliationMode(
  env: NodeJS.ProcessEnv = process.env,
): CheckoutReconciliationMode {
  const stripeKey = env.STRIPE_SECRET_KEY;
  const hasTestStripeKey = stripeKey?.startsWith("sk_test_") || stripeKey?.startsWith("rk_test_");
  if (!hasTestStripeKey) {
    throw new Error("Checkout reconciliation requires a Stripe test key.");
  }

  if (
    env.NODE_ENV !== "production" &&
    env.DB_NAME_DEV === "coello_test" &&
    ["127.0.0.1", "localhost"].includes(env.DB_HOST_DEV ?? "")
  ) {
    return "local-test";
  }

  let stagingDatabase = false;
  try {
    const url = new URL(env.DB_URL_PROD ?? "");
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    stagingDatabase =
      url.protocol === "mysql:" &&
      decodeURIComponent(url.username) === "main-staging" &&
      decodeURIComponent(url.pathname.slice(1)) === "coello_staging" &&
      !isLocalHost(hostname);
  } catch {
    stagingDatabase = false;
  }

  if (
    env.NODE_ENV === "production" &&
    env.STAGING_RECOVERY_CONFIRM === STAGING_CONFIRMATION &&
    stagingDatabase &&
    env.DB_CA_CERT_PROD?.includes("-----BEGIN CERTIFICATE-----")
  ) {
    return "staging-test";
  }

  throw new Error(
    "Checkout reconciliation requires the local coello_test database or explicitly confirmed coello_staging database, and a Stripe test key.",
  );
}

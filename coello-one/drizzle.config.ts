import { defineConfig } from "drizzle-kit";
import { isProd, isLocalHost } from "./utils/env";

// Logic: Use Aiven if we are deploying, otherwise use Local Docker.
const isProduction = isProd();
const localHost = process.env.DB_HOST_DEV ?? "127.0.0.1";
const normalizedLocalHost = isLocalHost(localHost) ? "127.0.0.1" : localHost;
const localUrl =
  process.env.DB_URL_DEV ??
  `mysql://${process.env.DB_USER_DEV ?? "root"}:${process.env.DB_PASS_DEV ?? "secret"}@${normalizedLocalHost}:3306/${process.env.DB_NAME_DEV ?? "coello"}`;
if (!isProduction && process.env.DB_CA_CERT_DEV && process.env.DB_URL_DEV) {
  throw new Error("Use individual DB_*_DEV settings, not DB_URL_DEV, with DB_CA_CERT_DEV.");
}
if (
  !isProduction &&
  process.env.DB_CA_CERT_DEV &&
  process.env.NODE_EXTRA_CA_CERTS !== process.env.DB_CA_CERT_DEV
) {
  throw new Error("Set NODE_EXTRA_CA_CERTS to DB_CA_CERT_DEV before starting Drizzle Kit.");
}

export default defineConfig({
  dialect: "mysql",
  schema: "./lib/drizzle/schema.ts",
  out: "./drizzle/migrations",
  dbCredentials:
    !isProduction && process.env.DB_CA_CERT_DEV
      ? {
          host: normalizedLocalHost,
          port: 3306,
          user: process.env.DB_USER_DEV ?? "root",
          password: process.env.DB_PASS_DEV ?? "secret",
          database: process.env.DB_NAME_DEV ?? "coello",
          ssl: { rejectUnauthorized: true },
        }
      : { url: isProduction ? process.env.DB_URL_PROD! : localUrl },
  // For now, adding verbose logging to see exactly what it's doing
  verbose: true,
  strict: true,
});

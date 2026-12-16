import { SQL } from "bun";
import { getStagingDatabaseConfig } from "../config/stagingDatabase";

const checkStagingDatabase = async () => {
  const config = getStagingDatabaseConfig();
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
    const result = await sql`SELECT DATABASE()`.values();
    if (result[0]?.[0] !== "coello_staging") {
      throw new Error("Connected database did not match coello_staging.");
    }

    console.log("Staging database connection and CA verification succeeded. No data was changed.");
  } finally {
    await sql.close({ timeout: 5 });
  }
};

if (import.meta.main) {
  checkStagingDatabase().catch((error: unknown) => {
    console.error(
      "Staging database check failed:",
      error instanceof Error ? error.message : "Unknown error",
    );
    process.exitCode = 1;
  });
}

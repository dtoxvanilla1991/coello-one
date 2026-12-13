import { describe, expect, it } from "bun:test";

async function loadConfig(overrides: Record<string, string | undefined>, assertion = "") {
  const child = Bun.spawn(
    [
      process.execPath,
      "-e",
      `const config = (await import("./drizzle.config.ts")).default; ${assertion}`,
    ],
    {
      env: {
        ...process.env,
        NODE_ENV: "test",
        DB_URL_DEV: undefined,
        DB_CA_CERT_DEV: undefined,
        NODE_EXTRA_CA_CERTS: undefined,
        ...overrides,
      },
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const [code, error] = await Promise.all([child.exited, new Response(child.stderr).text()]);
  return { code, error };
}

describe("Drizzle database configuration", () => {
  it("requires verified TLS for a development database with a configured CA", async () => {
    const result = await loadConfig(
      { DB_CA_CERT_DEV: "/test/ca.pem", NODE_EXTRA_CA_CERTS: "/test/ca.pem" },
      `if (config.dbCredentials.ssl?.rejectUnauthorized !== true) throw new Error("TLS required");`,
    );
    expect(result.code).toBe(0);
  });

  it("rejects a missing CA setup or a URL that would bypass it", async () => {
    const missingTrust = await loadConfig({ DB_CA_CERT_DEV: "/test/ca.pem" });
    expect(missingTrust.code).toBe(1);
    expect(missingTrust.error).toContain("Set NODE_EXTRA_CA_CERTS");

    const urlOverride = await loadConfig({
      DB_CA_CERT_DEV: "/test/ca.pem",
      NODE_EXTRA_CA_CERTS: "/test/ca.pem",
      DB_URL_DEV: "mysql://localhost/coello_test",
    });
    expect(urlOverride.code).toBe(1);
    expect(urlOverride.error).toContain("not DB_URL_DEV");
  });
});

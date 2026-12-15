import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import pg from "pg";
import { requireLocalDatabase } from "./migrate.js";
if (existsSync(".env.local")) loadEnvFile(".env.local");
try {
  const url = process.env.DATABASE_MIGRATION_URL;
  const authSetup = process.argv.includes("--identity");
  const paymentSetup=process.argv.includes('--payments');
  if(authSetup&&paymentSetup)throw new Error();
  const roleName = paymentSetup ? 'faip_payments_app' : authSetup ? "faip_auth_app" : "faip_app";
  const password = paymentSetup ? process.env.LOCAL_PAYMENTS_PASSWORD : authSetup ? process.env.LOCAL_AUTH_PASSWORD : process.env.LOCAL_RUNTIME_PASSWORD;
  if (
    !url ||
    !password ||
    password.length < 24 ||
    process.env.ALLOW_LOCAL_MIGRATIONS !== "true" ||
    !["development", "test"].includes(process.env.NODE_ENV ?? "development")
  )
    throw new Error();
  requireLocalDatabase(url);
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 3000 });
  try {
    await client.connect();
    const existing = await client.query("SELECT 1 FROM pg_roles WHERE rolname=$1", [roleName]);
    if (existing.rowCount) throw new Error("Refuse to change an existing role");
    const command = await client.query<{ statement: string }>(
      "SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', $1::text, $2::text) AS statement",
      [roleName, password],
    );
    await client.query(command.rows[0]!.statement);
    await client.query(
      paymentSetup ? 'GRANT faip_payments TO faip_payments_app' : authSetup ? "GRANT faip_auth TO faip_auth_app" : "GRANT faip_runtime TO faip_app",
    );
    console.info(`Local ${roleName} login created; existing roles were not modified`);
  } finally {
    await client.end();
  }
} catch {
  console.error(
    "Local runtime user setup failed. Check local opt-in, credentials and migrations; existing roles are never overwritten.",
  );
  process.exitCode = 1;
}

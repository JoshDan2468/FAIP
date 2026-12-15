import { resolve } from "node:path";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { databaseUrlSchema } from "../config/env.js";

export function requireLocalDatabase(value: string, testOnly = false) {
  const parsed = new URL(databaseUrlSchema.parse(value));
  if (
    parsed.search ||
    parsed.hash ||
    !["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname) ||
    !(testOnly ? /^\/faip_test_[a-f0-9]+$/ : /^\/faip_(dev|test_[a-f0-9]+)$/).test(parsed.pathname)
  ) {
    throw new Error(
      "Database operation restricted to a local faip_dev or disposable faip_test database",
    );
  }
}

/** Guardrail for the explicit Neon beta initializer; migrations require a direct TLS endpoint. */
export function requireNeonDatabase(value: string, confirmation: string) {
  const parsed = new URL(databaseUrlSchema.parse(value));
  if (
    confirmation !== "faip-neon-beta" ||
    parsed.searchParams.get("sslmode") !== "require" ||
    parsed.hash ||
    parsed.pathname === "/postgres" ||
    parsed.hostname === "localhost" ||
    parsed.hostname === "127.0.0.1" ||
    parsed.hostname === "::1" ||
    !/\.neon\.tech$/i.test(parsed.hostname) ||
    /-pooler\./i.test(parsed.hostname)
  ) {
    throw new Error(
      "Cloud migration is restricted to the confirmed Neon beta database direct endpoint over TLS",
    );
  }
  return parsed;
}

/** Convert Neon's direct endpoint to its transaction-pool endpoint for app runtime URLs. */
export function neonPooledUrl(value: URL) {
  const out = new URL(value);
  const [endpoint, ...region] = out.hostname.split(".");
  if (!/\.neon\.tech$/i.test(out.hostname) || /-pooler\./i.test(out.hostname) || !region.length)
    throw new Error("Expected a Neon direct endpoint before selecting the runtime pooler");
  out.hostname = `${endpoint}-pooler.${region.join(".")}`;
  return out;
}
export async function migrateLocalDatabase(connectionString: string) {
  requireLocalDatabase(connectionString);
  const pool = new pg.Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 3000,
    statement_timeout: 30000,
  });
  try {
    await pool.query("SELECT pg_advisory_lock(782314129)");
    await migrate(drizzle(pool), {
      migrationsFolder: resolve(import.meta.dirname, "../../migrations"),
    });
  } finally {
    await pool.query("SELECT pg_advisory_unlock(782314129)").catch(() => undefined);
    await pool.end();
  }
}

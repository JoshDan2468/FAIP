import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import pg from "pg";
import { z } from "zod";
import { requireLocalDatabase } from "../../database/migrate.js";
if (existsSync(".env.local")) loadEnvFile(".env.local");
// Privileged local operator tool, never callable through the application API.
try {
  const url = process.env.DATABASE_MIGRATION_URL;
  if (
    !url ||
    process.env.ALLOW_LOCAL_MIGRATIONS !== "true" ||
    !["development", "test"].includes(process.env.NODE_ENV ?? "development")
  )
    throw new Error();
  requireLocalDatabase(url);
  const userId = z.string().uuid().parse(process.argv[2]);
  const reason = z
    .string()
    .regex(/^[A-Z][A-Z0-9_]{0,63}$/)
    .parse(process.argv[3]);
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 3000 });
  try {
    await client.connect();
    await client.query("BEGIN");
    const user = await client.query(
      "SELECT id FROM users WHERE id=$1 AND status='active' AND email_verified_at IS NOT NULL FOR UPDATE",
      [userId],
    );
    if (!user.rowCount) throw new Error();
    await client.query("INSERT INTO platform_administrators(user_id,reason_code) VALUES($1,$2)", [
      userId,
      reason,
    ]);
    await client.query(
      "INSERT INTO audit_events(scope,action,target_type,target_id,metadata) VALUES('platform','platform.admin_provisioned','user',$1,$2)",
      [userId, JSON.stringify({ outcome: "success", reasonCode: reason })],
    );
    await client.query("COMMIT");
    console.info(
      "Explicit local administrator grant recorded. No operational capabilities are enabled.",
    );
  } catch {
    await client.query("ROLLBACK").catch(() => undefined);
    throw new Error();
  } finally {
    await client.end();
  }
} catch {
  console.error(
    "Provisioning failed. Explicit verified user UUID, reason code, local operator credentials and opt-in are required; existing grants are never overwritten.",
  );
  process.exitCode = 1;
}

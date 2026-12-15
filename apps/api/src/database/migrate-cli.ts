import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { migrateLocalDatabase } from "./migrate.js";
if (existsSync(".env.local")) loadEnvFile(".env.local");
try {
  if (
    process.env.ALLOW_LOCAL_MIGRATIONS !== "true" ||
    !process.env.DATABASE_MIGRATION_URL ||
    !["development", "test"].includes(process.env.NODE_ENV ?? "development")
  )
    throw new Error();
  await migrateLocalDatabase(process.env.DATABASE_MIGRATION_URL);
  console.info("Local database migrations completed");
} catch {
  console.error(
    "Local migration failed. Check opt-in, local database name, migration credentials and SQL. No production migrations are supported.",
  );
  process.exitCode = 1;
}

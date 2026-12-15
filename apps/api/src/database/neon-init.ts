import { randomBytes } from "node:crypto";
import { chmod, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import pg from "pg";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { neonPooledUrl, requireNeonDatabase } from "./migrate.js";

const target = process.env.FAIP_CLOUD_DATABASE_CONFIRM;
const source = process.env.DATABASE_MIGRATION_URL;
if (!source || !target) {
  console.error(
    "Set DATABASE_MIGRATION_URL and FAIP_CLOUD_DATABASE_CONFIRM=faip-neon-beta in the current shell.",
  );
  process.exit(1);
}
let url: URL;
try {
  url = requireNeonDatabase(source, target);
} catch {
  console.error(
    "Refusing cloud initialization: target confirmation or TLS Neon direct database URL is invalid.",
  );
  process.exit(1);
}

const pool = new pg.Pool({
  connectionString: url.toString(),
  max: 1,
  connectionTimeoutMillis: 8000,
  statement_timeout: 30000,
  ssl: { rejectUnauthorized: true },
});
const quoteLiteral = (value: string) => `'${value.replaceAll("'", "''")}'`;
const runtimePassword = randomBytes(36).toString("base64url");
const authPassword = randomBytes(36).toString("base64url");
const logins = [
  { name: "faip_beta_runtime", role: "faip_runtime", password: runtimePassword },
  { name: "faip_beta_auth", role: "faip_auth", password: authPassword },
] as const;
let locked = false;
let phase = "checking the Neon operator connection";
try {
  const identity = await pool.query(
    `select current_database() as db, current_user as actor, rolcreaterole, rolsuper, pg_has_role(current_user,'neon_superuser','MEMBER') as neon_admin from pg_roles where rolname=current_user`,
  );
  if (
    !identity.rowCount ||
    identity.rows[0].db === "postgres" ||
    (!identity.rows[0].rolcreaterole &&
      !identity.rows[0].rolsuper &&
      !identity.rows[0].neon_admin)
  ) {
    throw new Error(
      "Migration principal must be an explicit database owner/admin on the intended database",
    );
  }
  const existing = await pool.query("select rolname from pg_roles where rolname=any($1::text[])", [
    logins.map((login) => login.name),
  ]);
  if (existing.rowCount)
    throw new Error("A beta login already exists; refusing to replace or adopt it");
  await pool.query("select pg_advisory_lock(782314129)");
  locked = true;
  const migrationConfig = { migrationsFolder: resolve(import.meta.dirname, "../../migrations") };
  const migrations = readMigrationFiles(migrationConfig);
  await pool.query("CREATE SCHEMA IF NOT EXISTS drizzle");
  await pool.query(`CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
    id serial PRIMARY KEY, hash text NOT NULL, created_at bigint
  )`);
  const latest = await pool.query(
    "SELECT created_at FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1",
  );
  let lastCreatedAt = latest.rows[0] ? Number(latest.rows[0].created_at) : undefined;
  // Apply each Drizzle journal item transactionally. This preserves successful
  // migrations if a later item fails and lets retries safely resume at the
  // first unapplied item, without weakening the database advisory lock.
  for (const [index, migration] of migrations.entries()) {
    if (lastCreatedAt !== undefined && lastCreatedAt >= migration.folderMillis) continue;
    phase = `applying migration ${index + 1} of ${migrations.length}`;
    await pool.query("BEGIN");
    try {
      for (const [statementIndex, statement] of migration.sql.entries()) {
        phase = `applying migration ${index + 1} of ${migrations.length}, statement ${statementIndex + 1} of ${migration.sql.length}`;
        await pool.query(statement);
      }
      await pool.query(
        'INSERT INTO drizzle.__drizzle_migrations("hash", "created_at") VALUES($1, $2)',
        [migration.hash, migration.folderMillis],
      );
      await pool.query("COMMIT");
      lastCreatedAt = migration.folderMillis;
    } catch (error) {
      await pool.query("ROLLBACK").catch(() => undefined);
      throw error;
    }
  }
  phase = "provisioning restricted runtime logins";
  for (const login of logins) {
    const found = await pool.query(
      "select rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls from pg_roles where rolname=$1",
      [login.name],
    );
    if (found.rowCount)
      throw new Error("A beta login already exists; refusing to replace or adopt it");
    await pool.query(
      `create role ${login.name} login nosuperuser nocreatedb nocreaterole noreplication nobypassrls inherit password ${quoteLiteral(login.password)}`,
    );
    await pool.query(`grant ${login.role} to ${login.name}`);
    const check = await pool.query(
      "select r.rolcanlogin and not r.rolsuper and not r.rolcreatedb and not r.rolcreaterole and not r.rolreplication and not r.rolbypassrls and r.rolinherit and pg_has_role(r.oid,$2,'MEMBER') as safe from pg_roles r where r.rolname=$1",
      [login.name, login.role],
    );
    if (check.rows[0]?.safe !== true) throw new Error("Restricted beta role verification failed");
  }
  const connection = (login: (typeof logins)[number]) => {
    // Neon migrations need a direct session; runtime API traffic uses Neon's
    // transaction pooler so the service's node-postgres pool stays within
    // the database's connection limits.
    const out = neonPooledUrl(url);
    out.username = login.name;
    out.password = login.password;
    out.searchParams.set("sslmode", "require");
    return out.toString();
  };
  const contents =
    [
      `DATABASE_URL=${JSON.stringify(connection(logins[0]))}`,
      `AUTH_DATABASE_URL=${JSON.stringify(connection(logins[1]))}`,
    ].join("\n") + "\n";
  const secretsPath = resolve(import.meta.dirname, "../../.env.neon-secrets.local");
  await writeFile(secretsPath, contents, { flag: "wx", mode: 0o600 });
  await chmod(secretsPath, 0o600).catch(() => undefined);
  console.info(
    "Neon beta database initialized. Migrations applied; distinct restricted logins verified.",
  );
  console.info(
    "Connection secrets were written to apps/api/.env.neon-secrets.local; this file is ignored by Git. Do not paste it into chat.",
  );
} catch (error) {
  const failure = [] as string[];
  let cause: unknown = error;
  for (let depth = 0; depth < 6 && cause && typeof cause === "object"; depth += 1) {
    const name = "name" in cause && typeof cause.name === "string" ? cause.name : "Error";
    const code = "code" in cause && typeof cause.code === "string" ? cause.code : "unknown";
    const message =
      "message" in cause &&
      typeof cause.message === "string" &&
      (code === "42501" || /^Unsafe [a-z ]+$/i.test(cause.message))
        ? cause.message.slice(0, 120).replace(/[\r\n]/g, " ")
        : undefined;
    const routine = "routine" in cause && typeof cause.routine === "string" ? cause.routine : undefined;
    const position = "position" in cause && typeof cause.position === "string" ? cause.position : undefined;
    failure.push(
      `${name}:${code}${message ? `:${message}` : ""}${routine ? `:${routine}` : ""}${position ? `:position-${position}` : ""}`,
    );
    cause = "cause" in cause ? cause.cause : undefined;
  }
  console.error(
    `Cloud database initialization failed while ${phase} (${failure.join(" caused by ") || "unknown failure"}). No credentials or SQL text were printed.`,
  );
  process.exitCode = 1;
} finally {
  if (locked) await pool.query("select pg_advisory_unlock(782314129)").catch(() => undefined);
  await pool.end();
}

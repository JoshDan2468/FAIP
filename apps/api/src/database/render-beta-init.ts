import { randomBytes } from "node:crypto";
import { chmod, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { requireRenderBetaDatabase } from "./migrate.js";

const target = process.env.FAIP_CLOUD_DATABASE_CONFIRM;
const source = process.env.DATABASE_MIGRATION_URL;
if (!source || !target) {
  console.error(
    "Set DATABASE_MIGRATION_URL and FAIP_CLOUD_DATABASE_CONFIRM=faip-beta-db in the current shell.",
  );
  process.exit(1);
}
let url: URL;
try {
  url = requireRenderBetaDatabase(source, target);
} catch {
  console.error(
    "Refusing cloud initialization: target confirmation or TLS Render database URL is invalid.",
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
try {
  const identity = await pool.query(
    `select current_database() as db, current_user as actor, rolcreaterole, rolsuper from pg_roles where rolname=current_user`,
  );
  if (
    !identity.rowCount ||
    identity.rows[0].db === "postgres" ||
    (!identity.rows[0].rolcreaterole && !identity.rows[0].rolsuper)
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
  await migrate(drizzle(pool), {
    migrationsFolder: resolve(import.meta.dirname, "../../migrations"),
  });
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
    const out = new URL(url);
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
  const secretsPath = resolve(import.meta.dirname, "../../.env.render-secrets.local");
  await writeFile(secretsPath, contents, { flag: "wx", mode: 0o600 });
  await chmod(secretsPath, 0o600).catch(() => undefined);
  console.info(
    "Render beta database initialized. Migrations applied; distinct restricted logins verified.",
  );
  console.info(
    "Connection secrets were written to apps/api/.env.render-secrets.local; this file is ignored by Git. Do not paste it into chat.",
  );
} catch {
  console.error(
    "Cloud database initialization failed. Review migration state and permissions using the operator connection; no credentials or SQL errors were printed.",
  );
  process.exitCode = 1;
} finally {
  if (locked) await pool.query("select pg_advisory_unlock(782314129)").catch(() => undefined);
  await pool.end();
}

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { eq, and, sql } from "drizzle-orm";
import type { Database } from "./client.js";
import * as schema from "./schema.js";
import type { AuthenticatedIdentity } from "@faip/contracts";
import { ApiError } from "../shared/errors.js";

export type ScopedDatabase = NodePgDatabase<typeof schema>;
// Every query runs on this connection; SET LOCAL never escapes into the pool.
export async function withIdentity<T>(
  database: Database,
  identity: AuthenticatedIdentity,
  work: (db: ScopedDatabase) => Promise<T>,
  write = false,
): Promise<T> {
  const client = await database.pool.connect();
  let broken = false;
  try {
    await client.query(write ? "BEGIN" : "BEGIN READ ONLY");
    await client.query(
      "SELECT set_config('app.user_id', $1, true), set_config('app.organisation_id', '', true), set_config('app.session_id',$2,true)",
      [identity.userId, identity.sessionId],
    );
    const db = drizzle(client, { schema });
    const [user] = await db.select().from(schema.users).where(eq(schema.users.id, identity.userId));
    if (!user || user.status !== "active" || !user.emailVerifiedAt)
      throw new ApiError(403, "ACCOUNT_UNAVAILABLE", "An active verified account is required");
    const value = await work(db);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      broken = true;
    }
    throw error;
  } finally {
    client.release(broken);
  }
}

export async function withOrganisation<T>(
  database: Database,
  identity: AuthenticatedIdentity,
  organisationId: string,
  work: (db: ScopedDatabase) => Promise<T>,
  write = false,
): Promise<T> {
  return withIdentity(
    database,
    identity,
    async (db) => {
      const [member] = await db
        .select()
        .from(schema.memberships)
        .where(
          and(
            eq(schema.memberships.userId, identity.userId),
            eq(schema.memberships.organisationId, organisationId),
            eq(schema.memberships.status, "active"),
          ),
        );
      if (!member) throw new ApiError(404, "ORGANISATION_NOT_FOUND", "Organisation not found");
      const [user] = await db
        .select({ onboardingRequired: schema.users.onboardingRequired })
        .from(schema.users)
        .where(eq(schema.users.id, identity.userId));
      if (user?.onboardingRequired)
        throw new ApiError(403, "PROFILE_REQUIRED", "Complete your account setup first");
      // Drizzle executes on the same checked-out connection as membership lookup.
      await db.execute(sql`select set_config('app.organisation_id', ${organisationId}, true)`);
      return work(db);
    },
    write,
  );
}

import type { Database } from "../../database/client.js";

export const SESSION_IDLE_SECONDS = 30 * 60;
export const SESSION_ABSOLUTE_SECONDS = 12 * 60 * 60;
export const SESSION_WARNING_SECONDS = 2 * 60;

export function createSessionPolicy(database: Database) {
  async function status(sessionId: string, activity = false) {
    const valid = "expires_at>clock_timestamp() AND created_at>clock_timestamp()-interval '12 hours' AND updated_at>clock_timestamp()-interval '30 minutes'";
    if (activity) {
      // The row predicate serializes concurrent touches and prevents resurrection.
      await database.pool.query(
        `UPDATE auth_sessions SET updated_at=clock_timestamp()
         WHERE id=$1 AND ${valid} AND updated_at<=clock_timestamp()-interval '30 seconds'`,
        [sessionId],
      );
    }
    const result = await database.pool.query(
      `SELECT least(expires_at,created_at+interval '12 hours') AS absolute_expires_at,
         least(expires_at,created_at+interval '12 hours',updated_at+interval '30 minutes') AS expires_at,
         clock_timestamp() AS server_time FROM auth_sessions WHERE id=$1 AND ${valid}`,
      [sessionId],
    );
    if (!result.rows[0]) {
      await database.pool.query(
        `DELETE FROM auth_sessions WHERE id=$1 AND NOT (${valid})`, [sessionId],
      );
      return null;
    }
    const row = result.rows[0];
    return {
      expiresAt: new Date(row.expires_at).toISOString(),
      absoluteExpiresAt: new Date(row.absolute_expires_at).toISOString(),
      serverTime: new Date(row.server_time).toISOString(),
      warningSeconds: SESSION_WARNING_SECONDS,
    };
  }
  return { status };
}

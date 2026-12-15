import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { Logger } from "pino";
import type { Database } from "../../database/client.js";
import type { Mailer } from "../../integrations/mail.js";

export function generateEmailCode() {
  return String(randomInt(1_000_000)).padStart(6, "0");
}

export function createEmailVerification(
  database: Database,
  mailer: Mailer,
  logger: Logger,
  secret: string,
) {
  const digest = (value: string) => createHmac("sha256", secret).update(value).digest("hex");

  async function process(email: string, submitted?: string) {
    const identifier = "faip-email-code:" + digest(email);
    const client = await database.pool.connect();
    let outgoing: string | undefined;
    let outcome: "verified" | "invalid" | "expired" | "attempts" = "invalid";
    let broken = false;
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [identifier]);
      const {
        rows: [user],
      } = await client.query("SELECT id, status, email_verified FROM users WHERE email=$1", [
        email,
      ]);
      const {
        rows: [record],
      } = await client.query(
        "SELECT value, updated_at > clock_timestamp()-interval '10 minutes' AS valid, updated_at > now()-interval '60 seconds' AS cooling, created_at > now()-interval '1 hour' AS current_window FROM auth_verifications WHERE identifier=$1",
        [identifier],
      );
      const state = record
        ? (JSON.parse(record.value) as {
            verifier: string;
            attempts: number;
            sends: number;
          })
        : undefined;
      if (user?.status === "active" && !user.email_verified) {
        if (submitted !== undefined && record && state) {
          const candidate = digest(JSON.stringify([identifier, user.id, submitted]));
          const validCode = timingSafeEqual(Buffer.from(candidate), Buffer.from(state.verifier));
          if (!record.valid) {
            if (validCode) outcome = "expired";
          } else if (state.attempts >= 5) {
            if (validCode) outcome = "attempts";
          } else if (validCode) {
            const updated = await client.query(
              "UPDATE users SET email_verified=true,updated_at=now() WHERE id=$1 AND status='active' AND NOT email_verified",
              [user.id],
            );
            if (updated.rowCount === 1) outcome = "verified";
            await client.query("DELETE FROM auth_verifications WHERE identifier=$1", [identifier]);
          } else {
            await client.query("UPDATE auth_verifications SET value=$2 WHERE identifier=$1", [
              identifier,
              JSON.stringify({ ...state, attempts: state.attempts + 1 }),
            ]);
          }
        }
        if (
          submitted === undefined &&
          !record?.cooling &&
          !(record?.current_window && state && state.sends >= 5)
        ) {
          let verifier: string;
          do {
            outgoing = generateEmailCode();
            verifier = digest(JSON.stringify([identifier, user.id, outgoing]));
          } while (verifier === state?.verifier);
          const value = JSON.stringify({
            verifier,
            attempts: 0,
            sends: record?.current_window && state ? state.sends + 1 : 1,
          });
          if (record) {
            await client.query(
              "UPDATE auth_verifications SET value=$2,expires_at=now()+interval '1 hour',updated_at=now(),created_at=CASE WHEN $3 THEN created_at ELSE now() END WHERE identifier=$1",
              [identifier, value, record.current_window],
            );
          } else {
            await client.query(
              "INSERT INTO auth_verifications(identifier,value,expires_at) VALUES($1,$2,now()+interval '1 hour')",
              [identifier, value],
            );
          }
        }
      }
      await client.query("COMMIT");
    } catch {
      try {
        await client.query("ROLLBACK");
      } catch {
        broken = true;
      }
      throw new Error("Email verification unavailable");
    } finally {
      client.release(broken);
    }
    // Sending after commit keeps SMTP latency out of public account responses.
    if (outgoing) {
      void mailer.send({ to: email, kind: "verification", url: "", code: outgoing }).catch(() => {
        logger.warn({ code: "EMAIL_CODE_SEND_FAILED" }, "Verification email could not be sent");
      });
    }
    return outcome;
  }

  async function allowRequest(ip: string, operation: string) {
    const key = "faip-email-code:" + digest(JSON.stringify([ip, operation]));
    const limit = operation === "resend" ? 10 : 30;
    const result = await database.pool.query(
      `INSERT INTO auth_rate_limits(key,count,last_request) VALUES($1,1,floor(extract(epoch from now())*1000))
       ON CONFLICT(key) DO UPDATE SET
         count=CASE WHEN excluded.last_request-auth_rate_limits.last_request>=60000 THEN 1 ELSE auth_rate_limits.count+1 END,
         last_request=CASE WHEN excluded.last_request-auth_rate_limits.last_request>=60000 THEN excluded.last_request ELSE auth_rate_limits.last_request END
       WHERE excluded.last_request-auth_rate_limits.last_request>=60000 OR auth_rate_limits.count<$2
       RETURNING count`,
      [key, limit],
    );
    return result.rowCount === 1;
  }

  return { process, allowRequest };
}

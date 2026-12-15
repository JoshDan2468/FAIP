// Read-only aggregate inspection: never returns identifiers, email addresses,
// verification codes, tokens, message bodies, or credentials.
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import pg from 'pg';

const env = parseEnv(await readFile('apps/api/.env.local', 'utf8'));
const client = new pg.Client({ connectionString: env.AUTH_DATABASE_URL, connectionTimeoutMillis: 3000 });
const result = {};
try {
  await client.connect();
  await client.query('BEGIN READ ONLY');
  result.users = (await client.query(`SELECT status,email_verified,onboarding_required,count(*)::int AS count FROM public.users GROUP BY status,email_verified,onboarding_required ORDER BY status,email_verified,onboarding_required`)).rows;
  result.codeRecords = (await client.query(`SELECT count(*) FILTER (WHERE identifier LIKE 'faip-email-code:%')::int AS active_or_expired_code_records, count(*) FILTER (WHERE identifier LIKE 'faip-email-code:%' AND updated_at>clock_timestamp()-interval '15 minutes')::int AS codes_issued_or_refreshed_last_15_minutes, count(*) FILTER (WHERE identifier LIKE 'faip-email-code:%' AND updated_at>clock_timestamp()-interval '60 seconds')::int AS codes_issued_or_refreshed_last_minute FROM public.auth_verifications`)).rows[0];
  result.resetRecords = (await client.query(`SELECT count(*) FILTER (WHERE identifier NOT LIKE 'faip-email-code:%')::int AS non_code_verification_records, count(*) FILTER (WHERE identifier NOT LIKE 'faip-email-code:%' AND created_at>clock_timestamp()-interval '15 minutes')::int AS non_code_records_created_last_15_minutes FROM public.auth_verifications`)).rows[0];
  await client.query('ROLLBACK');
} catch (error) {
  result.failureCode = typeof error?.code === 'string' ? error.code : 'READ_ONLY_INSPECTION_FAILED';
} finally { await client.end().catch(() => {}); }
await writeFile('evidence/faip-live-deployment-phase01/auth-email-state.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));

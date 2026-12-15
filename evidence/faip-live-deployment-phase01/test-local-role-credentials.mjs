// Tests whether the password accidentally placed in the migration URL authority
// matches the documented local runtime/migration roles. It performs only a
// read-only SELECT and prints no credential material or raw database error.
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import pg from 'pg';

const env = parseEnv(await readFile('../../apps/api/.env.local', 'utf8'));
const migration = new URL(env.DATABASE_MIGRATION_URL);
const candidatePassword = decodeURIComponent(migration.username);
const attempt = async (role, password) => {
  const client = new pg.Client({ host: migration.hostname, port: Number(migration.port || '5432'), database: migration.pathname.slice(1), user: role, password: candidatePassword, connectionTimeoutMillis: 3000 });
  try { await client.connect(); await client.query('BEGIN READ ONLY'); await client.query('SELECT 1'); await client.query('ROLLBACK'); return { role, authenticated: true }; }
  catch (error) { return { role, authenticated: false, errorCode: typeof error?.code === 'string' ? error.code : 'CONNECTION_FAILED' }; }
  finally { await client.end().catch(() => {}); }
};
const runtimeAttempt = async () => {
  const client = new pg.Client({ host: migration.hostname, port: Number(migration.port || '5432'), database: migration.pathname.slice(1), user: 'faip_app', password: env.LOCAL_RUNTIME_PASSWORD, connectionTimeoutMillis: 3000 });
  try { await client.connect(); await client.query('BEGIN READ ONLY'); await client.query('SELECT 1'); await client.query('ROLLBACK'); return { role: 'faip_app', candidateSource: 'LOCAL_RUNTIME_PASSWORD', configured: Boolean(env.LOCAL_RUNTIME_PASSWORD), authenticated: true }; }
  catch (error) { return { role: 'faip_app', candidateSource: 'LOCAL_RUNTIME_PASSWORD', configured: Boolean(env.LOCAL_RUNTIME_PASSWORD), authenticated: false, errorCode: typeof error?.code === 'string' ? error.code : 'CONNECTION_FAILED' }; }
  finally { await client.end().catch(() => {}); }
};
console.log(JSON.stringify({ candidateSource: 'malformed migration URL authority', attempts: await Promise.all(['faip_owner', 'faip_app'].map(role => attempt(role))), runtimePasswordAttempt: await runtimeAttempt() }));

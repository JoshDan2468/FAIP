// Reports only source selection, safe URL identity and connection outcomes.
// It never writes a URL, password, token, recipient, or a fingerprint of a secret.
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import pg from 'pg';

const file = parseEnv(await readFile('../../apps/api/.env.local', 'utf8'));
const keys = ['DATABASE_URL', 'AUTH_DATABASE_URL', 'DATABASE_MIGRATION_URL'];
const safeTarget = (value) => {
  try {
    const url = new URL(value);
    return { configured: true, protocol: url.protocol.replace(':', ''), host: url.hostname, port: url.port || '5432', database: url.pathname.replace(/^\//, ''), databaseRole: url.username || 'absent' };
  } catch { return { configured: Boolean(value), parseable: false }; }
};
const check = async (value) => {
  if (!value) return { configured: false };
  const client = new pg.Client({ connectionString: value, connectionTimeoutMillis: 3000 });
  try { await client.connect(); await client.query('BEGIN READ ONLY'); await client.query('ROLLBACK'); return { ...safeTarget(value), authenticated: true }; }
  catch (error) { return { ...safeTarget(value), authenticated: false, errorCode: typeof error?.code === 'string' ? error.code : 'CONNECTION_FAILED' }; }
  finally { await client.end().catch(() => {}); }
};
const before = Object.fromEntries(keys.map(key => [key, process.env[key] ?? null]));
const effective = {};
for (const key of keys) effective[key] = { file: await check(file[key]), inherited: await check(before[key]), selection: before[key] ? 'inherited process environment' : file[key] ? '.env.local' : 'absent' };
console.log(JSON.stringify(effective, null, 2));

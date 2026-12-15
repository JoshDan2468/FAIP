// Read-only connectivity/schema probe. Never print DSNs, passwords, rows or raw errors.
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import pg from 'pg';
const env={...parseEnv(await readFile('apps/api/.env.local','utf8')),...process.env};
const report={connections:[]};
for(const key of ['DATABASE_URL','AUTH_DATABASE_URL','DATABASE_MIGRATION_URL','BILLING_DATABASE_URL']){
 if(!env[key]){report.connections.push({configuration:key,configured:false});continue;}
 const client=new pg.Client({connectionString:env[key],connectionTimeoutMillis:3000,statement_timeout:4000,application_name:'faip-readonly-deployment-review'});
 const item={configuration:key,configured:true};report.connections.push(item);
 try{
  await client.connect();await client.query('BEGIN READ ONLY');
  item.connected=true;
  item.identity=(await client.query("SELECT current_database() AS database,current_user AS role,current_setting('server_version') AS version")).rows[0];
  item.role=(await client.query('SELECT rolsuper,rolbypassrls,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user')).rows[0];
  item.tables=(await client.query("SELECT c.relname AS name,pg_get_userbyid(c.relowner) AS owner,c.relrowsecurity AS rls,c.relforcerowsecurity AS force_rls FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname")).rows;
  item.ledgerVisible=(await client.query("SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL AS present")).rows[0].present;
  if(item.ledgerVisible)item.ledger=(await client.query('SELECT id,hash,created_at FROM drizzle.__drizzle_migrations ORDER BY created_at')).rows;
 }catch(e){item.connected??=false;item.failureCode=typeof e.code==='string'?e.code:'PROBE_FAILED';}
 finally{await client.query('ROLLBACK').catch(()=>{});await client.end().catch(()=>{});}
}
await writeFile('evidence/faip-live-deployment-phase01/database-inspection.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report.connections.map(({configuration,configured,connected,identity,failureCode,tables,ledger})=>({configuration,configured,connected,identity,failureCode,tableCount:tables?.length,migrationEntries:ledger?.length})),null,2));

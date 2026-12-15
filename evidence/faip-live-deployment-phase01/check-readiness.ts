// Existing readiness checks only; no startup, writes, migrations or email sends.
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { validateServerEnv } from '../../apps/api/src/config/env.js';
import { createDatabase, checkDatabase } from '../../apps/api/src/database/client.js';
import { checkIdentityDatabase } from '../../apps/api/src/database/identity-health.js';
const source={...parseEnv(await readFile('apps/api/.env.local','utf8')),...process.env};
const result: Record<string,unknown>={};
try{
 const env=validateServerEnv(source);
 result.configurationValid=true;
 result.configuration={authentication:env.AUTH_PROVIDER,environment:env.NODE_ENV,host:env.HOST,port:env.PORT,frontendOrigin:env.FRONTEND_ORIGIN,authBase:env.AUTH_BASE_URL,smtp:{host:env.SMTP_HOST,port:env.SMTP_PORT,secure:env.SMTP_SECURE,credentialsConfigured:!!env.SMTP_USER&&!!env.SMTP_PASSWORD,senderConfigured:!env.MAIL_FROM.endsWith('.example')},billingEnabled:env.BILLING_ENABLED,inferenceConfigured:!!env.INFERENCE_INTERNAL_URL};
 for(const [name,url,check] of [['runtime',env.DATABASE_URL,checkDatabase],['identity',env.AUTH_DATABASE_URL,checkIdentityDatabase]] as const){
  if(!url)continue;const db=createDatabase(url,1);
  try{await check(db);result[name+'Ready']=true;
   if(name==='identity')result.accountStates=(await db.pool.query('SELECT persona,onboarding_kind,onboarding_required,email_verified,count(*)::int AS count FROM public.users GROUP BY persona,onboarding_kind,onboarding_required,email_verified')).rows;
  }catch(e){result[name+'Ready']=false;result[name+'FailureCode']=(e as {code?:string}).code??'READINESS_CONTRACT_FAILED';}finally{await db.close();}
 }
 const inspected=JSON.parse(await readFile('evidence/faip-live-deployment-phase01/database-inspection.json','utf8'));
 const applied=inspected.connections.find((c:{configuration:string})=>c.configuration==='DATABASE_MIGRATION_URL')?.ledger??[];
 const migrations=readMigrationFiles({migrationsFolder:'apps/api/migrations'});
 result.migrations={sourceCount:migrations.length,appliedCount:applied.length,pending:migrations.filter(m=>!applied.some((a:{created_at:string;hash:string})=>Number(a.created_at)===m.folderMillis&&a.hash===m.hash)).map(m=>m.folderMillis),hashesAndOrderMatch:applied.length===migrations.length&&migrations.every((m,i)=>Number(applied[i]?.created_at)===m.folderMillis&&applied[i]?.hash===m.hash)};
}catch(e){result.configurationValid=false;result.failure=(e as Error).message.startsWith('Invalid backend configuration:')?(e as Error).message:'READ_ONLY_INSPECTION_FAILED';}
await writeFile('evidence/faip-live-deployment-phase01/readiness-inspection.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));

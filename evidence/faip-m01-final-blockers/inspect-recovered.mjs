import{spawnSync}from'node:child_process';import{readFileSync,writeFileSync}from'node:fs';import{join}from'node:path';import{tmpdir}from'node:os';import pg from'pg';
const r=readFileSync(join(tmpdir(),'faip-m01-recovery-session.txt'),'utf8').trim();const s=JSON.parse(readFileSync(join(r,'session-secrets.json'),'utf8'));
const started=spawnSync('node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe',['-D','C:/Users/Daniel Joshua/AppData/Local/Temp/faip-browser-qa-OkgjP4/cluster','-l',join(r,'postgres.log'),'-o','-p 56686 -h 127.0.0.1 -c io_method=sync','-w','start'],{encoding:'utf8',windowsHide:true});
if(started.status!==0){writeFileSync(join(r,'start-error.txt'),started.stdout+'\n'+started.stderr);throw Error('Original cluster start failed; private details retained')}
const db=new pg.Client({host:'127.0.0.1',port:56686,user:'qa_owner',password:s.password,database:s.databaseName});await db.connect();
const result=await db.query('select count(*)::int users,count(*) filter(where two_factor_enabled)::int mfa_accounts from users');
const counts=await db.query('select (select count(*)::int from organisations) workspaces,(select count(*)::int from engineering_projects) projects,(select count(*)::int from pipeline_assets) assets');
console.log(JSON.stringify({...result.rows[0],...counts.rows[0],originalClusterRecovered:true}));
writeFileSync('evidence/faip-m01-final-blockers/recovery-counts.json',JSON.stringify({...result.rows[0],...counts.rows[0],originalClusterRecovered:true},null,2));
await db.end();

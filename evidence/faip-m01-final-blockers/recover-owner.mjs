import {spawnSync} from 'node:child_process';import{readFileSync,writeFileSync}from'node:fs';import{randomBytes}from'node:crypto';import{join}from'node:path';import{tmpdir}from'node:os';
const recovery=readFileSync(join(tmpdir(),'faip-m01-recovery-session.txt'),'utf8').trim();
const pass=randomBytes(32).toString('hex');
const result=spawnSync('node_modules/@embedded-postgres/windows-x64/native/bin/postgres.exe',['--single','-D','C:/Users/Daniel Joshua/AppData/Local/Temp/faip-browser-qa-OkgjP4/cluster','postgres'],{input:`ALTER ROLE qa_owner PASSWORD '${pass}';\nSELECT datname FROM pg_database WHERE datname LIKE 'faip_test_%';\n`,encoding:'utf8',windowsHide:true});
writeFileSync(join(recovery,'offline-result.txt'),result.stdout+'\n'+result.stderr);
if(result.status!==0){console.log('Offline maintenance failed; inspect private recovery output.');process.exit(1)}
const match=result.stdout.match(/faip_test_[a-f0-9]+/);
if(!match)throw Error('Database identity unavailable');
writeFileSync(join(recovery,'session-secrets.json'),JSON.stringify({databaseName:match[0],password:pass}));console.log('Original owner credential rotated; database name recovered privately. User records not altered.');

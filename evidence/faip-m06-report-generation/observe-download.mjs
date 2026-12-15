// Read-only diagnostic of the agent-owned browser plus explicit test download directory.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const executable = 'C:/Users/Daniel Joshua/AppData/Roaming/npm/node_modules/agent-browser/bin/agent-browser-win32-x64.exe';
const endpoint = execFileSync(executable, ['--session','faip-m06-download','get','cdp-url'], {encoding:'utf8'}).trim();
const ws = new WebSocket(endpoint);
await new Promise(r=>ws.addEventListener('open',r,{once:true}));
let id=0; const pending=new Map();
ws.addEventListener('message',({data})=>{const m=JSON.parse(String(data));if(m.id){pending.get(m.id)?.(m);pending.delete(m.id)}else if(m.method?.startsWith('Browser.download')) console.log(JSON.stringify(m));});
const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,m=>m.error?reject(Error(m.error.message)):resolve(m.result));ws.send(JSON.stringify({id:n,method,params}));});
const targets=await send('Target.getTargets');
const page=targets.targetInfos.find(t=>t.type==='page'&&t.url.includes('/results/'));
if(!page)throw Error('Expected owned results tab missing');
await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:resolve('evidence/faip-m06-report-generation/downloads'),eventsEnabled:true,...(page.browserContextId?{browserContextId:page.browserContextId}:{})});
console.log('Download observation ready');
setTimeout(()=>ws.close(),45000);

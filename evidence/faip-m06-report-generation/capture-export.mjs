// Record the agent-owned page using acknowledged CDP frames, then encode offline.
import { execFileSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
const out=resolve('evidence/faip-m06-report-generation/recording-frames'); await mkdir(out,{recursive:true});
const exe='C:/Users/Daniel Joshua/AppData/Roaming/npm/node_modules/agent-browser/bin/agent-browser-win32-x64.exe';
const endpoint=execFileSync(exe,['--session','faip-m06-download','get','cdp-url'],{encoding:'utf8'}).trim();
const ws=new WebSocket(endpoint); await new Promise(r=>ws.addEventListener('open',r,{once:true}));
let id=0; const pending=new Map(), frames=[], writes=[];
function send(method,params={},sessionId){return new Promise((resolve,reject)=>{const n=++id;pending.set(n,m=>m.error?reject(Error(m.error.message)):resolve(m.result));ws.send(JSON.stringify({id:n,method,params,...(sessionId?{sessionId}:{})}));});}
ws.addEventListener('message',({data})=>{const m=JSON.parse(String(data));if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}else if(m.method==='Page.screencastFrame'){void send('Page.screencastFrameAck',{sessionId:m.params.sessionId},m.sessionId);const n=frames.length;const name=`frame-${String(n).padStart(5,'0')}.jpg`;frames.push({name,timestamp:m.params.metadata.timestamp});writes.push(writeFile(join(out,name),Buffer.from(m.params.data,'base64')));}});
const {targetInfos}=await send('Target.getTargets');const t=targetInfos.find(t=>t.type==='page'&&t.url.includes('/results/'));if(!t)throw Error('Owned results page unavailable');
await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:resolve('evidence/faip-m06-report-generation/downloads'),eventsEnabled:true,...(t.browserContextId?{browserContextId:t.browserContextId}:{})});
const {sessionId}=await send('Target.attachToTarget',{targetId:t.targetId,flatten:true});
await send('Page.startScreencast',{format:'jpeg',quality:82,maxWidth:1280,maxHeight:900,everyNthFrame:3},sessionId);
await writeFile(join(out,'ready.txt'),'ready');
await new Promise(r=>setTimeout(r,22000));
await send('Page.stopScreencast',{},sessionId); await Promise.all(writes);
await writeFile(join(out,'frames.json'),JSON.stringify(frames,null,2));
const lines=[];for(let i=0;i<frames.length;i++){lines.push(`file '${frames[i].name}'`);lines.push(`duration ${Math.max(.05,Math.min(3,(frames[i+1]?.timestamp??frames[i].timestamp+1)-frames[i].timestamp))}`);}if(frames.length)lines.push(`file '${frames.at(-1).name}'`);
await writeFile(join(out,'frames.ffconcat'),lines.join('\n'));
await writeFile(join(out,'complete.txt'),String(frames.length));ws.close();

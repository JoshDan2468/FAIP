import * as dns from 'node:dns/promises';
import {writeFile} from 'node:fs/promises';
const results=[];
for(const host of ['in-v3.mailjet.com','api.mailjet.com'])for(const method of ['lookup','resolve4','resolve6']){
 try{const data=await Promise.race([dns[method](host),new Promise((_,reject)=>setTimeout(()=>reject({code:'PROBE_TIMEOUT'}),5000))]);results.push({host,method,resolved:true,addressCount:Array.isArray(data)?data.length:1});}
 catch(e){results.push({host,method,resolved:false,code:e.code??'DNS_FAILED'});}
}
await writeFile('evidence/faip-live-deployment-phase01/dns-inspection.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));

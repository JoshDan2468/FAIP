import {readFileSync,writeFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
const env=parseEnv(readFileSync('apps/api/.env.local','utf8'));
const sender=env.MAIL_FROM?.trim().toLowerCase();
const auth=Buffer.from(`${env.SMTP_USER}:${env.SMTP_PASSWORD}`).toString('base64');
const facts={verificationMethod:'Read-only Mailjet sender registry; no message sent',senderConfigured:!!sender};
try {
 const response=await fetch('https://api.mailjet.com/v3/REST/sender?Limit=1000',{headers:{Authorization:'Basic '+auth},signal:AbortSignal.timeout(15000)});
 facts.providerResponseStatus=response.status;
 if(response.ok){
  const data=await response.json();
  const rows=Array.isArray(data.Data)?data.Data:[];
  const matching=rows.filter(row=>String(row.Email??'').trim().toLowerCase()===sender);
  facts.exactSenderFound=matching.length>0;
  facts.exactSenderActive=matching.some(row=>String(row.Status??'').toLowerCase()==='active');
  facts.senderStatuses=[...new Set(matching.map(row=>String(row.Status??'unknown')))];
 } else facts.authorizationVerified=false;
} catch(e){facts.checkCompleted=false;facts.failureCategory=e.name==='TimeoutError'?'timeout':'connection';}
writeFileSync('evidence/faip-m01-external-email/sender-authorisation.json',JSON.stringify(facts,null,2));console.log(JSON.stringify(facts,null,2));

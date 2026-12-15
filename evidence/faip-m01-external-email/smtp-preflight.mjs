import { readFileSync,writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import nodemailer from 'nodemailer';
import { resolveTxt } from 'node:dns/promises';
const local=parseEnv(readFileSync('apps/api/.env.local','utf8'));
const get=k=>process.env[k]??local[k];
const facts={host:get('SMTP_HOST'),port:Number(get('SMTP_PORT')),implicitTLS:get('SMTP_SECURE')==='true',credentialsPresent:!!get('SMTP_USER')&&!!get('SMTP_PASSWORD'),senderConfigured:!!get('MAIL_FROM'),senderDisplayIsFAIP:get('MAIL_FROM_NAME')==='FAIP',messagesSent:0};
const transport=nodemailer.createTransport({host:get('SMTP_HOST'),port:Number(get('SMTP_PORT')),secure:get('SMTP_SECURE')==='true',requireTLS:!!get('SMTP_USER')&&get('SMTP_SECURE')!=='true',auth:{user:get('SMTP_USER'),pass:get('SMTP_PASSWORD')},connectionTimeout:5000,socketTimeout:10000,logger:false,debug:false});
try{await transport.verify();facts.smtpConnectivityAuthentication='passed';}catch(e){facts.smtpConnectivityAuthentication='failed';facts.failureCode=/^[A-Z_]+$/.test(e.code??'')?e.code:'unknown';}finally{transport.close();}
const domain=(get('MAIL_FROM')??'').split('@')[1];
if(domain){for(const [key,name,match] of [['spf',domain,'v=spf1'],['dmarc','_dmarc.'+domain,'v=DMARC1']]){try{const rows=(await resolveTxt(name)).map(x=>x.join(''));const record=rows.find(x=>x.startsWith(match));facts[key]=record?'record present':'not found';if(key==='spf')facts.spfMentionsMailjet=!!record?.includes('mailjet');}catch{facts[key]='lookup unavailable or record absent';}}}
facts.dkim='Cannot verify without configured selector or received message authentication headers';facts.senderProviderAuthorisation='Not established by SMTP AUTH verification';facts.inboxDelivery='Not attempted; awaiting recipient authorisation';
writeFileSync('evidence/faip-m01-external-email/smtp-preflight.json',JSON.stringify(facts,null,2));console.log(JSON.stringify(facts,null,2));

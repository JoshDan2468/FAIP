// SMTP authentication and read-only Mailjet sender checks. Never sends mail.
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import nodemailer from 'nodemailer';
const e={...parseEnv(await readFile('apps/api/.env.local','utf8')),...process.env};
const result={smtpVerified:false,mailSent:false};
const transport=nodemailer.createTransport({host:e.SMTP_HOST,port:Number(e.SMTP_PORT),secure:e.SMTP_SECURE==='true',auth:{user:e.SMTP_USER,pass:e.SMTP_PASSWORD},connectionTimeout:5000,greetingTimeout:5000,socketTimeout:8000,logger:false,debug:false});
try{await transport.verify();result.smtpVerified=true;}catch(error){result.smtpFailureCode=['ETIMEDOUT','ETIMEOUT','EAUTH','ECONNECTION','ECONNREFUSED','ESOCKET','EDNS'].includes(error.code)?error.code:'VERIFY_FAILED';}finally{transport.close();}
try{
 const response=await fetch('https://api.mailjet.com/v3/REST/sender?'+new URLSearchParams({Email:e.MAIL_FROM}),{headers:{Authorization:'Basic '+Buffer.from(e.SMTP_USER+':'+e.SMTP_PASSWORD).toString('base64')},signal:AbortSignal.timeout(10000)});
 result.senderCheckHttpStatus=response.status;
 if(response.ok){const body=await response.json();const sender=body.Data?.find(s=>s.Email?.toLowerCase()===e.MAIL_FROM.toLowerCase());result.senderFound=!!sender;result.senderStatus=sender?.Status??null;result.senderDomain=e.MAIL_FROM.split('@')[1];}
}catch{result.senderCheck='UNAVAILABLE';}
await writeFile('evidence/faip-live-deployment-phase01/mail-inspection.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));

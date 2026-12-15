// Isolated, no-send SMTP verification. Only sanitized error categories and
// durations are emitted; no credentials, addresses or messages are printed.
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import nodemailer from 'nodemailer';
const require = createRequire(import.meta.url);
const shared = require(join(dirname(require.resolve('nodemailer')), 'shared', 'index.js'));
const env = parseEnv(await readFile('apps/api/.env.local', 'utf8'));
const results = [];
for (let i = 0; i < 6; i++) {
  shared.dnsCache.clear();
  const start = Date.now();
  const transport = nodemailer.createTransport({host:env.SMTP_HOST,port:Number(env.SMTP_PORT),secure:env.SMTP_SECURE==='true',auth:{user:env.SMTP_USER,pass:env.SMTP_PASSWORD},connectionTimeout:10000,dnsTimeout:8000,greetingTimeout:5000,socketTimeout:10000,logger:false,debug:false});
  try { await transport.verify(); results.push({ok:true,elapsedMs:Date.now()-start}); }
  catch (error) {
    const message = typeof error?.message === 'string' ? error.message : '';
    const reason = /DNS lookup.*timed out/i.test(message) ? 'dns_lookup_timeout' : /ENOTFOUND/i.test(message) ? 'name_not_found' : /EAI_AGAIN/i.test(message) ? 'temporary_dns_failure' : 'unclassified';
    results.push({ok:false,code:typeof error?.code==='string'?error.code:'unknown',command:typeof error?.command==='string'?error.command:'unknown',reason,elapsedMs:Date.now()-start});
  } finally { transport.close(); }
}
console.log(JSON.stringify({probes:results}));

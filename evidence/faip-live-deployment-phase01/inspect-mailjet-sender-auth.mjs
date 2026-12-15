// Read-only sender authorization/status inspection. It excludes the sender
// address, DNS records, credentials, message identifiers and provider payload.
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
const env = parseEnv(await readFile('apps/api/.env.local', 'utf8'));
const authorization = 'Basic ' + Buffer.from(`${env.SMTP_USER}:${env.SMTP_PASSWORD}`).toString('base64');
const result = { senderEndpointStatus: null, senderPresent: false, fieldNames: [], status: null, domainAuthentication: {} };
try {
  const url = new URL('https://api.mailjet.com/v3/REST/sender');
  url.searchParams.set('Email', env.MAIL_FROM);
  const response = await fetch(url, { headers: { Authorization: authorization }, signal: AbortSignal.timeout(10000) });
  result.senderEndpointStatus = response.status;
  if (response.ok) {
    const data = (await response.json()).Data ?? [];
    const sender = data.find(item => String(item.Email ?? '').toLowerCase() === env.MAIL_FROM.toLowerCase());
    result.senderPresent = Boolean(sender);
    if (sender) {
      result.fieldNames = Object.keys(sender).sort();
      result.status = typeof sender.Status === 'string' ? sender.Status : null;
      for (const key of ['SPFStatus', 'DKIMStatus', 'DMARCStatus', 'IsSpfValid', 'IsDkimValid', 'IsDefaultSender', 'IsSenderValidated'])
        if (key in sender) result.domainAuthentication[key] = typeof sender[key] === 'boolean' || typeof sender[key] === 'string' || typeof sender[key] === 'number' ? sender[key] : 'present';
    }
  }
} catch { result.senderEndpointStatus = 'unavailable'; }
await writeFile('evidence/faip-live-deployment-phase01/mailjet-sender-auth.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));

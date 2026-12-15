// Checks whether this credential can retrieve Mailjet message metadata. No
// message values are written or printed; only count and available field names.
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
const env = parseEnv(await readFile('apps/api/.env.local', 'utf8'));
const authorization = 'Basic ' + Buffer.from(`${env.SMTP_USER}:${env.SMTP_PASSWORD}`).toString('base64');
const result = { status: null, returnedRows: 0, fieldNames: [], recentFaipMessageStatuses: {} };
try {
  const url = new URL('https://api.mailjet.com/v3/REST/message');
  url.searchParams.set('Limit', '100');
  url.searchParams.set('Sort', 'ArrivedAt DESC');
  const response = await fetch(url, { headers: { Authorization: authorization }, signal: AbortSignal.timeout(10000) });
  result.status = response.status;
  if (response.ok) {
    const data = (await response.json()).Data ?? [];
    result.returnedRows = data.length;
    result.fieldNames = [...new Set(data.flatMap(item => Object.keys(item)))].sort();
    const subjects = new Set(['Verify your FAIP email address', 'Reset your FAIP password', 'Join your FAIP organisation']);
    for (const message of data.filter(item => subjects.has(String(item.Subject)))) {
      const status = String(message.Status ?? 'unknown');
      result.recentFaipMessageStatuses[status] = (result.recentFaipMessageStatuses[status] ?? 0) + 1;
    }
  }
} catch { result.status = 'unavailable'; }
await writeFile('evidence/faip-live-deployment-phase01/mailjet-message-availability.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));

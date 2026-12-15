// Reads Mailjet delivery metadata in aggregate. It never writes recipient
// addresses, message IDs, API credentials, headers, links, or message bodies.
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

const env = parseEnv(await readFile('apps/api/.env.local', 'utf8'));
const auth = 'Basic ' + Buffer.from(`${env.SMTP_USER}:${env.SMTP_PASSWORD}`).toString('base64');
const result = { checked: true, messageApi: { status: null, faipMessageCount: 0, statuses: {}, subjects: {} }, eventApi: { status: null, faipEventCount: 0, eventTypes: {} } };
const faipSubjects = new Set(['Verify your FAIP email address', 'Reset your FAIP password', 'Join your FAIP organisation']);
try {
  const endpoint = new URL('https://api.mailjet.com/v3/REST/message');
  endpoint.searchParams.set('FromEmail', env.MAIL_FROM);
  endpoint.searchParams.set('Limit', '100');
  endpoint.searchParams.set('Sort', 'ArrivedAt DESC');
  const response = await fetch(endpoint, { headers: { Authorization: auth }, signal: AbortSignal.timeout(10000) });
  result.messageApi.status = response.status;
  if (response.ok) {
    const data = (await response.json()).Data ?? [];
    for (const message of data.filter((item) => faipSubjects.has(item.Subject))) {
      result.messageApi.faipMessageCount++;
      const status = String(message.Status ?? 'unknown');
      result.messageApi.statuses[status] = (result.messageApi.statuses[status] ?? 0) + 1;
      const subject = String(message.Subject);
      result.messageApi.subjects[subject] = (result.messageApi.subjects[subject] ?? 0) + 1;
    }
  }
} catch { result.messageApi.status = 'unavailable'; }
try {
  const endpoint = new URL('https://api.mailjet.com/v3/REST/event');
  endpoint.searchParams.set('Limit', '100');
  endpoint.searchParams.set('Sort', 'time DESC');
  const response = await fetch(endpoint, { headers: { Authorization: auth }, signal: AbortSignal.timeout(10000) });
  result.eventApi.status = response.status;
  if (response.ok) {
    const data = (await response.json()).Data ?? [];
    for (const event of data.filter((item) => faipSubjects.has(item.Subject))) {
      result.eventApi.faipEventCount++;
      const type = String(event.EventType ?? event.event ?? 'unknown');
      result.eventApi.eventTypes[type] = (result.eventApi.eventTypes[type] ?? 0) + 1;
    }
  }
} catch { result.eventApi.status = 'unavailable'; }
await writeFile('evidence/faip-live-deployment-phase01/mailjet-events.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));

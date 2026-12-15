// No-send SMTP and DNS reliability probe. Outputs counts and safe error codes
// only; it never emits host credentials, emails, messages, or transport data.
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { lookup } from 'node:dns/promises';
import nodemailer from 'nodemailer';
const env = parseEnv(await readFile('apps/api/.env.local', 'utf8'));
const result = { probes: 10, dns: { success: 0, failureCodes: {} }, smtpVerify: { success: 0, failureCodes: {} } };
for (let index = 0; index < result.probes; index++) {
  try { await lookup(env.SMTP_HOST); result.dns.success++; } catch (error) { const code = typeof error?.code === 'string' ? error.code : 'DNS_FAILED'; result.dns.failureCodes[code] = (result.dns.failureCodes[code] ?? 0) + 1; }
  const transport = nodemailer.createTransport({ host: env.SMTP_HOST, port: Number(env.SMTP_PORT), secure: env.SMTP_SECURE === 'true', auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000, logger: false, debug: false });
  try { await transport.verify(); result.smtpVerify.success++; } catch (error) { const code = typeof error?.code === 'string' ? error.code : 'VERIFY_FAILED'; result.smtpVerify.failureCodes[code] = (result.smtpVerify.failureCodes[code] ?? 0) + 1; } finally { transport.close(); }
}
await writeFile('evidence/faip-live-deployment-phase01/mailjet-connectivity.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));

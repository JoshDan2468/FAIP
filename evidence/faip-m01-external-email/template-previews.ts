import { writeFileSync } from 'node:fs';
import { renderAuthenticationHtml } from '../../apps/api/src/integrations/mail.js';
const home='http://127.0.0.1:55571';
writeFileSync('evidence/faip-m01-external-email/verification-preview.html',renderAuthenticationHtml({to:'redacted@example.invalid',kind:'verification',url:'',code:'[CODE REDACTED]'},home));
writeFileSync('evidence/faip-m01-external-email/reset-preview.html',renderAuthenticationHtml({to:'redacted@example.invalid',kind:'reset',url:home+'/reset-password?token=REDACTED'},home));
console.log('Saved redacted template previews; no real codes or tokens used.');

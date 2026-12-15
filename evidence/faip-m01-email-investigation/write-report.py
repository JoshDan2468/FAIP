from pathlib import Path
import json
r=Path.cwd();ev=r/'evidence/faip-m01-email-investigation'
f=json.loads((ev/'delivery-facts.json').read_text());f.update(registration_http_status=200,resend_http_status=200,resend_rotated_code=True,resend_new_code_worked=True,password_reset_http_status=200,password_reset_link_worked=True,reset_token_reuse_rejected=True,verification_code_reuse_rejected=True,known_unknown_reset_responses_equal=True,backend_log_observation='Running fixture uses silent logger; session poll produced no new output. This is not proof that no send errors ever occurred.',external_provider_acceptance='Not attempted by the running file-capture transport; provider rejection/acceptance/delivery cannot be inferred.')
(ev/'delivery-facts.json').write_text(json.dumps(f,indent=2),encoding='utf-8')
report='''# M01 authentication email delivery investigation

M01 remains NOT ACCEPTED. M02 has not started. Investigation performed against the existing running manual-acceptance application. No application source, transport configuration, provider credentials or persistent database was modified. Only synthetic identities in its existing disposable PostgreSQL were used, plus a separate disposable regression-test database.

## Finding and root cause

The running session is a local-capture session, not an external-email session. Its launcher executes apps/api/src/tests/serve-workspace-qa.ts. That fixture constructs a NODE_ENV=test environment, sets both authentication and frontend origin to http://127.0.0.1:55571, and injects a Mailer.send implementation that appends AuthMail objects to its temporary inbox.json. It passes that same mailer to Better Auth integration and createApp. Nodemailer/createMailer is not the active transport for this session. No SMTP connection, provider acceptance or external inbox delivery is attempted.

The local inbox is exactly http://127.0.0.1:55586/ . It is a loopback-only viewer of this fixture's inbox file, refreshes every five seconds and renders verification codes and reset/invitation links. Reproduction confirmed that file messages are actually rendered there.

The confirmed explanation for absent messages in an external mailbox is the running transport/destination: messages go to the local catcher by design. I could not reproduce missing local capture. Before reproduction there were three verification messages and no reset messages in that file. Those counts do not establish the cause of the product owner's individual reset attempt: the fixture has no per-request delivery log, and account-enumeration protections intentionally return success for unknown accounts.

## Actual request traces

| Operation | Frontend and API | Backend path | Transport and actual result |
| --- | --- | --- | --- |
| Register | /signup, POST /api/auth/sign-up/email -> 200 | Better Auth creates identity. app.ts calls emailVerification.process after a successful signup response. | Process commits the hashed-code state then calls injected mailer.send(kind=verification). A new captured message with a six-digit code appeared in file and local inbox. |
| Resend | /verify-email, POST /api/auth/send-verification-email -> 200 after cooldown | app.ts code endpoint -> allowRequest -> process; 60-second cooldown, per-account/window and request limits apply. | A second captured verification message appeared, with a rotated code. That latest code successfully verified the account. |
| Verify | POST /api/auth/verify-email-code -> 200 | Custom six-digit verifier uses the same identity database as Better Auth; not auto-login. | Browser displayed Email verified. Replaying consumed code returned 400. |
| Recovery | /forgot-password, POST /api/auth/request-password-reset -> 200 | Better Auth invokes sendResetPassword({user,url}) for eligible existing identity. | Same injected mailer.send(kind=reset) captured the message and local inbox rendered it. |
| Reset link | Captured link points to http://127.0.0.1:55571/api/auth/reset-password/[REDACTED], with callback to /reset-password on the same origin. | Better Auth redirects to frontend reset form; POST /api/auth/reset-password consumes token. | Browser displayed Password updated. Replaying reset token returned 400. |
| Unknown recovery | Same reset-request endpoint -> 200 | Generic account-enumeration-resistant handling. | Known and unknown account responses were identical. No external send is inferred from a 200 response. |

No diagnostic report contains verification codes, reset tokens, SMTP credentials or API keys. The local-inbox screenshot is explicitly redacted: recipient labels, code values and secure hrefs were removed from that temporary browser evidence view only; message types/count were unchanged. The actual inbox file and inbox service were not modified.

## Configuration and readiness distinction

| Environment/path | Configuration observed | Readiness conclusion |
| --- | --- | --- |
| Current disposable acceptance session | Explicit test environment and injected file mailer; local inbox viewer | Local generation, capture, code verification and recovery work. It intentionally does not send external email. |
| Normal server startup | apps/api/src/server.ts loads .env.local from apps/api, then validates process environment; existing process variables take precedence. createMailer uses SMTP_HOST/PORT/SECURE/USER/PASSWORD and MAIL_FROM/NAME. | Separate from the fixture. |
| Existing external provider configuration | Private apps/api/.env.local contains Mailjet SMTP host, port 465, implicit TLS, credential fields and sender configuration. Values were inspected only as presence/metadata; credentials/sender address omitted. | A real provider is configured in a local file, but is NOT used by the running fixture. Credential validity, sender/domain authorization and external mailbox delivery are NOT VERIFIED by this investigation. |
| Production | Repository validates authenticated secure SMTP and non-placeholder sender/origin requirements; production runtime/provider status not inspected. | NOT VERIFIED / not established ready. An SMTP acceptance log would still not prove mailbox delivery; provider events and controlled received mail must be checked. Legal registration content also remains outstanding. |

Better Auth sendOnSignUp and sendOnSignIn are false intentionally: the application supplies its custom six-digit verification flow in app.ts/email-verification.ts. This is not a missing callback. autoSignInAfterVerification is false. Verification codes are valid for 10 minutes; resend cooldown is 60 seconds; failed-code attempts and sends are bounded. The one-hour verification-record retention is not a one-hour code lifetime. Password reset token lifetime is 3600 seconds and reset revokes prior sessions.

## Failures and logging

The running fixture sets LOG_LEVEL=silent and uses createLogger('silent'). Polling its process output produced no new log entries. The capture mailer has no per-message success event, so absence of a backend error log is not proof of successful external delivery. Positive file/inbox evidence proves the tested local captures.

For the normal SMTP transport, createMailer uses Nodemailer with bounded connect/socket timeouts, implicit TLS or required TLS for authenticated connections, sanitized failure categories and limited pre-connect DNS retries. It logs SMTP_MESSAGE_ACCEPTED when a relay accepts a message and MAIL_DELIVERY_FAILED on transport failure. It does not establish downstream inbox delivery. Verification sends run after commit and failure is caught as EMAIL_CODE_SEND_FAILED; signup catches issuance failure as EMAIL_CODE_ISSUANCE_FAILED. Password reset callback catches failures as PASSWORD_RESET_SEND_FAILED. Public recovery responses remain neutral to prevent enumeration. Durable delivery/outbox/provider-event handling is not present and was not added.

## Acceptance verification

| Criterion | Actual result |
| --- | --- |
| Registration generates verification email | PASS: real running UI, HTTP 200, file capture and inbox rendering. |
| Message reaches configured destination | PASS for LOCAL catcher; external destination not configured for this session. |
| Resend | PASS: actual browser cooldown then resend; new captured code differed and worked. |
| Recovery email for existing identity | PASS: actual running UI, captured reset message and successful reset. |
| Correct URL | PASS: same application origin; secure token path and frontend callback verified without recording token. |
| Codes/tokens work | PASS: real browser code verification and reset. |
| Expiry | PASS in rerun disposable PostgreSQL tests using deliberately expired records, not a simulated successful screen. No 10-minute/one-hour wait or record-time alteration was performed in the owner's running session. |
| Single use | PASS: actual running-session replay requests for consumed code/reset token returned 400; regression tests also passed. |
| Failure handling | PASS for existing neutral recovery response behavior and sanitized SMTP error classification in tests. No live provider failure was induced; silently returning public success is not proof of delivery. Operational delivery monitoring remains a limitation. |
| Enumeration protection | PASS: running-session known/unknown reset responses both 200 and equal; regression tests also passed. |
| Authentication/security regressions | PASS: full API integration suite, including sessions, MFA/reset, authorization and tenant isolation. |
| External/production email readiness | UNVERIFIED. Not demonstrated by local capture or transport mocks. |

## Tests executed

- npm run test:integration --workspace=@faip/api: PASS, 138 tests, real separate disposable PostgreSQL and Better Auth. Includes resend cooldown, expired codes, consumed codes, expired/single-use reset tokens, session revocation, transport-failure-neutral recovery, enumeration and MFA retention. The pretest API build passed.
- npm exec --workspace=@faip/api -- vitest run src/tests/mail.test.ts src/tests/email-verification.test.ts: PASS, 14 tests. SMTP tests use transport test doubles; they do not verify Mailjet credentials or actual external delivery.
- Actual browser reproduction against the owner's running frontend, backend and file catcher: PASS for the operations described above.
- No source correction was implemented, so unrelated full builds/typechecks were not repeated. Existing pg concurrent-query deprecation warning remains.

## Evidence

Under evidence/faip-m01-email-investigation/: delivery-facts.json, security-response-facts.json, integration-tests.log, mail-tests.log, registration-verification-screen.png, resend-confirmation.png, code-verified.png, reset-request-confirmation.png, reset-success.png and local-inbox-redacted.png. Tokens/codes are omitted. Earlier M01 implementation evidence is not being substituted for this reproduction.

## Smallest correction and approval boundary

For current LOCAL acceptance no email-generation fix is needed: use http://127.0.0.1:55586/ as the intended mailbox. Refresh, find the test recipient and use its newest verification code; use Open reset link for recovery. Requests for unknown identities deliberately show generic confirmation and need not create mail.

If product acceptance requires messages in real external mailboxes, the current launcher must explicitly use the existing createMailer transport and existing privately configured Mailjet settings while keeping the database disposable. That is a different delivery mode, not an authentication rewrite. Proposed narrowly scoped work, subject to approval: add an explicit opt-in SMTP mode to the disposable launcher; load the existing environment configuration safely; show the active delivery mode; keep local capture default; then test only owner-approved recipient addresses and inspect private provider acceptance/delivery events. Verify sender/domain authorization before claiming readiness. No new provider, dependency, persistent database or production deployment is needed or authorized.

Affected files for that OPTIONAL future correction: apps/api/src/tests/serve-workspace-qa.ts (transport/config selection) and its local startup documentation. Reuse apps/api/src/integrations/mail.ts. No changes to verification/MFA/authorization rules are proposed. More extensive retries/outbox/provider-webhook work would require separate approval and is not smuggled into this investigation.

## Status

Local-capture delivery works in the current session; real external and production delivery are unverified. M01 remains unaccepted pending owner review. Running manual-acceptance application and inbox were left running. No significant change, persistent database operation, commit, push, deploy or M02 work was performed.
'''
(r/'docs/faip-m01-email-delivery-investigation.md').write_text(report,encoding='utf-8')
print('Saved redacted delivery investigation report and facts.')

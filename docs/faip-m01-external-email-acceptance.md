# M01 external email acceptance - preparation status

Status: recipient authorization pending; no external messages sent. M01 is not accepted. M02 has not started.

## Approved-scope changes

Modified apps/api/src/tests/serve-workspace-qa.ts to add explicit --external-email mode. Default remains file-only local capture. External mode selectively loads SMTP_* and MAIL_FROM/MAIL_FROM_NAME from private .env.local/process settings, never its persistent database URLs. It requires FAIP_APPROVED_RECIPIENTS_FILE containing a private JSON array of exact owner-authorized addresses. Missing/invalid/empty lists fail before database creation. Seed QA accounts are skipped in external mode. Actual account registration remains through Better Auth/frontend; a fresh embedded PostgreSQL database and loopback API/web are retained.

Created apps/api/src/tests/external-email-policy.ts and its unit tests. Every verification/reset/invitation send is gated before invoking the existing createMailer transport; no wildcards, domains, fallback recipients or new providers. This module is manual-fixture-only; normal API startup and regression tests do not enable external sends. No dependencies, migrations, persistent data, provider credentials or private environment file changes.

## Non-sending preflight

Existing configured provider: Mailjet SMTP, in-v3.mailjet.com:465, implicit TLS, credential fields and sender present. Initial preflight encountered EDNS before authentication; independent DNS lookups subsequently succeeded and final transport.verify completed successfully. This verifies connectivity/TLS/authentication, not sender/domain authorization, message acceptance, inbox delivery or production readiness. No message was submitted.

Configured sender display name is not FAIP; email body branding is FAIP / Flow Assurance Intelligence Platform. Retained existing sender configuration pending product direction. Template subjects are Verify your FAIP email address and Reset your FAIP password. Code expiry wording is 10 minutes, reset link is one hour and single-use; these match application policies. Current manual URL is loopback and is usable only from the same machine, not an external recipient device.

SPF and DMARC records were found for the sender domain. A literal Mailjet reference was not found in its SPF record; this alone does not establish failed alignment, because provider envelope identities/DKIM alignment matter. DKIM selector, provider sender verification and received Authentication-Results headers are not available yet. No DNS change was made. Provider acceptance and recipient-confirmed delivery remain pending; neither is inferred from SMTP AUTH success.

## Verification

- 17 focused policy/mail/code tests passed. All transport sends in automated tests are test doubles; no regression test sends external messages.
- 138 real disposable PostgreSQL integration tests passed, including verification/reset, expiry, session revocation, MFA and authorization regressions. API pretest build passed.
- API typecheck and lint passed.
- Redacted template HTML previews saved under evidence/faip-m01-external-email/verification-preview.html and reset-preview.html. They use explicit placeholder values, never actual tokens/codes.
- Sanitized preflight facts and test logs are in that same evidence directory.

## Next steps requiring input

The owner must supply the exact authorized external recipient address(es). Until then, no SMTP send or frontend action that triggers external mail is permitted. After authorization, store the list in a private temporary file, launch the external fixture with the same eight-hour manual-session lifetime mechanism, and provide the new URL. Run registration/resend/reset via actual frontend. Recipient must confirm arrival and enter codes/open reset links; do not request secrets in chat or record them. Check sender display, provider acceptance events and received authentication headers separately from inbox confirmation. Verify old-password/consumed-token denial, preserve neutral recovery responses, and leave services running for manual review.

Existing local application http://127.0.0.1:55571/ and local catcher http://127.0.0.1:55586/ were left running and remain capture-only. External mode has not yet been launched.

No commit, push, deploy, persistent database modification or M02 work.

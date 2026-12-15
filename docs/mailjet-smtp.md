# Mailjet SMTP for transactional email

FAIP sends verification, password recovery, and organisation invitation mail through the existing Nodemailer `Mailer`. Better Auth creates and validates its verification and reset tokens. Mailjet is the delivery relay; there is no Mailjet REST API or SDK integration.

## Local configuration

Keep `apps/api/.env.local` private and ignored. Set the following names there or in the server process environment; never copy real values into `.env.example`, Git, tickets, screenshots, or logs. Process environment takes precedence over `.env.local`.

| Variable | Value for Mailjet SMTP |
| --- | --- |
| `SMTP_HOST` | `in-v3.mailjet.com` (confirm against the account's SMTP settings) |
| `SMTP_PORT` | `465` |
| `SMTP_SECURE` | `true` (implicit TLS) |
| `SMTP_USER` | Mailjet API key, used as the SMTP username |
| `SMTP_PASSWORD` | Mailjet Secret key, used as the SMTP password |
| `MAIL_FROM` | Sender email or domain authorised in that Mailjet account |
| `MAIL_FROM_NAME` | Optional display name, defaults to `FAIP` |

`MAILJET_API_KEY`, `MAILJET_SECRET_KEY`, `MAILJET_FROM_EMAIL`, and `MAILJET_FROM_NAME` are not read by the backend. If they already exist in `.env.local`, leave them untouched; configure the `SMTP_*` and `MAIL_FROM` names separately. Both SMTP credentials must be present together. Staging and production require authenticated SMTP, `SMTP_SECURE=true`, a non-placeholder sender, `AUTH_BASE_URL` and `FRONTEND_ORIGIN` set to the same exact public HTTPS origin. Local Mailpit continues to use loopback port 1025, `SMTP_SECURE=false`, no credentials, and the example sender.

## Controlled live delivery test

1. Ensure the chosen Mailjet sender address or domain is verified in the same Mailjet account as the SMTP credentials. Set the seven variables above privately. Keep billing disabled.
2. Configure the existing authentication and database settings, including a working persistent PostgreSQL login and applied migrations. Set `AUTH_PROVIDER=better-auth`, `AUTH_DATABASE_URL`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `AUTH_BASE_URL`/`FRONTEND_ORIGIN` for the test web origin. The verification link uses Better Auth's configured base URL; its callback and the invitation link use the frontend origin. In staging/production, both origins must match.
3. Start the existing API and web app. Register one disposable test identity whose inbox you control. Confirm the message arrives with sender `FAIP <MAIL_FROM>`, that the verification link points to the intended origin, and that following it verifies the account. Do not paste a live link or token into logs or an issue.
4. Request a password reset for that identity; check delivery and successful one-time reset. From a test company workspace, invite a second controlled inbox and check the invitation origin and intended-email acceptance.
5. Review API logs only for `MAIL_DELIVERY_FAILED` with the mail kind if delivery fails. The application intentionally omits provider errors, recipients, credentials, and URLs from these log events. Use Mailjet's private dashboard for provider-side diagnostics.

No automatic live-send check is performed by unit or integration tests. Those tests use an in-memory mailer. Delivery can fail after an SMTP server accepts a message; a durable outbox, retries, and provider event reconciliation remain separate operational work.

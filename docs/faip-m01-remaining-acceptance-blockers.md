# M01 remaining manual acceptance blockers - findings and proposed correction

Status: M01 not accepted. Investigation only; no application changes implemented in this step. No emails sent during this investigation, no persistent database operation, commit, push, deploy or M02 work.

## 1. Existing-email Company registration

The intended model already exists: one Better Auth identity with unique normalized email, multiple independently authorised workspaces. Individual/Company signup selection is initial setup intent, not a membership restriction.

Better Auth's existing-email branch hashes the submitted password for timing protection and returns a generic duplicate response when email verification is required. FAIP normalizes the successful signup response to a generic check-inbox message, then calls its six-digit verification process. That process generates mail only for active, NOT-yet-verified users. Consequently a Company signup attempt for an existing verified identity neither creates a second identity nor sends another verification code. It does not convert the existing identity into a Company account. This is intentional identity and enumeration protection, but the generic signup wording makes the expected next step unclear.

Exact components: apps/web/src/routes/signup.tsx; apps/web/src/lib/auth-routing.ts; apps/api/src/app.ts signup response; apps/api/src/modules/auth/email-verification.ts; Better Auth sign-up route. Existing regression test verifies duplicate signup HTTP 200 and one identity. The original individual company's duplicate-request HTTP response was not retained by the silent fixture, so its exact response is inferred from that implemented path and regression coverage rather than a historical network trace.

Existing signed-in creation is /app/organisations/new, using WorkspaceCreateForm(kind=company), POST /api/v1/workspaces, organisationService.createWorkspace, withIdentity and faip_create_workspace. It does not reject individual persona. Current creation checks an active verified identity/minimum setup, metadata and database constraints; it does not require a paid subscription or activate one. Team invitation/seat, role, entitlement and scientific restrictions remain separate. Existing API permits workspace creation under those rules; do not invent a new paid requirement in M01.

The dashboard's All workspaces/Workspaces links open /app?choose=true, where Create organisation is available. The dashboard switcher selects authorised memberships and each destination reloads server-validated permissions. Tenant-scoped records and role checks are retained. Signup itself redirects authenticated users to their existing app destination, which makes it an inappropriate entry point for adding a workspace.

Immediate manual path: while signed in, open http://127.0.0.1:56688/app/organisations/new . Submit the required company metadata. The same identity can then switch between personal and company workspaces. Do not register the same email again.

Smallest proposed UX correction, subject to approval: use the product term Create company workspace on the chooser and make that action discoverable from the existing workspace menu/header. Add universally applicable signup guidance: Already registered? Sign in to create or join a company workspace. Keep the same neutral wording for known and unknown emails; do not expose existence, issue new credentials or change unique-email constraints. Relevant files: signup.tsx, app.index.tsx and the workspace layout; creation service needs no identity rewrite.

## Company-first acceptance isolation

Option A: authorize an additional exact recipient address, add it to the private allowlist and create a genuinely new identity in the current disposable database. No aliases, plus-addresses or additional recipients are assumed authorized.

Option B: keep the current fixture intact and launch another fresh disposable PostgreSQL fixture with the already-approved exact recipient. In that independent database the email has no identity, so Company can be chosen first and external verification tested independently. Use distinct app ports and the links from the correct session; do not delete or reset the existing identity. This is the recommended route if only one recipient will remain authorized. Previously exercised company-first local journeys are not proof of this still-pending external company-first acceptance.

## 2. Missing external password reset

The current application remains the approved external-mailjet-restricted fixture on http://127.0.0.1:56688 . Current frontend and API readiness requests returned 200. The active session's mailer remains restrictExternalTestMailer(createMailer(...)), with one approved recipient. Local capture is a separate older fixture; it is not the active transport on this port.

Actual retained event at 2026-11-25 05:08:22.596 UTC (06:08:22.596 Africa/Lagos): MAIL_DELIVERY_FAILED, kind reset, smtpCode ETIMEDOUT, smtpCommand CONN, classification connection, no SMTP response code. Earlier verification was accepted at 04:57:55.618 UTC and Mailjet records the current-session verification message as opened.

This establishes that the reset callback created a reset mail, passed the exact-recipient policy and entered the real SMTP transport, but timed out establishing the connection before provider acceptance. It is not evidence of a provider content rejection, bounce or Gmail spam filtering. The reason that connection timed out (local network/routing, transient upstream availability or another connection-stage issue) is not established by this log. The configured host/port previously completed TLS/authentication and successfully sent verification, so no endpoint change is justified by this observation alone.

Trace and evidence limits:
1. Frontend forgot-password.tsx trims/lowercases email, POSTs /api/auth/request-password-reset with same-origin /reset-password callback, and shows generic confirmation only on a successful response.
2. app.ts enforces Origin/JSON and forwards to Better Auth. Original HTTP status/body are not retained by the silent fixture; do not equate UI confirmation with provider delivery.
3. Better Auth request-password-reset handler looks up identity, generates/stores its one-hour reset token and invokes sendResetPassword. Unknown accounts receive the same public response; rate limits remain.
4. better-auth.ts callback awaits mailer.send and catches failure as PASSWORD_RESET_SEND_FAILED; its logger is silent in this fixture. Existing callback behavior preserves neutral recovery responses.
5. External recipient wrapper rejects non-allowlisted addresses before transport. The reset transport event proves this tested mail reached createMailer.
6. mail.ts timed out on CONN. No reset SMTP acceptance event was present in the retained output.
7. Read-only Mailjet query for the approved contact returned HTTP 200: current-session verification opened, no current-session reset message. Older messages were excluded from saved diagnostic facts. No current reset record exists to inspect for bounce/suppression/delivery events. Contact campaign-exclusion flag is false; that is not proof that all transactional suppression mechanisms are absent.
8. No accepted reset message means external receipt and reset/login acceptance remain outstanding. Original reset links/tokens were not retrieved or exposed.

## Smallest proposed transport correction - approval required

Reuse existing Nodemailer/Mailjet transport. Extend its existing bounded retry policy to cover documented connection-establishment timeout errors only when command is CONN, with bounded backoff and the same message/token. Retain no-retry behavior after the connection advances, especially DATA where acceptance may be ambiguous. Authentication, sender rejection and post-DATA timeouts must not be blindly retried. Do not add a provider, change to another port, disable TLS, weaken anti-enumeration behavior or build an outbox without a separate decision.

Add sanitized kind/stage/outcome visibility to the manual external fixture so generated, policy-denied, attempting, accepted and failed are distinguishable without recipient/token/body logs. Retain public generic recovery responses. File mail.ts plus mail.test.ts for retry classification; optional fixture logger wiring in serve-workspace-qa.ts for sanitized operational evidence. No database migration is needed.

This can reduce transient pre-connect failures; it cannot guarantee external network availability or inbox delivery. If all bounded attempts fail, report the failure for manual retry rather than fabricating success. After approval, rerun the actual frontend reset to the approved recipient and ask the owner to confirm receipt before claiming acceptance.

## Regression results and proposed acceptance tests

Rerun npm run test:integration --workspace=@faip/api: PASS, 138 tests in real separate disposable PostgreSQL; pretest API build passed. Includes unique-email duplicate handling, verification/resend/expiry, company workspace records, tenant isolation, reset reuse/session revocation/MFA and enumeration protections. Existing pg concurrent-query deprecation warning remains.

For proposed corrections: frontend tests for discoverable company action and unchanged authenticated signup routing; real integration test for one individual identity owning both workspace kinds with cross-tenant denial and unchanged subscriptions; unit tests for pre-connect timeout retry/recovery/exhaustion and no retry after DATA/auth rejection; recipient allowlist regression; real manual Company-first registration in independent fixture; actual external recovery receipt, link origin, new-password success, old-password denial, reset replay denial and MFA/session regression. Do not let automated tests send external email.

## Decisions requested

Approve the small company-creation discovery/guidance change and bounded pre-CONN timeout retry with tests. Choose a second isolated fixture for Company-first external acceptance or supply a separately authorized recipient. Existing manual application remains running; no significant implementation changes are made by this investigation. Stop for owner approval and eventual manual acceptance.

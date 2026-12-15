> Current security status: [Phase 6.1 hardening and MFA](phase6-security-hardening.md) implements TOTP/recovery and server session-bound MFA. Earlier Phase 4/6 descriptions below are historical where superseded; privileged admin mutations remain disabled.

## Current engineer registration workflow

Migration `0018_registration_context.sql` adds discipline, job title, company or affiliation, and planned project context to the existing `users` identity table. Migration `0019_post_login_onboarding.sql` marks existing accounts as already onboarded and requires the profile step for new accounts. Signup collects only full name, email, password and password confirmation. Confirmation is validated in the browser and never sent to the API. Password visibility controls are local to the fields. Better Auth sends the email verification link.

After email verification and sign-in, the engineer enters discipline, job title, company or affiliation, and a project path in the authenticated onboarding form. `PATCH /api/v1/me/registration` validates and saves the fields once under the restricted identity role with an audit event. A new-workspace user then reviews the saved details and creates the organisation and first draft project through the existing scoped APIs. For an existing project, the UUID is only navigation context. Access still requires an administrator-issued organisation invitation accepted by the intended email; the requested project is checked through the scoped project endpoint after acceptance. The profile fields do not assign membership or permissions.

The older Phase 4 notes below are historical. Persistent local migration requires valid owner credentials and explicit local migration opt-in; the disposable integration suite applies migrations 0018 and 0019 to a new isolated test database.

# FAIP authentication — Phase 4

## Selection and compatibility

Better Auth 1.7.14 is integrated using its supported Drizzle/PostgreSQL adapter and Web Request handler. It owns password hashing, signed session cookies, verification and recovery protocol. No custom cryptography or authentication protocol was introduced. Express transports bounded requests; TanStack Start uses a server function to validate sessions before protected routes load. Auth0 is a suitable hosted alternative with less identity operations responsibility but an external provider, OIDC mapping and hosted-login integration. Better Auth fits this repository's existing TypeScript/Drizzle ownership and preserves user UUIDs directly.

References: [Express integration](https://better-auth.com/docs/integrations/express), [Drizzle adapter](https://better-auth.com/docs/adapters/drizzle), [schema and database-generated IDs](https://better-auth.com/docs/concepts/database), [email/password](https://better-auth.com/docs/authentication/email-password), [sessions](https://better-auth.com/docs/concepts/session-management), [rate limits](https://better-auth.com/docs/concepts/rate-limit), [Auth0 OIDC alternative](https://auth0.com/docs/authenticate/login/oidc-conformant-authentication/oidc-adoption-auth-code-flow).

## Database and trust boundaries

Phase 3 remains intact. Existing users, UUIDs, membership relationships and tenant policies are preserved. Migration 0003 adds Better Auth's core session/account/verification/rate-limit tables, user image/persona/emailVerified compatibility fields and a separate platform administrator grant table. Migration 0004 backfills verification state, synchronizes the library boolean with existing email_verified_at, and adds restricted identity grants/policies. The existing timestamp remains the tenant authorization gate.

- `faip_runtime` / local `faip_app`: tenant reads under existing FORCE RLS, scoped transactions and verified membership; no auth-table access or business mutation privileges.
- `faip_auth` / local `faip_auth_app`: global identity reads and narrowly scoped user updates, authentication-table operations and append-only auth audit insertion. It has no organisation/membership/invitation access, platform grant access, status-update privilege, table ownership, superuser or BYPASSRLS. User insert requires active, unverified identities; Drizzle's DEFAULT-column inserts require table INSERT, constrained by that policy. User UPDATE cannot change account status or verification timestamps directly; library boolean updates run through the synchronization trigger.
- Migration/operator identity: local setup only. Never supplied as either runtime URL. Both application pools are checked at startup; readiness checks identity storage when configured.

All ten tables have ENABLE/FORCE RLS. New auth policies apply only to the separate identity role. Existing tenant policies are not broadened. Platform grants are not user profile fields and cannot be supplied at signup. Persona is only individual-engineer/researcher/organisation; it grants no organisation or platform permissions.

Users are not duplicated into another identity table. Existing records with no credential account can recover via proof of mailbox ownership; Better Auth links the credential to the same user ID. Existing unverified records must verify first. Browser-local demo passwords/roles are never imported. The mock-auth module and demo-login button were removed; legacy browser records are ignored, not silently migrated or deleted.

## Local setup and email testing

Follow the existing [database setup](database-foundation.md) for owner/runtime credentials. No persistent developer or production database is modified automatically.

1. Copy API/web examples into their respective `.env.local` files. Generate independent random passwords for owner, tenant runtime and identity runtime, and an independent auth secret (at least 32 random characters). Never commit these files.
2. Configure `POSTGRES_PASSWORD` in the shell and run `docker compose -f compose.database.yml up -d --wait`. PostgreSQL binds loopback:5432. Mailpit SMTP is loopback:1025 and its local inbox is [Mailpit](http://localhost:8025).
3. Review migrations 0003/0004, set the local-only migration opt-in, then run `npm run db:migrate --workspace=@faip/api`.
4. Existing Phase 3 users retain their tenant-runtime login. Create a separate identity login once: `npm run db:local-user --workspace=@faip/api -- --identity`. This reads LOCAL_AUTH_PASSWORD and refuses to overwrite any existing login. For a new setup also run the original db:local-user command without the flag.
5. Set AUTH_DATABASE_URL to that restricted identity login, DATABASE_URL to the tenant login, AUTH_PROVIDER=better-auth, AUTH_BASE_URL=http://localhost:5173, FRONTEND_ORIGIN=http://localhost:5173 and BETTER_AUTH_SECRET to the generated secret. Set ALLOW_LOCAL_MIGRATIONS=false after setup.
6. Set the web server-only API_INTERNAL_URL=http://127.0.0.1:4000. Run `npm run dev --workspace=@faip/api` and root `npm run dev`. Vite proxies /api to the API; use localhost consistently rather than mixing it with 127.0.0.1 in the browser.
7. Register at /signup or /register-company, open the verification link in Mailpit, then sign in at /login. The identity is real and database-backed, but company workspace creation is intentionally a later milestone. /app and /onboarding require a server-validated active verified session.
8. Try /forgot-password, follow the Mailpit recovery link, set a new password and sign in again. Reset tokens expire in one hour and are consumed once. All previous sessions are revoked. The reset page removes the token from the address bar and keeps it only in component memory; reopening/reloading may require the original email link.

The app does not print email URLs/tokens or credentials. Integration tests inject an in-memory mail transport and never send external messages. Mailpit is local development only; it must not be exposed publicly.

## Environment variables

| Variable                                        | Purpose                                                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| DATABASE_URL                                    | Tenant-runtime connection only                                                                          |
| AUTH_DATABASE_URL                               | Same PostgreSQL database, different restricted identity login                                           |
| AUTH_PROVIDER                                   | better-auth; unconfigured remains a fail-closed local/testing mode and is refused in staging/production |
| AUTH_BASE_URL                                   | Fixed public API origin; no request-derived host inference                                              |
| FRONTEND_ORIGIN                                 | Exact allowed browser origin                                                                            |
| BETTER_AUTH_SECRET                              | Independent high-entropy server secret, minimum 32 characters; placeholders rejected                    |
| SMTP_HOST / SMTP_PORT / SMTP_SECURE             | Local Mailpit or trusted production implicit-TLS SMTP                                                   |
| SMTP_USER / SMTP_PASSWORD                       | Server-only SMTP credentials when required                                                              |
| MAIL_FROM / MAIL_FROM_NAME                      | Verified sender address and display name (defaults to FAIP); production rejects the .example address    |
| API_INTERNAL_URL                                | Web SSR-only API origin; required in production, never a VITE variable                                  |
| LOCAL_AUTH_PASSWORD                             | Local operator setup only, separate from runtime password                                               |
| DATABASE_MIGRATION_URL / ALLOW_LOCAL_MIGRATIONS | Existing explicit local-only migration/provisioning guards                                              |

Staging/production require one public HTTPS origin, authenticated secure SMTP and complete authentication settings. The code validates configuration, not domain ownership or successful remote delivery. Configure sender DNS/delivery, TLS and credentials through deployment tooling before rollout. See [Mailjet SMTP setup](mailjet-smtp.md) for the existing Nodemailer transport. No real production credentials were used during development.

## Endpoints

HTTP handlers live in `apps/api/src/routes/auth.routes.ts`; session/profile routes live in `routes/profile.routes.ts`. Better Auth configuration and identity operations remain in `modules/auth/`. See the [project structure](project-structure.md) for the complete route map.

Better Auth endpoints under /api/auth:

| Method/path                   | Behavior                                                                                                                                             |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST /sign-up/email           | Name, email, password and optional persona; strict rejection of role/permission fields; generic success response without identity/session disclosure |
| POST /sign-in/email           | Verified email/password login; session stored in HttpOnly cookie; JSON session token stripped                                                        |
| POST /sign-out                | Deletes the current server session and expires cookie                                                                                                |
| GET /verify-email             | Library-signed verification callback; trusted redirect validation                                                                                    |
| POST /send-verification-email | Request verification instructions                                                                                                                    |
| POST /request-password-reset  | Generic response whether the account exists                                                                                                          |
| GET /reset-password/:token    | Library validates recovery link and redirects to the trusted frontend                                                                                |
| POST /reset-password          | Library consumes token, changes credential and revokes sessions transactionally                                                                      |

Only these library routes are exposed. Generic account/profile update, social linking, public session APIs and plugin administration endpoints are not enabled. POSTs require exact trusted Origin and application/json. Requests are limited to 32 KiB including chunked bodies. Web Request adaptation preserves multiple Set-Cookie headers; Better Auth continues to perform its own CSRF/origin/callback checks.

Existing /api/v1/me, /me/memberships and /organisations/:organisationId now accept real sessions. They still independently verify current account/membership and use tenant RLS. /api/v1/admin/access verifies an explicit non-revoked platform grant and a session created within five minutes. Phase 6 extends its response with reporting.read only; all privileged mutations remain disabled.

## Session and account security

Passwords of 12–128 characters are handled exclusively by Better Auth's maintained hashing implementation. Email verification is required before login/engineering access; auto sign-in is disabled both at signup and verification. Session lifetime is a fixed 24 hours, with refresh and cookie caching disabled for timely revocation. The cookie is host-only, Path=/, HttpOnly, SameSite=Lax and Secure under HTTPS; no cross-subdomain domain is configured. Cookie signing uses the server secret. Session rows contain library-managed secrets and must remain restricted/encrypted at rest through database operations.

Protected routes validate through the backend on each navigation/request. The backend rejects expired/forged/revoked sessions and rechecks account status, verification and membership. Logout revokes the current session; password reset revokes all sessions in the same supported adapter transaction. Account suspension prevents new sessions and denies existing session access immediately; account suspension administration itself is not exposed here.

Frontend uses credentialed requests, never localStorage or JS-readable session tokens. Login/logout clear private query cache; server-side session fetch forwards only the current request cookie to a fixed server-configured URL. Responses are private/no-store. No request-scoped identity is kept in module-global state.

Login, registration, recovery and verification have explicitly enabled database-backed per-IP rate limits, including development. The application overwrites the internal client-IP header from the socket; forwarded client headers are not trusted. Deploy through a controlled edge with explicit abuse protection. As shipped, behind a proxy the limit sees the proxy address: do not accept arbitrary forwarded headers to improve granularity. Add an approved trusted-proxy strategy/account-aware abuse controls before a large public rollout.

Duplicate registration has a uniform response body, and invalid/unknown login and reset-request responses avoid account enumeration. Delivery/timing and distributed abuse still require operational monitoring. SMTP is awaited; failed delivery requires resend/recovery retry once service is restored. No mail outbox/retry worker was added in this milestone.

Authentication hooks append sanitized registration/login/logout/verification/reset events and outcomes to restricted platform audit storage. Raw library logging and telemetry are disabled. Request logs include only method/template/status/timing/request ID and safe error codes. Never log bodies, URLs with query strings, cookies, session/reset/verification tokens, password hashes, SMTP/database credentials or engineering inputs. Restrict proxy/access/email-provider logs accordingly as well.

## Platform administrator provisioning

No email allowlist, signup option, persona or organisation role confers platform privilege. A local operator with migration credentials can run:

```sh
npm run admin:provision --workspace=@faip/api -- <verified-user-uuid> INITIAL_SETUP
```

The tool requires local database/opt-in/development or test environment, verifies the explicit UUID is active/verified, creates a non-overwriting grant and an audit event in one transaction. Neither identity nor tenant runtime can create grants. Production provisioning requires a separately reviewed operator process; no production provisioning command is provided here.

Revocation is checked on every access request. Phase 6 explicitly authorises a reporting.read capability for its read-only control room. Privileged operational actions remain unavailable until MFA/step-up, dual approval and recovery policy are implemented and reviewed; privileged mutation controls are not enabled by the read-only reporting capability.

## Migration rollback and deployment

Migrations run only through the existing explicit local-only runner, never during startup. No prior migration is modified. Changes are additive and existing user IDs/FKs remain stable. Prefer rolling application code back while retaining identity tables and data; do not drop credentials/sessions to reverse a release. A destructive schema downgrade would require backup, export, separate review and explicit authorization; it is not automated. Future changes should be forward corrective migrations.

Before deployment: provision distinct DB logins, apply reviewed migrations through an approved deployment process, set a stable secret and public origin, configure HTTPS/proxy cookie forwarding and no-store caching, supply real TLS mail, restrict diagnostics, and verify end-to-end browser/session/recovery behavior. Production database migration/deployment and actual SMTP delivery were not performed by this work.

## Verification and limits

Tests cover retained Phase 3 isolation plus real restricted-role signup, credential hashing, verification, duplicate identities, login/failures, cookies, logout/expiry/suspension, reset expiry/single-use/session revocation, CSRF origins, role escalation, rate limiting, existing-user ID preservation and explicit operator grants/revocation. Frontend tests cover pending/error/success flows, protected-route rejection, no credential storage, recovery feedback and StrictMode reset-token handling. See the completion report for executed results.

Production MFA/admin operations, organisation creation/invitations, subscription/billing, full observability, retention and production rollout remain separate milestones. The landing design and engineering model have not been rewritten. No Phase 5 work is included.

## Phase 6 reporting boundary

[The read-only control room](phase6-completion.md) is now implemented with explicit grant/fresh-session checks and database-authorised reporting. This does not implement MFA, suspension, grant management or other privileged mutations. The prior Phase 4 completion report remains historical.

## Phase 6.1 current MFA behaviour

Better Auth two-factor endpoints support enrolment, TOTP/recovery verification, code rotation and revocation. `/security` manages the current account; `/two-factor` finishes sign-in or step-up. Both recent password-session and MFA evidence are required for admin reports; no remembered-device/email bypass is exposed. Revocation removes all sessions and password reset retains MFA. See [the detailed endpoint, role, recovery and production checklist](phase6-security-hardening.md).

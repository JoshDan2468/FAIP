# Phase 4 completion report

Completed: 1 November 2026. Branch: `codex/phase4-authentication`.

## 1. Authentication solution

Better Auth 1.7.14 with the supported Drizzle/PostgreSQL adapter. It provides maintained password hashing, signed HttpOnly cookie sessions, email verification and password recovery without custom authentication cryptography. Its user field mapping and database-generated IDs preserve existing FAIP user UUIDs and organisation relationships. Express uses the supported Web Request handler with bounded input and cookie/redirect response handling; TanStack Start validates sessions through a server function before protected routes load.

Auth0 was considered as a managed alternative. Better Auth fits the existing TypeScript/Drizzle stack and avoids a second identity mapping/provider dependency, while requiring FAIP to operate mail, patching and abuse controls. No blocking schema compatibility issue remains; the actual restricted-role integration tests pass.

## 2. Database changes

- Migration 0003 adds auth_accounts, auth_sessions, auth_verifications and auth_rate_limits using documented library fields; passwords are library hashes in auth_accounts, never in users.
- Existing users gain image/persona/email_verified compatibility fields. Migration 0004 backfills and synchronizes the boolean with existing email_verified_at so the original tenant policy checks still apply.
- UUIDs remain database-generated. Existing IDs and membership FKs are not replaced or duplicated; existing users can establish credentials through verified recovery without losing relationships.
- A separate platform_administrators grant table records explicit operator provisioning/revocation. Persona and organisation roles never confer platform privileges.
- A new non-owner faip_auth role handles only identity data and sanitized auth-audit insertion. It has no tenant-table privileges and cannot update account status or platform grants. The existing faip_runtime permissions and tenant policies remain intact. All ten tables ENABLE/FORCE RLS.
- Migrations are additive, reviewed locally and tested only on disposable PostgreSQL. Roll back application code while retaining identity data; no destructive downgrade/data deletion is automated. Production migration remains a separately reviewed operation.

## 3. Backend endpoints

Under `/api/auth`: POST `/sign-up/email`, `/sign-in/email`, `/sign-out`, `/send-verification-email`, `/request-password-reset`, `/reset-password`; GET `/verify-email` and `/reset-password/:token` callbacks. Other library account/profile/plugin endpoints are not exposed.

Existing `/api/v1/me`, `/me/memberships` and `/organisations/:organisationId` now validate real sessions while preserving current account/membership/RLS authorization. `/health/ready` checks both roles/storage when authentication is configured. GET `/api/v1/admin/access` checks an explicit non-revoked grant and a five-minute fresh session, returning an empty operational capabilities list. No admin operations or dashboard is enabled.

Local operator tools: `db:local-user -- --identity` creates a separate restricted identity login; `admin:provision -- <uuid> <reason-code>` requires verified identity, explicit local privileged credentials and opt-in, and records its grant/audit atomically. Neither application role can provision itself.

## 4. Frontend integration

- Existing signup/login visual components now call the real backend with validation, pending/error feedback and login redirect/cache clearing.
- `/app` and `/onboarding` require server-validated sessions, including on SSR/navigation. Logout revokes the session and clears private cache.
- `/forgot-password`, `/reset-password` and `/verify-email` provide recovery and verification feedback. Reset tokens are removed from the address bar and held only in component memory; StrictMode replay is tested.
- `/register-company` now creates a verified company-oriented identity, without inventing company membership, subscriptions or administrator grants. The old fake plan/workspace activation wizard was removed from this flow; workspace management remains Phase 5.
- The plaintext mock-auth module and demo-login button were removed. Remaining components import shared types or real signout. Legacy demo browser records are ignored and never migrated into real identities.
- Landing page design and engineering demonstration code were not rewritten. No tokens/passwords are stored in localStorage, and auth JSON responses omit session tokens.

## 5. Security controls

Verified email required, no automatic session at signup/verification, library password handling (12–128 characters), fixed 24-hour sessions without refresh/cookie cache, HttpOnly/host-only/SameSite=Lax cookies with Secure under HTTPS. Logout revokes current session; password reset consumes a one-hour token once and revokes all sessions in the supported database transaction. Expired, invalid, revoked and suspended identities are denied.

Exact trusted origins/JSON POST requirements supplement library CSRF/callback checks. Auth requests are bounded to 32 KiB including chunked bodies. Database-backed per-IP rate limits are explicitly enabled. Client-supplied IP/role headers are not trusted. Signup/reset responses avoid account enumeration, and unexpected auth failures are sanitized. Library telemetry/raw logging is disabled; durable restricted audit events contain safe action/outcome only. No raw passwords, hashes, cookies, tokens or credentials are logged.

Distinct identity and tenant database pools are checked for unsafe ownership/BYPASSRLS at startup. Runtime tenant context remains transaction-local with verified account/membership and cleanup after commit/rollback. Server session checks forward only the current request cookie to a fixed internal API URL; no cross-request user state. Staging/production require complete secure configuration, HTTPS same-origin routing and real TLS mail settings.

## 6. Tests actually executed

| Check                                                | Result                                                                                                            |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Clean npm ci                                         | Passed after stopping only a confirmed orphaned disposable-test PostgreSQL worker that held a Windows binary lock |
| API unit/config/HTTP/lifecycle suite                 | 25/25 passed                                                                                                      |
| Existing and new frontend component/route/auth tests | 11/11 passed                                                                                                      |
| Disposable PostgreSQL integration suite              | 32/32 passed, including the retained Phase 3 database/isolation tests                                             |
| API, shared-contract and frontend TypeScript checks  | Passed                                                                                                            |
| Root lint (API and frontend)                         | Passed, zero errors; eight existing frontend fast-refresh warnings                                                |
| API compiled build                                   | Passed as integration prerequisite; compiled listener/readiness is tested                                         |
| Frontend production build                            | Passed; existing Nitro code-splitting warning remains nonblocking                                                 |
| Drizzle schema generation check                      | No schema drift / nothing to migrate                                                                              |
| Formatting / Git diff whitespace checks              | Passed for changed files                                                                                          |
| Dependency audit                                     | Not clean: 20 findings, 18 moderate and two high; high findings remain in existing frontend Vite/Zod dependencies |

Total executed automated tests: **68 passed**. PostgreSQL integration uses fresh local clusters with separately authenticated restricted tenant/identity logins and safe test credentials. Mail is injected/captured in memory; no real external emails are sent. Tests exercise signup/duplicates, verification, correct/incorrect login, session persistence/logout/expiry/suspension, reset expiry/single-use/revocation, trusted origins, privilege escalation, rate limiting, existing-user UUID/membership preservation, operator grant/revocation and Secure cookie generation. Frontend tests cover pending/error/success redirects, protected-route denial, recovery feedback, no local credential storage and reset-token handling.

Tests found and resolved: Drizzle DEFAULT-column insert permissions, empty callback redirect bodies carrying JSON content type, and reset-token effect replay under React StrictMode. No passing result is inferred from a planned test.

## 7. Known limitations

- Production deployment/migrations, actual SMTP delivery and a full deployed-browser end-to-end flow were not performed. Local setup requires developer-provided credentials and PostgreSQL/Mailpit. Integration/component tests cover the implemented boundaries; they do not certify a future deployment.
- No operational administrator capabilities are enabled. MFA/step-up, dual approval and privileged recovery policy must precede real admin operations. The current grant/access check is identity preparation only.
- Rate limiting is database-backed per socket IP. Behind a proxy it sees the proxy address; approved trusted-proxy/account-aware abuse controls and edge protection are needed before a large public rollout. Arbitrary forwarded headers remain untrusted.
- SMTP is awaited without a durable outbox; failed delivery requires resend/retry. Production mail delivery/DNS, retention, monitoring and secret rotation runbooks need operational configuration.
- Existing dependency advisories and frontend lint/build warnings are recorded; no unrelated forced upgrades were applied.
- Full organisation creation/invitation management, subscriptions/payments, engineering persistence/model execution and admin dashboard remain out of scope.

## 8. Next recommended milestone and repository state

Review Phase 4 and configure the local authentication/email setup documented in [authentication.md](authentication.md). The next separately authorized milestone is company workspace and membership/invitation lifecycle, with owner invariants and independent tests. Phase 5 was not started.

All pre-existing uncommitted Phase 3 work and reports were preserved. No existing user data or local demo browser data was deleted, no production credentials/databases were used, and no commits or pushes were made. New source/configuration covers auth integration/mail, restricted schema/migrations, administrator preparation, frontend session/client/recovery routes and tests; README/architecture/contracts/development/database setup docs are updated. See Git status for the combined uncommitted Phase 3/4 changes rather than treating the entire diff as Phase 4 alone.

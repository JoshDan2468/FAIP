# Phase 6.1 — Security hardening and MFA

Completed locally: 2 November 2026 (Africa/Lagos). **No deployment or production-readiness certification.** Existing Phase 3–6, inference migration and model-owner review work is preserved. No subscriptions, payments, new model features, privileged administration operations, commit, push or branch switch was performed.

## Repository safety

The checkout remains `codex/phase5-organisations-rbac` with the pre-existing uncommitted work. Before changes, source, Git status (including ignored paths) and a binary tracked patch were saved at `C:\Users\DANIEL~1\AppData\Local\Temp\faip-before-phase61-AschLZ`. Ignored environments/artifacts were retained in place; model hashes are checked separately. No reset/discard/destructive Git operation was used.

Original and copied `.joblib` files are untracked and ignored under the original and inference model directories. The Python virtual environment/cache and generated build outputs remain ignored. Environment secret files are ignored; example templates remain trackable. No production credentials were used. Fixed `.example` QA identities/passwords occur only in test fixtures, which are not imported by the server entry point.

The original generated engineering PDFs/plots were untracked and potentially at risk of accidental inclusion. Added a narrow ignore for `apps/api/flowassurance_modelv2_1-main/reports/`; no report or model file was deleted. Never use force-add for these private artifacts. This review is not a guarantee that arbitrary binary files or historical Git objects contain no secrets; preserve protected artifact storage and review staged content before any future commit.

## Security changes

- Better Auth's maintained two-factor plugin now provides TOTP enrollment/verification, encrypted recovery-code generation/consumption and revocation. There is no custom OTP algorithm, secret encryption or recovery-code verifier.
- MFA proof is established server-side for a particular validated session, not inferred from a user flag, cookie payload, HTTP header or frontend state. Admin reporting requires both password-session freshness and MFA verification within five minutes.
- Administrative mutations remain unconditionally disabled. Adding MFA does not activate suspension, grants, billing, settings changes, impersonation or model operations.
- MFA management requires an active verified identity, fresh password sign-in and the current password. Recovery-code replacement and MFA revocation additionally require recent second-factor proof.
- Enrollment confirmation/verification invalidates other sessions. Recovery does likewise. Revocation invalidates every session. Password reset revokes sessions while retaining the MFA requirement; email recovery cannot remove the second factor.
- Readiness rejects runtime membership in identity/reporting/policy helper roles or direct credential/session/factor column privileges. Identity readiness rejects even partial organisation/membership column access. Existing FORCE RLS and tenant-role boundaries remain.
- Ownership-transfer freshness now rejects non-finite/future timestamps and requires recent MFA when the account uses MFA. Unenrolled organisation users retain the existing fresh-password transfer policy.
- Vite and frontend Zod high-severity findings were remediated with explicit version updates and regression checks. No `audit fix --force` or blanket dependency overrides remain.

## MFA architecture and database

Reviewed installed Better Auth **1.7.14** implementation and [official two-factor documentation](https://better-auth.com/docs/plugins/2fa). The plugin is configured with issuer FAIP, verified TOTP enrollment (no skip), five-minute sign-in challenges, encrypted recovery storage and no usable trusted-device lifetime. Email/SMS OTP methods, secret retrieval and recovery-code viewing endpoints are not exposed. Strict request bodies reject `trustDevice`, `disableSession`, arbitrary issuer and other unsupported fields.

Additive migrations:

- `0008_administrator_mfa.sql`: user two_factor_enabled flag, `auth_two_factors` (encrypted secret/recovery codes, enrollment status and library lockout fields) and `auth_mfa_sessions` (session FK, user FK, verified time, method). Session deletion cascades proof removal.
- `0009_mfa_security.sql`: ENABLE/FORCE RLS, restricted grants/policies, registration cannot insert an MFA-enabled identity, and the reporting guard independently verifies actual session expiry/creation, enrolled factor and proof freshness in PostgreSQL.

There are twelve tables and ten explicit migrations. Prior migrations are unchanged. The non-owner identity role owns no tables and handles library factor storage; tenant runtime cannot read factor ciphertext, create proof or read auth credentials/sessions. It can read only its current user/session's proof through RLS. The NOLOGIN reporting role has only the session/factor-status columns needed for its guard, never token/secret/recovery-code columns. No role has BYPASSRLS or a new general tenant override.

Successful library verification establishes proof and a sanitized `auth.mfa_verified`/`auth.mfa_recovered` audit record in one transaction. If proof/audit persistence fails, the API denies completion and no reporting proof commits; failed rollback destroys the connection. Library enrollment/revocation operations and the supplementary proof transaction are not claimed to be one global transaction: a partial failure may require a new setup/sign-in, but never grants admin access without proof. Failed attempts and lifecycle actions produce sanitized authentication events. Audits/logs omit codes, URI/secrets, recovery payloads, passwords and session tokens. Session tokens are stripped from JSON responses; cookies remain authoritative.

Known session actors are recorded on lifecycle events. Password acceptance that is still waiting for the second factor records `auth.mfa_challenge`, rather than being mislabelled as a completed `auth.login`.

Better Auth performs recovery-code compare-and-update and challenge consumption; concurrent use has a single winner. TOTP period/tolerance and verification remain library defaults. Successful TOTP checks may reuse a code within the library's accepted time window; this work does not claim a separate per-time-step replay ledger. Recovery codes and login challenges are single-use. Ten MFA requests per minute are limited through persistent library rate storage; sign-in challenges also have library attempt/account lockout controls. This does not replace edge abuse protection.

## User and API journey

New `/security` is server-protected and reads only the current identity's status. Setup accepts the current password, displays an authenticator manual-entry key and recovery codes, requires an offline-storage acknowledgement, and confirms TOTP before enabling the factor. Setup/recovery material exists only in component memory and is cleared on success/hide/navigation. It is not loader data or local/session storage. Backup-code entry is masked. There is no external QR/image service receiving the secret.

`/two-factor` completes a password sign-in challenge or verifies an existing sensitive session using TOTP/recovery. A challenge is not an authenticated session. Redirect destinations are fixed; there is no request-controlled return URL. Login detects the library's twoFactorRedirect response. Admin denied states link to setup/step-up. Account settings link from the existing workspace header.

| Endpoint | Rule |
| --- | --- |
| GET `/api/v1/security/mfa` | Current active verified session; own enabled/verifiedAt/platform-grant status only |
| POST `/api/auth/two-factor/enable` | Fresh session + current password; TOTP only; returns setup material once for that attempt |
| POST `/api/auth/two-factor/verify-totp` | Signed library challenge or current session + valid authenticator code; server proof only after success |
| POST `/api/auth/two-factor/verify-backup-code` | Signed challenge/current session + single-use recovery code; no password-reset MFA bypass |
| POST `/api/auth/two-factor/generate-backup-codes` | Current password + fresh password session + recent MFA; invalidates old codes |
| POST `/api/auth/two-factor/disable` | Same step-up requirements; library removes factor, all sessions invalidated |

All POSTs retain exact trusted Origin, JSON and 32 KiB bounds. Unlisted plugin routes remain 404. No-store handling and cookie security are preserved. Existing admin APIs now return mfaImplemented:true and mutationsEnabled:false and require current explicit UUID grant, active/verified account, fresh password session and recent session-bound MFA. Direct SQL reporting also checks this proof; API headers cannot establish it.

If both authenticator and recovery codes are lost, there is deliberately no self-service email/support bypass. A separately reviewed operator recovery procedure with identity proof, dual approval, audit and notifications is still required before production. Initial privileged provisioning should verify operator identity and MFA enrollment through an approved bootstrap process; the existing local-only UUID CLI is not a production provisioning tool.

## Dependency findings and remediation

Fresh audit: **20 package findings before (18 moderate, two high) → 18 moderate, zero high/critical after**. These are package-graph findings, not twenty independent vulnerabilities. Machine-readable before/after versions, paths, root advisories and suggested fixes are in [dependency evidence](phase6-security-dependency-audit.json).

Definitions used below:

- **V**: Vite launch-editor Windows argument/existence-check issues and custom-middleware/file-serving issues: GHSA-698v-4r3x-3vcv, GHSA-r825-w8mm-5pxw, GHSA-587h-7wmj-h5pm, GHSA-9jrq-w75r-8gcw, GHSA-rq7h-c2jc-7f22. Relevant to a running development server/editor integration; not dismissed merely because local QA binds loopback. Installed patched **8.3.5** within major 8.
- **Z**: [Zod constrained-collection memory exhaustion](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), affected <4.6.6, patched ≥4.6.6. Installed frontend **4.6.7** (from 3.25.76); API/contracts already use 4.6.7. The frontend's limited schema surface compiled and passed tests unchanged. This was an explicit reviewed major migration, not a forced audit fix.
- **M**: [minimatch globparts amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249), patched **11.0.1**, audit reports affected <11.0.1. Current lint tooling uses 3.1.5 and 10.2.6. Lint/config patterns can be attacker-influenced in untrusted repository/CI work; no normal FAIP HTTP handler invokes these glob operations. No compatible parent-chain replacement was applied. ESLint 3-era callable CommonJS minimatch API versus 11 exports, parent ranges and React Hooks' ESLint ≤9 peer support require a coordinated tooling migration, not a global override or audit-suggested downgrade.
- **E**: [esbuild development-server cross-origin request exposure](https://github.com/advisories/GHSA-67mh-4wv8-2f99), patched **0.25.0**, affected ≤0.24.2. Old 0.18.20 remains through deprecated loader tooling. Inspected core-utils calls transform/transformSync, not serve; current API/migration commands do not expose this esbuild server. Changing its declared ~0.18.20 dependency to another 0.x line is not assumed compatible; upstream loader replacement or tested isolation remains required. The API build/tsx path uses 0.28.2; drizzle-kit's direct modern esbuild is 0.25.12, so those do not repair the nested old copy.

In paths below, `web` means @faip/web and `api` @faip/api. **Dev** means lint/build dependency with no reviewed request-handler use. **Tool/peer** means requested as an API development tool but also included by npm's production graph through Better Auth's optional drizzle-kit peer. Propagated packages have no independent advisory in this audit; the listed root fix/risk applies to each row.

| Affected package (before version) | Representative dependency path | Severity/root | Type and reachability | Fix/status/compatibility |
| --- | --- | --- | --- | --- |
| vite 8.1.5 | web → vite | High/V | Dev; running dev middleware/editor surface | Fixed 8.3.5; clean install, tests and builds passed |
| zod 3.25.76 | web → zod | High/Z | Production frontend/SSR schemas; untrusted values can reach validation; exact vulnerable collection path not proven | Fixed 4.6.7; reviewed limited usage, no forced install |
| @esbuild-kit/core-utils 3.3.2 | api → drizzle-kit → esm-loader → core-utils → old esbuild | Moderate/E propagated | Tool/peer; transforms reviewed, no serve call | Unresolved; E patch requires loader-chain compatibility review |
| @esbuild-kit/esm-loader 2.6.5 | api → drizzle-kit → esm-loader | Moderate/E propagated | Tool/peer; config loading, not an API endpoint | Unresolved; deprecated parent chain, no safe range update selected |
| drizzle-kit 0.31.11 | api dev dependency; Better Auth optional peer | Moderate/E propagated | Tool/peer; explicit local CLI only in this app | Unresolved; audit downgrade to 0.18.1 is inappropriate for current schema tooling |
| esbuild 0.18.20 | core-utils → esbuild | Moderate/E | Tool/peer; vulnerable serve feature not invoked by reviewed commands | Unresolved; ≥0.25.0 outside parent ~0.18.20 range |
| minimatch 3.1.5 / 10.2.6 | eslint/config-array/eslintrc → minimatch; typescript-estree → minimatch | Moderate/M | Dev; filename/glob/config processing, CI untrusted-repo risk | Unresolved; ≥11.0.1 is a major parent dependency change |
| @eslint/config-array 0.21.2 | web/api → eslint → config-array → minimatch | Moderate/M propagated | Dev; configuration globs | Unresolved; resolve M through compatible parent release |
| @eslint/eslintrc 3.3.7 | web/api → eslint → eslintrc → minimatch | Moderate/M propagated | Dev; legacy/config pattern matching | Unresolved; resolve M, do not force v11 into callable-v3 users |
| eslint 9.39.5 | web/api → eslint → preceding packages | Moderate/M propagated | Dev; lint command | Unresolved; ESLint 10 migration conflicts with current Hooks plugin peer range |
| @eslint-community/eslint-utils 4.10.1 | eslint / typescript-eslint utils → eslint-utils → eslint | Moderate/M propagated | Dev; ESLint helpers/peer chain | Unresolved; no separate patch here, resolve M parent graph |
| @typescript-eslint/eslint-plugin 8.72.1 | web/api → typescript-eslint → plugin | Moderate/M propagated | Dev; lint rules | Unresolved; plugin/parser/ESLint versions must move together |
| @typescript-eslint/parser 8.72.1 | typescript-eslint → parser → typescript-estree | Moderate/M propagated | Dev; lint parsing/project globs | Unresolved; resolve M via compatible parser stack |
| @typescript-eslint/type-utils 8.72.1 | eslint-plugin → type-utils → estree/utils | Moderate/M propagated | Dev; lint/type helpers | Unresolved; coordinated stack, not independent patch |
| @typescript-eslint/typescript-estree 8.72.1 | parser → estree → minimatch 10 | Moderate/M propagated | Dev; project/glob processing | Unresolved; M ≥11.0.1 outside current ^10 range |
| @typescript-eslint/utils 8.72.1 | typescript-eslint/plugin → utils → estree/ESLint | Moderate/M propagated | Dev; rule helpers | Unresolved; resolve M parent graph |
| typescript-eslint 8.72.1 | web/api → typescript-eslint → preceding modules | Moderate/M propagated | Dev; lint facade | Unresolved; audit's suggested 8.14.0 downgrade is not remediation of the architecture |
| eslint-config-prettier 10.1.8 | web → eslint-config-prettier → eslint peer | Moderate/M propagated | Dev; lint configuration | Unresolved; no independent vulnerable implementation shown; do not downgrade to suggested 6.15.0 |
| eslint-plugin-prettier 5.5.7 | web → eslint-plugin-prettier → ESLint/config | Moderate/M propagated | Dev; lint formatting | Unresolved; parent graph, not suggested 2.7.0 downgrade |
| eslint-plugin-react-refresh 0.4.26 | web → react-refresh → ESLint peer | Moderate/M propagated | Dev; lint only | Unresolved; no automatic fix offered; migrate compatible tooling |

**Production-tree audit is not clean:** `npm audit --omit=dev` still reports four moderate nodes (drizzle-kit, esm-loader, core-utils, old esbuild) because Better Auth declares drizzle-kit an optional peer. Their presence is not hidden by calling everything development-only. Current server paths do not call the vulnerable development server, but production packaging must isolate unnecessary CLI/tooling modules or record an approved residual-risk decision. Do not run migration/development servers against production secrets or expose them publicly. The remaining fourteen findings are the lint/minimatch graph. Future audits can change; this report records the executed run, not a permanent guarantee.

The explicit Vite/Zod installation caused npm to lose nested Windows esbuild optional-binary entries, pairing JS 0.28.2 with binary 0.18.20. Restored the exact previously verified 26 platform optional entries in the updated lock and completed a fresh `npm ci`; backend build and tests then passed. No platform-specific direct manifest dependency was added, and no advisory was concealed through a mismatched override.

Additional minimatch reachability check: the advisory's v10 amplification description requires optimizationLevel≥2. The inspected typescript-estree call supplies only `{dot:true}`, while installed minimatch defaults to level 1; current ESLint files do not configure level 2. The exact vulnerable optimized path is therefore not established as reachable in this application's current tooling configuration. The audit still flags both older version lines, and no HTTP reachability or successful exploit is claimed. Treat untrusted CI/configuration changes as a separate risk, not as evidence that the advisory is fixed.

## Authentication, tenancy and production configuration review

Retained: 24-hour absolute Better Auth sessions, disabled cookie cache/session refresh, five-minute sensitive freshness, HttpOnly/SameSite=Lax cookies, Secure cookies for HTTPS, trusted same-origin callbacks, exact Origin checks on unsafe requests, hashed verification identifiers, verified-email login, one-hour single-use password reset and reset session revocation. Database-backed login/registration/reset/verification throttles remain. The app overwrites its trusted IP header from socket data, so client-supplied forwarding headers do not bypass rate limits.

Organisation creation/owner assignment and invitation acceptance remain atomic; invitations retain 32-byte random secrets, digest-only storage, intended verified-email checks, expiry/revocation/single-use and inviter authority rechecks. Last-owner protection and serialised role/ownership changes remain. Ownership transfer adds robust freshness/MFA checks. The actual regression suite retains wrong-email, expiry, replay, duplicate, concurrent acceptance/removal, cross-tenant and audit rollback cases.

Production configuration still refuses unconfigured auth, non-HTTPS public origins, mismatched public auth/web origins, placeholder auth secrets, identical identity/runtime connection strings and insecure/example-domain mail configuration. This is configuration validation, not verification of entropy, DNS ownership, TLS trust, mail deliverability or deployment isolation.

### Production-readiness checklist — deployment remains blocked

- [ ] Approve and apply migrations 0008/0009 through a backed-up, reviewed production process; rehearsal/restore verified. Local-only migration tooling is not a production deployment plan.
- [ ] Resolve or explicitly accept the 18 moderate package findings, including the four present in npm's production tree; isolate unnecessary loader/CLI tooling and plan the ESLint/minimatch migration.
- [ ] Provision independent non-owner/non-BYPASSRLS runtime and identity logins; run both readiness checks and inspect grants, function ownership, membership, schema CREATE and all twelve FORCE RLS tables.
- [ ] Store long random independent secrets in an approved secret manager. Protect/back up Better Auth's encryption/signing secret; casual rotation can make encrypted MFA/recovery material unreadable. Rehearse the library-supported rotation/recovery strategy before rotation.
- [ ] Confirm HTTPS public origin, host-only Secure/HttpOnly/SameSite cookies, approved same-origin proxy and no-store private responses; never cache auth/security/admin pages at a CDN.
- [ ] Define a trusted reverse-proxy client-IP scheme and distributed edge abuse controls. Current socket-IP policy cannot be bypassed with headers but can group all proxied users under one IP; admin reporting limits remain per-process. Do not enable broad trust-proxy without a reviewed network boundary.
- [ ] Synchronise clocks for TOTP. Verify operator MFA enrollment, private recovery-code storage, fresh step-up, revocation and controlled initial grant provisioning before admitting production operators.
- [ ] Approve lost-authenticator-plus-lost-codes recovery, identity checks, dual approval and notifications; no email-only bypass exists. No new privileged mutation may be enabled merely because MFA now works.
- [ ] Verify authenticated TLS SMTP, sender domain and real verification/reset delivery; test provider failure handling. Invitation mail still uses compensating revocation rather than a durable outbox.
- [ ] Require encrypted PostgreSQL/service transport or a specifically approved protected mesh, restricted firewalls and least-privilege credentials; environment URL validation alone is not transport assurance.
- [ ] Confirm log/access/proxy/mail-provider redaction of cookies, bodies, URLs containing auth tokens, OTPs, enrollment URIs and recovery codes; restrict immutable audit access, retention and incident alerting. Durable denied-admin alerts/production telemetry are not completed here.
- [ ] Review Cloudflare/Nitro target compatibility, graceful shutdown, backups/restore, monitoring, capacity, alerts and incident runbooks in an actual staging rehearsal. No deployment was performed.
- [ ] Keep the Python service private and unexposed; no browser token, model feature, assessment connection or commercial integration is activated. Existing model-owner engineering blockers remain.

## Verification actually executed

| Check | Result |
| --- | --- |
| Fresh dependency install | npm ci passed after optional-binary repair |
| API unit suite | **43 passed** |
| Frontend suite | **40 passed**, including seven MFA UI tests |
| Actual restricted PostgreSQL/Better Auth integration | **71 passed**, including fifteen new hardening/MFA tests |
| Total application/DB/frontend tests | **154 passed** |
| API/contracts/frontend TypeScript | Passed |
| Root API/web builds | Passed |
| Root lint | Zero errors, eight pre-existing React Refresh warnings |
| Drizzle generation | No schema drift after the new migrations |
| Full npm audit | 18 moderate, zero high/critical |
| Omit-dev npm audit | Four moderate, zero high/critical; optional peer tooling detailed above |

New integration coverage includes the complete HTTP journey: register, local captured-email verification, sign in, create two organisations, invite/accept a viewer, switch workspace, reject viewer writes/cross-tenant reads, explicit platform grant, reject password-only/forged-MFA access, enrollment password/CSRF/method validation, encrypted pending storage, TOTP confirmation/session rotation, MFA login challenge/replay/expiry, concurrent recovery consumption, stale proof and step-up, durable rate limits, reset preserving MFA, code rotation, suspension/freshness, unsafe database-role readiness, revocation and sign-out invalidation. Previous 56 tests were retained and updated only where the intentionally stronger admin MFA requirement changes expected results.

Live agent-browser QA used a fresh disposable local PostgreSQL/API/Vite fixture, real cookies, library-generated TOTP and a recovery code held only in test-process memory. Verified: password-only admin denied; manual-key setup and recovery acknowledgement; TOTP confirms enrollment; admin reporting opens; logout/password re-entry leads to MFA challenge; recovery-code sign-in opens a verified session; revocation signs out and protected admin redirects to login. Setup secrets/recovery codes were not printed or captured in screenshots. After verification, they were absent from the displayed page; localStorage was empty and the only sessionStorage key was TanStack scroll restoration. Mobile width was 390px with 390px document width; screenshot `phase61-security-mobile.png` is outside the repository in the current visualization directory. Browser and disposable servers were stopped and their test folder cleaned. No external different-provider design evaluation was available; direct visual QA and automated tests are the executed checks.

Nonfatal build/install warnings: dependency module-level use-client directives in Radix/UI libraries under the newer Vite/Rolldown build, existing lint warnings and upstream deprecations (including the old loader/lint stack). Builds/tests succeeded; warnings were not globally suppressed. No new model research or Python changes were made.

Final preservation checks: no prior source file is missing; all 118 files in the existing legacy inventory retain their hashes, the three original/copied artifact hashes match the existing manifest, and inference source/model-owner validation files are unchanged. No non-example environment file or model binary was eligible for normal Git inclusion in the inspected tracked/untracked set. Public built assets contained none of the checked server environment names (API_INTERNAL_URL, DATABASE_URL, BETTER_AUTH_SECRET, SMTP_PASSWORD, INFERENCE_SERVICE_TOKEN). Tracked whitespace checks passed. These checks do not replace a future staged-content/secret review.

## Remaining work

This milestone improves the platform but does not make it deploy-ready. Residual dependency findings, secure production operator/bootstrap and lost-factor recovery procedures, key rotation, proxy/distributed abuse controls, durable delivery/alerts and an actual staging/operational review remain blockers. The next recommended milestone is separately authorised remediation of these production blockers and a staging security rehearsal, before subscription/billing work. Privileged administrative mutations, subscriptions, payments and model activation remain outside this change.

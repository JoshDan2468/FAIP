# Phase 6 — Platform Administration Control Room

Completed locally: 1 November 2026. Existing checkout retained on `codex/phase5-organisations-rbac`; no branch switch, reset, commit, push or deployment. Before edits, existing tracked/untracked source and a binary Git patch/status were copied to `C:\Users\DANIEL~1\AppData\Local\Temp\faip-before-phase6-w4PvnC`. Ignored model artifacts/environments were left in place; inference migration and model-owner validation work are preserved. Phase 7 is not started.

## Delivered interface

The dedicated `/admin` route has server-side session and platform-reporting checks before rendering its navy/teal sidebar, header and breadcrumbs. Ordinary workspace navigation does not advertise administrative links. A platform operator uses the explicit URL; a normal or organisation-admin identity cannot obtain access by changing email, local state, role headers or URL parameters.

| Frontend route | Behaviour |
| --- | --- |
| `/admin` | Actual platform snapshot and recent organisation audit activity |
| `/admin/users` | Paginated directory; name/email/UUID search, account/verification filters, sort/order |
| `/admin/organisations` | Paginated directory; name/UUID search, lifecycle filter, sort/order, active member/owner summaries |
| `/admin/audit` | Paginated immutable events; exact action, scope and organisation UUID filters |
| `/admin/health` | Point-in-time API/database visibility and application version where available |
| `/admin/subscriptions` | Honest unavailable state; no ledger, revenue or billing failures invented |
| `/admin/usage` | No persisted assessment/prediction activity source; no counters invented |
| `/admin/model-operations` | No operational inference telemetry source connected; no model call or activation |
| `/admin/settings` | Read-only security status; changes remain unavailable |

SSR functions forward only the current request cookie to the fixed server-only API origin. Every backend request independently reauthorises. Loader data is private/no-store, with zero stale/cache retention configured for report routes. Filters are validated and encoded; no user-controlled service URL or browser-local statistics are used. Pending, error/retry and empty states are implemented. Mobile navigation collapses and wide tables scroll inside their own containers.

## API and authorisation

All endpoints are GET under `/api/v1/admin`:

- `/access`: current grant and fresh session, `{platformAdministrator:true,capabilities:["reporting.read"],mfaImplemented:false,mutationsEnabled:false}`.
- `/overview`: validated aggregate snapshot, rolling window and recent organisation activity.
- `/users`: safe user directory DTOs.
- `/organisations`: safe organisation directory DTOs.
- `/audit`: allowlisted audit event projection.
- `/health`: live database query, API responding, application version and unavailable monitoring counters.

The existing active/verified account and explicit non-revoked `platform_administrators` UUID grant mechanism is retained. A provider-validated session created within five minutes is required on **every** admin request. Missing, invalid and future freshness timestamps are denied. Session expiry/revocation/account suspension remain authoritative. Email and organisation roles never confer platform access.

Phase 6 explicitly adds read-only reporting authority to the previously empty capability set. **MFA is still unimplemented; all privileged mutations remain disabled.** Every POST/PATCH/DELETE under the admin prefix returns denial for an authorised operator, with `ADMIN_MFA_REQUIRED`. There are no suspension, grant-management, billing, settings-change, tenant-impersonation or model-operation endpoints/buttons. This reporting capability must not be interpreted as MFA approval or production activation of administrative changes. MFA enrollment/recovery/step-up and required approval workflows remain separate work.

Directory query parameters: `page` 1–10000 (default 1), `size` 1–50 (default 25), `q` at most 100 characters, bounded status, sort and direction; users also accept `verified=all|yes|no`. Audit accepts page/size, action, scope and optional organisation UUID. Unknown/invalid keys are rejected with 422. Searches use literal case-insensitive substring matching, not injected patterns/SQL. Directory sorts use static CASE expressions and UUID ties; audit sorts by time/UUID descending. Offset paging has bounded but increasing cost; no stable multi-request historical snapshot is promised. Reports inherit five-second SQL deadlines. Per-process operator throttling is 120 requests per minute, with bounded state; shared/gateway rate limiting is still required for multiple replicas.

## Database changes and RLS

Additive local migration `0007_platform_reporting.sql` creates no domain tables and changes no previous migration. Drizzle's journal gains entry 7 (eight migrations total). No production database was contacted. Existing user IDs, tenant policies, restricted logins and ENABLE/FORCE RLS on all ten tables remain intact.

`faip_reporting` is a separate NOLOGIN/NOINHERIT, non-superuser, NOBYPASSRLS function owner, with no table ownership, role creation, database creation or runtime/identity membership. It receives specific reporting-column SELECT grants/policies on users, organisations, memberships, platform grants and audit. It receives **no auth session/account/token/password privileges**, invitation digest access or tenant mutation privileges. Its sole write privilege is an RLS-constrained immutable `admin.report.read` audit receipt. Runtime/identity logins cannot SET ROLE to it.

Two fixed-search-path, public-schema-qualified SECURITY DEFINER functions use these narrow privileges:

- `faip_require_reporter()` independently checks the current transaction's user against active/verified account and current grant, plus the server-established freshness context. PUBLIC execution is revoked.
- `faip_admin_report(text,jsonb,uuid)` exposes only static overview/users/organisations/audit/health projections. It calls the guard and requires a correlation UUID; PUBLIC execution is revoked and only tenant runtime gets execution. The identity login cannot execute it.

The API establishes authenticated context transaction-locally, never from identity/tenant headers. Existing tenant SELECT policies are not amended to recognise platform grants. An operator can see the authorised platform directory while the normal tenant endpoint for an organisation without membership still returns 404. No `skipTenant` switch or BYPASSRLS role is introduced. The helper role cannot retain schema CREATE privilege.

Sensitive report reads append a receipt in the same transaction as the reporting query. Actor, action, timestamp and server-generated correlation are recorded; the report name is a bounded reason code. Filters, names/emails, raw engineering data and credentials are not copied into audit metadata. Failure to persist the receipt or parse its report rolls back and denies the response. The access/capability check itself is not a sensitive-data report and does not add a receipt. Denials have sanitized request logs; durable denied-access event storage/alerting is not claimed.

## Reporting definitions

Every snapshot/list includes database `asOf`. Counts are direct current-table counts, not browser state or estimates.

| Metric / field | Definition |
| --- | --- |
| Registered users | All persisted user rows, including active, suspended and disabled |
| Verified users | All user rows with non-null email_verified_at, regardless of account status |
| Organisations | All persisted organisation rows, all lifecycle statuses |
| Active organisations | Organisation status exactly active |
| Memberships | All membership rows, including invited/active/suspended/removed |
| Active memberships | Membership status exactly active; not a paid seat or guarantee of account/org activity |
| New registrations | User created_at in inclusive [asOf−720 hours, asOf], a rolling 30×24-hour UTC interval |
| Recent organisation activity | Up to ten organisation-scoped audit records in that interval, newest timestamp/UUID first; no engineering payloads |
| Directory memberCount | Active membership rows for the organisation |
| Directory ownerCount | Active owner membership rows; account suspension is not folded into this membership-status count |
| Owner summary | First active owner's display name by membership UUID; ownerCount identifies multiple owners; null if none |
| User lastActivityAt | Null; no uniformly reliable last-activity source was established. UI says not recorded reliably |
| Audit visibility | Event/action, scope, actor UUID if recorded, target type/UUID, organisation UUID, time and requestId if recorded. No metadata body or confidential inputs |
| API/database health | This authenticated API request responded and an authorised live DB report query succeeded. DB/auth failures fail closed; the UI shows unavailable/error, not cached healthy data |
| Application version | API package version embedded in built artifact; npm package version during supported npm dev invocation, otherwise unavailable |
| Recent error count | Null/unavailable; no trustworthy aggregated telemetry backend configured |

UTC labels and reporting windows are explicit. Each report is a new database snapshot; results may change while paging. Reading a report adds its own audit receipt after its selected snapshot, so that receipt appears in a subsequent audit read.

## Verification actually executed

| Check | Result |
| --- | --- |
| Existing plus new API unit tests | **42 passed** |
| Existing plus new frontend tests | **33 passed** (15 new control-room tests) |
| Real PostgreSQL integration tests | **56 passed** (46 retained plus 10 new reporting/security tests) |
| Total Node/frontend/database tests | **131 passed** |
| API, contracts, frontend TypeScript | Passed |
| Root API/web production builds | Passed |
| Root lint | Zero errors; eight existing frontend React Refresh warnings |

Integration tests use a disposable PostgreSQL cluster, real Better Auth cookie sessions and restricted runtime/identity logins. They verify every reporting endpoint's unauthenticated/ordinary/org-admin denial, grant/revocation, stale/suspended/unverified rejection, MFA mutation gating, aggregates versus privileged fixture truth, pagination/filter/sort/validation, empty data, safe user/audit projections, report receipt correlation/failure, role-assumption/identity execution denial and unchanged tenant isolation. Initial failures exposed invalid test fixture setup (active membership without acceptance time), expected 403 versus the existing provider's 401 account denial, and a random-byte string used instead of a standards-compliant UUID. Fixtures/assertions were corrected; the final suite passes without changing auth or weakening validation.

Live agent-browser QA used isolated local test accounts and the opt-in `serve-workspace-qa.ts --admin` fixture. Confirmed: logged-out `/admin` redirects to login; actual operator sign-in shows real 2-user/0-organisation database counts; user filtering yields an honest empty state; one-row paging shows different accounts; audit history contains report receipts; health and subscription empty states are accurate; mobile navigation opens/closes; logout works; an ordinary verified account sees only access unavailable at `/admin` without admin navigation or data. Backend integration separately tests non-empty organisation data and owner summaries.

Desktop and 390×844 mobile screenshots were inspected. Mobile document width equals viewport width (390 px); wide tables remain locally scrollable. Screenshots are saved outside the repo in the current visualization directory as `phase6-desktop.png`, `phase6-mobile.png`, `phase6-mobile-overview.png`. Browser/QA API/Vite/PostgreSQL stopped and its disposable folder cleaned after checks. Direct visual QA was completed; an external design evaluator from a different model provider was unavailable, so no such external review is claimed.

Final checks passed: Drizzle reported no schema drift; tracked whitespace checks passed (Git line-ending notices only); built public assets contained none of API_INTERNAL_URL, DATABASE_URL, BETTER_AUTH_SECRET, SMTP_PASSWORD or INFERENCE_SERVICE_TOKEN. Comparing against the pre-Phase-6 snapshot found no missing prior files and only the expected admin/build/journal/test/route-tree/contract-export/documentation edits. Original and copied model artifact hashes still match their existing manifest, and inference code/model-owner validation files were unchanged. No additional model research or model changes were performed.

## Files and local review

Backend: new migration 0007, shared `schemas/admin.ts`, expanded `modules/admin/routes.ts`, package-version build definition, reporting integration/unit tests and opt-in disposable QA grant flag. Frontend: admin layout/index/dynamic section routes, fixed-origin admin server functions, navigation map, report components, focused tests and generated route tree. Architecture, authentication, API, route/development and README documentation link this report; previous Phase 3/4/5 completion reports remain unchanged.

For normal local review, follow existing authentication/database setup, explicitly apply the reviewed local migration, provision a verified operator UUID using the existing local-only CLI, run API and web, sign in freshly and visit `/admin`. For isolated QA from `apps/api`, `node --import tsx src/tests/serve-workspace-qa.ts --admin` creates only a disposable fixture and prints its loopback frontend URL. The test-only opt-in grants its newly created verified QA owner; it is not imported by production server code. Enter `stop` in its interactive terminal to clean up. No production or ordinary-user grant is created automatically.

## Dependency security review

Fresh npm audit: **20 findings: 18 moderate, two high**. No forced fixes, major upgrades, suggested downgrades or lockfile changes were applied during Phase 6.

- **High: Vite 8.1.5**. Advisory set includes launch-editor Windows argument handling and Vite custom-middleware/file-serving issues. npm proposes Vite 8.3.5 within the major; review and test a targeted upgrade separately. See [Windows argument advisory](https://github.com/advisories/GHSA-698v-4r3x-3vcv), [cross-origin middleware advisory](https://github.com/advisories/GHSA-9jrq-w75r-8gcw), and audit IDs GHSA-r825-w8mm-5pxw, GHSA-587h-7wmj-h5pm, GHSA-rq7h-c2jc-7f22. These findings are not treated as resolved by local loopback QA.
- **High: frontend Zod 3.25.76**. [Oversized constrained-collection memory exhaustion](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) affects versions below 4.6.6; npm proposes 4.6.7, which is a frontend major migration. API/contracts already use 4.6.7, but that does not remove the frontend finding. New admin request filters are validated on the API and bounded; no claim that this eliminates the dependency advisory.
- **Moderate: esbuild ≤0.24.2**, through development migration tooling; [development-server request exposure](https://github.com/advisories/GHSA-67mh-4wv8-2f99).
- **Moderate: minimatch <11.0.1**, through lint/tooling; [globparts amplification denial of service](https://github.com/advisories/GHSA-g3hv-75wg-m249).
- The remaining moderate audit nodes are propagated dependency findings: @esbuild-kit/core-utils, @esbuild-kit/esm-loader, @eslint-community/eslint-utils, @eslint/config-array, @eslint/eslintrc, @typescript-eslint/eslint-plugin, @typescript-eslint/parser, @typescript-eslint/type-utils, @typescript-eslint/typescript-estree, @typescript-eslint/utils, drizzle-kit, eslint, eslint-config-prettier, eslint-plugin-prettier, eslint-plugin-react-refresh and typescript-eslint. Some automatic suggestions are disruptive downgrades; do not blindly apply them.

## Remaining work and next milestone

This is a locally verified read-only control room, not a claim of full production readiness. MFA/recovery/step-up, approval policies, more granular operator permissions, distributed rate limiting, monitoring/alerting, durable denied-access audits, query performance at production scale and dependency remediation remain outstanding. Existing SMTP/outbox limitations also remain. Provisioning grants outside local test/dev still requires a reviewed operational process. No application account mutation is enabled.

Subscriptions need an authoritative plan/entitlement/seat ledger, currency/state definitions, idempotent billing events and failure records before revenue or paid-seat reporting. Assessment/prediction usage needs admitted/succeeded/failed job records scoped to organisation and actor, correlation IDs, timestamps, actual duration/error category, approved model contract/code/artifact version and retention policy. Only then can latency/error/version monitoring be reported. No payment, prediction or inference call was added.

Recommended next milestone: separately approve dependency remediation and administrator MFA/step-up/recovery design before any privileged mutations or production rollout. Phase 7 has not begun. All model-owner validation blockers remain preserved.

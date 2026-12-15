# Phase 7B.1 — Paddle sandbox E2E verification

## Phase 7B.2 — current safety/readiness decision (2 November 2026)

This section supersedes the earlier proration implementation/readiness statements below. **GO for contained sandbox preparation; NO-GO for immediate paid seat increases, declaring provider E2E complete, production payments or predictions.** No real Paddle transactions or authenticated Paddle requests were executed in this phase.

### Verified provider findings

Reviewed current official [subscription update API](https://developer.paddle.com/api-reference/subscriptions/update-subscription/), [preview API](https://developer.paddle.com/api-reference/subscriptions/preview-subscription-update/), [proration semantics](https://developer.paddle.com/concepts/subscriptions/proration/) and [item/quantity changes](https://developer.paddle.com/build/subscriptions/add-remove-products-prices-addons/), plus the installed maintained SDK's `UpdateSubscriptionRequestBody`.

The update API calculates proration when executing an update. Preview is a separate non-mutating call; its output is not an amount commitment. No documented maximum monetary charge, binding quote identifier or approved-total compare-and-set parameter was found in the applicable update request or installed SDK. `on_payment_failure=prevent_change` prevents applying an unsuccessful change, not an unexpectedly high successful collection. A post-payment entitlement hold cannot prevent or undo a charge. Rate/charge-count limits are not monetary ceilings.

Also reviewed Paddle's [customer-portal upgrades/downgrades](https://developer.paddle.com/build/subscriptions/customer-portal-upgrades-downgrades/). It documents early-access product collections, quantity changes and immediate prorated upgrades, but does not establish an atomic FAIP-approved charge ceiling. Account eligibility, exact amount-confirmation guarantees and compatibility with FAIP's MFA and renewal-only decrease rules are unverified. It is **not** enabled or treated as a workaround. This is a bounded documentation finding, not a claim that no future/account-specific provider mechanism could ever exist.

### Implemented containment

- Frontend immediate-increase preview/confirmation has been removed. Increasing the quantity disables submission; a forged form submission also refuses before invoking callbacks. Checkout, scheduled reductions and cancellation retain their existing gates. Existing requested/funded/historical/scheduled capacity and effective-date labels remain.
- Owner-scoped API increase and increase-preview requests return `409 IMMEDIATE_SEAT_INCREASE_DISABLED`; a larger client ceiling cannot enable them. Identity, current MFA, organisation membership and owner checks run before the safety denial. Existing strict bodies reject invented status/price fields.
- Additive migration `0016_disable_immediate_increases.sql` rejects new SQL increase commands after the existing owner/current-session MFA checks, including idempotent replays. It preserves the previous migrations, financial apply function, RLS policies and restricted grants.
- The worker claims and retires **queued** legacy increases as `failed` with the same reason code and one `billing.increase_disabled` audit event, without calling even a permissive adapter. Its new helper is executable only by the restricted payment role, checks kind/state/current lease and cannot retire unrelated or ambiguous work.
- The real Paddle adapter rejects `kind=increase` before any network request. No new environment override enables it. The adapter has no remaining immediate-proration mutation branch.
- Accepted/submitting/unknown legacy amendments are never blindly resubmitted or declared uncharged. Already accepted historical financial evidence still reconciles under the existing consent ceiling, verified-collection and entitlement rules. Tests seed those historical orders using only the disposable DB owner; the customer API remains blocked. Previously verified refund reconciliation and full/partial current-period holds versus historical refunds are unchanged.

**Rollout requirement for the developer:** stop every old worker/API binary before applying migration 0016 and restarting reviewed code in the isolated sandbox. A new DB guard cannot prevent an already running old binary from submitting an external request. Review accepted/submitting/unknown increases against Paddle before any manual resolution. Do not reset their state, create replacement charges or switch providers to escape ambiguity.

### Safe alternative and scope

For the current sandbox, select the needed quantity in the **initial provider-hosted checkout**, with server-mapped recurring prices, minimum two seats and provider-authoritative payment verification. Keep existing active capacity fixed for increases during the paid period; existing renewal-only reductions remain available. Do not create parallel subscriptions or cancel/restart automatically to simulate an increase.

A future alternative is an explicitly consented **renewal-only quantity increase with no immediate collection**, retaining old capacity until verified renewal payment. This requires a separately approved design, disclosure of the next recurring quantity/price/tax, new scheduling constraints and tests; it is **not implemented** by relabelling the current reduction fields or simply choosing another proration mode. Re-enabling immediate increases requires documented provider binding-amount guarantees and genuine sandbox proof, or approval of another fully specified customer-authorised payment workflow. Do not rely on a frontend estimate or a second preview.

### Webhook, reconciliation and security checks

Re-inspected raw webhook mounting before JSON/browser-Origin middleware; maintained-SDK raw-byte HMAC verification and bounded five-second signed timestamp; event-ID/digest deduplication and conflict quarantine; leased durable processing; provider current-record reads; unique payment references and organisation-locked financial transitions. Duplicate/reordered events cannot activate from payloads or checkout redirects. Terminal provider states cannot activate initial collections; refunds remain recorded after pause/cancellation. Reconciliation still has bounded scans (200 transactions/agreement, 1000 recent checkout candidates), retry/quarantine limits and no full historical cursor. Actual Paddle retry/replay shapes remain unverified.

The disposable PostgreSQL tests verify ENABLE/FORCE RLS, cross-tenant denial, runtime financial-write/apply denial, restricted worker inability to read authentication secrets, new helper execute denial to runtime, real DB session-bound MFA checks and worker readiness. Platform-wide payment reads are explicitly authorised service-principal reads, not tenant-role bypass. Actual external database login privileges cannot be certified without the private connection. Server entitlements and model-validation denial are unchanged.

### Exact sandbox setup checklist — no secret values

Presence-only inspection again found none of the nine billing/Paddle variables configured in the process and no non-example root/API/web `.env` or `.env.local` files. Keep private values in the API process secret store or ignored `apps/api/.env.local`; never in Git, reports/chat or browser `VITE_*` variables. API `server.ts` loads that API-workspace file without overriding process values. Existing `apps/api/.env.example` remains the disabled template.

| API setting | Required mapping |
| --- | --- |
| `BILLING_ENABLED` | Keep false until all setup/readiness checks pass; true only in isolated non-production sandbox; production rejects true |
| `PADDLE_ENVIRONMENT` | Exactly `sandbox` |
| `PADDLE_API_URL` | Exactly `https://sandbox-api.paddle.com`; SDK separately pins sandbox |
| `PADDLE_API_KEY` | Real same-account sandbox key accepted as `pdl_sdbx_apikey_*`; API only, never browser-safe |
| `PADDLE_CLIENT_TOKEN` | Same-account `test_*` client token; API returns this browser-safe value only to the owner |
| `PADDLE_MONTHLY_PRICE_ID` | Distinct real active `pri_*`, USD 2000 minor units/seat, monthly frequency one |
| `PADDLE_ANNUAL_PRICE_ID` | Distinct real active `pri_*`, USD 20000 minor units/seat, annual frequency one |
| `PADDLE_WEBHOOK_SECRET` | Actual secret for the sandbox notification destination below; schema requires at least 32 characters; API only |
| `BILLING_DATABASE_URL` | Separate login to the same application DB, inheriting only the intended `faip_payments` helper authority; distinct from runtime/auth connections |

1. Privately supply those mappings and normal runtime/identity/Better Auth/email settings. API key needs the operations actually used: read prices, transactions, subscriptions and adjustments; create transactions; update/cancel subscriptions; create customer portal sessions. Grant no unrelated live or refund-creation authority. Prefixes alone do not prove account or permissions.
2. Prepare the existing Professional Team **sandbox fixtures**, not approved live prices: USD $20 monthly/$200 annually per seat, tax-exclusive/external, no discounts/trials/overrides, minimum two. Run startup catalog validation; confirm both price IDs/client token/key belong to the same sandbox account.
3. Configure sandbox default payment-link domain and browser-safe token for the actual local/staging checkout origin. Use a reachable HTTPS notification destination `POST <API public origin>/api/webhooks/paddle/sandbox`; preserve exact raw bytes and `Paddle-Signature`. Enable available transaction, subscription and adjustment lifecycle events (including completed payments, subscription changes/cancellation/pause/past-due and adjustment creation/update). Pair its exact signing secret; synchronise clocks for the five-second tolerance. A simulator is not proof of a genuine paid transaction.
4. Keep FAIP products out of early-access portal upgrade/product collections and confirm no external self-service quantity-increase path is offered by the test account. Recovery portal links remain for overdue payment recovery, not an approved upgrade workflow. If portal configuration cannot be verified, do not proceed to the corresponding provider journey.
5. Stop old workers/API processes; apply all **17 migrations** through the existing explicit migration procedure. Provision a distinct restricted billing login. For a fresh disposable/local database only, the existing opt-in `db:local-user -- --payments` uses private `LOCAL_PAYMENTS_PASSWORD` (at least 24 characters), `DATABASE_MIGRATION_URL` and `ALLOW_LOCAL_MIGRATIONS=true`; it refuses overwriting existing roles. Do not use owner credentials as billing credentials or grant BYPASSRLS. Check actual worker/runtime/auth readiness before starting.
6. Verify same-origin browser `/api/v1` routing, server-only web `API_INTERNAL_URL`, correct public `FRONTEND_ORIGIN`/`AUTH_BASE_URL`, and an active verified organisation owner with a fresh password session/current-session MFA (five minutes). Confirm no secrets are returned/logged and `BILLING_ENABLED=false` still fails closed when setup is incomplete.
7. Review outstanding legacy increases, then start only the new sandbox worker. Before purchasing, verify an increase is rejected at API/UI and no provider mutation occurs. Keep production and predictions disabled.
8. Execute genuine hosted two-seat monthly and annual success/decline/cancel journeys using documented sandbox instruments; capture sanitised provider/local IDs and before/after states. Then test authentic signed webhook retry/reordering, renewals/failures/recovery, scheduled reductions, cancellation, full/partial refunds, reconciliation, tenant/MFA denial and US/UK/Germany/Nigeria individual/business tax cases where supported. Immediate increase **rejection**, not successful charging, is the acceptance scenario for this version. Do not label mocks/simulations as provider E2E.

After privately preparing a **local** configuration and stopping old processes, the existing repository commands are `npm run db:migrate --workspace=@faip/api` and, only when provisioning a new local payment login, `npm run db:local-user --workspace=@faip/api -- --payments`. These commands were not run against an external/persistent database in this task; tests applied migrations only to disposable databases. Startup `npm run dev --workspace=@faip/api` performs configured role/catalog checks. Do not treat migration credentials as runtime configuration or start live endpoints.

### Actual verification and remaining blockers

| Check | Result |
| --- | --- |
| API unit/contracts/SDK | 55 passed; SDK transport mocked; immediate increases cause zero requests |
| Web | 66 passed; 18 focused billing UI tests, including disabled/forged increase submission |
| Disposable PostgreSQL/API | 103 passed; 17 migrations; controlled provider adapter |
| Unchanged Python regressions | 25 passed |
| Total automated | **249 passed**; increase tests updated for containment, not claimed as new provider capability |
| API/web TypeScript | Pass |
| Root lint/build | Pass; eight existing Fast Refresh warnings and existing build directive warnings |
| Dependency audits | 18 moderate overall/four moderate omit-dev; no high/critical; no dependency changes |
| Genuine Paddle provider E2E | **Zero executed**; external credentials/catalog/destination/login missing |

Executed `npm test`, API `test:integration`/`typecheck`, web `tsc --noEmit`, root `lint`/`build`, both npm audits and inference pytest. The initial integration attempt had two unrelated MFA access assertions fail; subsequent full runs passed with unchanged authentication/MFA code. This intermittency remains a test reliability observation, not a reason to weaken MFA. A new DB assertion was corrected to inspect Drizzle's wrapped PostgreSQL cause; lint formatting was corrected. Python retains its upstream Starlette/httpx warning.

Local browser smoke checks signed into a disposable fixture, created an organisation and opened billing at desktop and 390px mobile widths. Missing-credential checkout stayed disabled and mobile document width equalled viewport width. Local screenshots `phase7b2-local-desktop.png`/`phase7b2-local-mobile.png` show this disabled configuration, not a provider payment; active-account increase rejection is covered by component/API/DB regressions. Browser and disposable services were stopped. A different-provider design evaluator is unavailable; direct local inspection and component checks were used, without claiming independent design evaluation.

Existing source/model work was preserved; Git status and a temporary source-hash baseline were captured before changes. No prior migrations, RLS policy, authentication implementation, production flag or Python model was changed. No commit, push, deployment, provider account/catalog creation or payment occurred. Earlier audit/remediation sections below are retained as historical evidence.

**Exact next developer action:** privately configure a real matching Paddle sandbox catalog/key/client token/destination secret and the restricted billing DB login using the checklist, stop old workers, apply migration 0016 and pass startup readiness. Then perform the first genuine hosted two-seat sandbox checkout and retain sanitised transaction/event evidence. Keep immediate increases disabled. Missing credentials/account setup and genuine scenario evidence remain blockers to declaring Phase 7B E2E complete; documented atomic amount assurance or an approved alternative remains a separate blocker to re-enabling increases. Production advisory/security/business/model-owner gates remain unchanged.

## Remediation update — 2 November 2026

This update supersedes the historical audit findings/counts below. **NO-GO for declaring genuine Paddle E2E complete.** No real Paddle transaction was executed. Refund reconciliation and seat labelling are fixed locally; proration protection is strengthened but an atomic provider charge-cap guarantee remains unresolved.

### Refund reconciliation and entitlement policy

The worker now records verified money/refund facts even when an agreement is cancelled or paused. Transactional application prohibits those provider states from granting access, including an initial collection before local agreement binding. An unbound terminal agreement remains pending/unfunded with its financial evidence retained; agreement observation is deferred for review.

The maintained SDK adapter counts only approved matching transaction/USD adjustments, deduplicates adjustment references, rejects conflicting amounts and invalid aggregate totals, and ignores pending approvals. SQL retains monotonically increasing refunded totals. Identical/lower stale snapshots do not repeat financial-observation audits. Refund processing cannot clear cancellation or security holds.

**The existing documented sandbox policy is preserved**, rather than inventing a new revocation rule: see the lifecycle and limitations in `phase7b-sandbox-completion.md`. Full **and partial** refunds affecting the current funded period impose a conservative suspended review hold and deny paid engineering access. Refunds for a historical period do not revoke a separately funded later period. Cancellation is independent. No automatic seat arithmetic, mid-cycle refund, restoration, refund-creation endpoint or administrative override was added. Live partial-refund/access semantics still require product/finance approval.

Regressions cover current partial/full refunds, historical full refunds, cancelled/paused agreements, repeated/stale financial snapshots and initial terminal agreements. Existing collections remain recorded.

### Proration consent and charge exceptions

The owner's explicit confirmation stores an immutable USD integer minor-unit `maximum_charge_minor`, including tax. Immediately before mutation the worker obtains a new provider quote. A quote above the stored limit causes a typed **pre-mutation** rejection, with zero subscription-update requests. The operation becomes `failed` with `PRORATION_CONFIRMATION_REQUIRED`; the UI asks for a fresh preview and explicit confirmation. A new request UUID, current account version, owner authority and recent server-verified MFA are required. No automatic ceiling increase or blind retry occurs.

Financial application also checks a verified increase collection against persisted consent. Over-limit collections are retained as financial evidence, grant no additional seats, and hold the operation `unknown` with `PRORATION_LIMIT_EXCEEDED` and one `billing.proration_limit_exceeded` audit event. Prior funded capacity is retained. Organisation/operation locks make concurrent reconciliation idempotent. Further amendments are blocked while an accepted increase awaits verified funding. Exceptions require review; no automatic refund, second charge or operator override is introduced.

**Remaining blocker:** Paddle documents separate [preview](https://developer.paddle.com/api-reference/subscriptions/preview-subscription-update/) and [update](https://developer.paddle.com/api-reference/subscriptions/update-subscription/) calls. The inspected update API/SDK has no documented maximum-charge/quote-lock parameter and recalculates proration. Application checks and post-collection holds do **not** prove Paddle cannot charge above a preview, nor undo a collected charge. Do not certify a hard charge ceiling. Provider confirmation of an atomic guarantee, or approval/design of another payment-confirmation workflow, remains necessary. No undocumented payment protocol was invented.

SDK transport tests verify above-limit quotes cause zero mutation requests and explicit higher consent permits submission. DB/API tests cover renewed consent, no blind retry, overlapping-amendment denial and concurrent over-limit reconciliation. Genuine provider quote/update races remain unexecuted.

### Seat response and UI semantics

GET billing now exposes nullable ISO `agreement.changeAt` alongside `pendingSeats`, `paidUntil` and `seats`.

| Field/state | Meaning |
| --- | --- |
| `seats`, `paidUntil=null` | Requested checkout quantity, **unfunded** |
| `seats`, active/unexpired verified funding | Current funded capacity, distinct from occupied memberships |
| `seats`, historical/inactive funding | Last funded capacity; not proof of present entitlement |
| `pendingSeats` | Scheduled renewal capacity; never added to current capacity |
| `changeAt` | Recorded effective date for scheduled quantity; clears after verified renewal application |

The UI labels requested/current/last funded capacity separately and displays scheduled capacity and its UTC effective date. A missing date is shown honestly, never calculated in the browser. Five new frontend regressions cover these states and both proration messages. API tests assert pending quantity/date while current capacity remains unchanged, then verified renewal application. Server entitlement authority is unchanged.

### Implementation and verification

Git status was inspected before changes. Existing dirty/untracked work remains preserved. Changes are limited to the billing adapter/worker, shared Paddle contracts, billing component/tests, additive migration `0015_sandbox_reconciliation_guards.sql`, migration journal and documentation. Existing migration files, tenant RLS policies, authentication, MFA, restricted database roles, Python code/artifacts and production flags were not changed. A source-hash comparison against the earlier audit baseline confirms the intended change scope.

| Verification | Actual result |
| --- | --- |
| API unit/contracts/SDK | 55 passed, six files; provider transport mocked |
| Web | 66 passed, eight files; 18 Paddle UI tests |
| PostgreSQL/API integration | 103 passed; actual disposable restricted PostgreSQL, controlled provider adapter; 16 migrations |
| Python regression | 25 passed; unchanged model/artifacts |
| Total | **249 passed**, 13 more than the original 236 |
| Genuine Paddle E2E | **0 executed** |
| API/web TypeScript | Pass |
| Root lint | Zero errors; eight existing Fast Refresh warnings |
| Root builds | Pass; existing dependency module-directive warnings |
| Dependency audits | 18 moderate overall; four moderate omit-dev; zero high/critical; no dependency changes |

Commands: `npm test`, API `test:integration`, API `typecheck`, web `tsc --noEmit`, root `lint`/`build`, full/omit-dev `npm audit`, inference `.venv/Scripts/python.exe -m pytest`. Python retains one upstream Starlette/httpx deprecation warning. Local browser smoke checks are separate from provider evidence; paid/scheduled states are exercised by component and DB fixtures. A different-provider design evaluator is unavailable in this environment.

Local browser smoke: signed into a disposable fixture, created an organisation, opened billing at desktop and 390px mobile widths, and confirmed missing-credential checkout stays disabled. Mobile document width equalled viewport width (390px). Desktop/mobile screenshots are local QA artifacts named `phase7b1-local-desktop.png` and `phase7b1-local-mobile.png`; these show the disabled local state, not a Paddle checkout. Browser and disposable services were stopped afterward. Renewal regression also retains the original amendment transaction reference when provider custom data is inherited, preventing a renewal from being mistaken for the original capped charge on later reconciliation.

**Remaining acceptance blockers:** real sandbox credentials/catalog/destination/restricted deployment login and genuine scenario evidence; atomic provider proration-cap assurance; existing account-specific schema/lifecycle assumptions and operational limits in historical F4/F5; unresolved production advisories and live refund-policy approval. Configuration requirements and provider scenario ledger below still apply. Production payments/predictions remain disabled. Nothing committed, pushed or deployed.

## Historical audit baseline — before the remediation above

The following original audit is retained as historical evidence. Its 236-test counts, “no runtime fix” statements and F1–F3 descriptions describe the pre-remediation implementation, not the current result.

Review date: **2 November 2026 (Africa/Lagos)**.

**Recommendation: NO-GO for declaring Phase 7B provider E2E complete.** The existing 236 automated tests pass, but **zero genuine Paddle sandbox transactions or provider E2E scenarios were executed**. Actual credentials/catalog IDs, signing secret, notification destination and a configured billing database login are unavailable in the inspected environment. Additional reconciliation/UI gaps below also require attention before acceptance. Production payments and unvalidated predictions remain disabled.

## 1. Scope, repository and evidence

Read the Phase 7B architecture and completion report and inspected the actual provider adapter, routes, worker/server scheduling, environment validation, shared contracts, migrations 0012–0014 and existing tenant/security functions, entitlements, billing loaders/UI and tests. Relevant sources:

- `apps/api/src/modules/subscriptions/{provider,sandbox,service,routes}.ts`
- `apps/api/src/{app,server}.ts`, `config/env.ts`, database context/readiness/local provisioning
- `apps/api/migrations/{0012_blue_corsair,0013_paddle_sandbox_security,0014_spooky_ricochet}.sql`
- `packages/contracts/src/schemas/{billing,paddle}.ts`
- `apps/web/src/lib/billing.ts`, `components/app/SandboxBilling.tsx`, workspace billing route
- API Paddle unit tests, restricted PostgreSQL integration suite, frontend Paddle tests and inference regressions.

Git status was inspected before work. The existing branch is `codex/phase5-organisations-rbac`, with substantial pre-existing modified/untracked Phase 3–7B work and the pre-existing deletion of mock-auth.ts. Nothing was reset, staged, committed, pushed or deployed. A temporary source-hash baseline (`faip-7b1-review-6RsIvt`) supports the final preservation check. This verification phase changes only this report; no billing/auth/RLS/MFA/model implementation or migration was changed.

Credential inspection read **presence/names only**, never printed values. Checked the execution process and `.env`, `.env.local`, `apps/api/.env`, `apps/api/.env.local`, `apps/web/.env`, `apps/web/.env.local`. No such local non-example files were present and none of the nine billing/Paddle variables were set in the inspected process. This is not a claim that credentials do not exist elsewhere in the owner's account or secret manager.

## 2. Configuration audit and exact mapping

API workspace scripts run from `apps/api`. `server.ts` loads ignored `.env.local` without overriding existing process variables. Secret-bearing settings belong in the API process environment/secret manager or ignored `apps/api/.env.local`, **not frontend VITE variables, Git or this report**.

| Setting | Location/use | Required value or constraint | Current verification |
| --- | --- | --- | --- |
| BILLING_ENABLED | API only; constructs worker/integration and gates sandbox-derived entitlements | Default false; true only in isolated sandbox dev/staging; rejected in NODE_ENV=production | Absent, so default false |
| PADDLE_ENVIRONMENT | API only | Literal sandbox | Absent, default sandbox |
| PADDLE_API_URL | API only; validation guard | Literal https://sandbox-api.paddle.com; SDK independently uses Environment.sandbox | Absent, sandbox default |
| PADDLE_API_KEY | API only, SDK authentication | Actual sandbox key, accepted prefix pdl_sdbx_apikey_; never browser-safe | Missing; account/authenticity/permissions unverified |
| PADDLE_CLIENT_TOKEN | Stored in API configuration; returned only to owner billing UI for Paddle.js | Actual test_ token from same sandbox account | Missing; token/account relationship unverified |
| PADDLE_MONTHLY_PRICE_ID | API only, mapped to checkout month | Distinct actual pri_ ID, active USD 2000 minor units, month/frequency 1 | Missing; no catalog lookup performed |
| PADDLE_ANNUAL_PRICE_ID | API only, mapped to checkout year | Distinct actual pri_ ID, active USD 20000 minor units, year/frequency 1 | Missing; no catalog lookup performed |
| PADDLE_WEBHOOK_SECRET | API only, exact raw-body signature verifier | Actual sandbox notification-destination secret; at least 32 characters by schema | Missing; destination/secret pairing unverified |
| BILLING_DATABASE_URL | API worker/ingress only | Separate restricted login to same application database, inheriting faip_payments; different from runtime/auth URLs | Missing; actual intended login unverified |

Additional setup dependencies: normal runtime `DATABASE_URL`, separate `AUTH_DATABASE_URL`, Better Auth configuration, public `FRONTEND_ORIGIN`/`AUTH_BASE_URL`, and working same-origin web/API routing. `API_INTERNAL_URL` is a **server-only web** setting for loaders; browser mutations use same-origin `/api/v1`. The browser-safe Paddle token does not require introducing a VITE_PADDLE_API_KEY or copying any server secret into web configuration.

The catalog validator checks both configured prices at startup and before commands: exact USD sandbox amounts, approved interval/frequency, external tax mode, active status, no trial and no unit-price overrides. Application, shared schemas and SQL command constraints enforce **2–100000 integer seats**. The configured provider price minimum must allow two. The upper application bound is abuse protection, not an approved live commercial offering.

Paddle's price/client token must belong to the same sandbox account as its API key. A syntactically valid pri_ ID does not establish that relationship. Endpoint-secret pairing must be tested using an actual signed delivery; prefixes/length checks cannot prove it. None of these external mappings can currently be marked confirmed.

### Safe template (no credentials)

The existing `apps/api/.env.example` already contains a disabled sandbox template. Augment the owner's private local configuration; do not overwrite an existing file. The following is a **disabled fragment**, not a complete application configuration:

```dotenv
BILLING_ENABLED=false
PADDLE_ENVIRONMENT=sandbox
PADDLE_API_URL=https://sandbox-api.paddle.com
# Configure privately; deliberately no values here:
# PADDLE_API_KEY=
# PADDLE_CLIENT_TOKEN=
# PADDLE_MONTHLY_PRICE_ID=
# PADDLE_ANNUAL_PRICE_ID=
# PADDLE_WEBHOOK_SECRET=
# BILLING_DATABASE_URL=
```

Do not turn the flag on until all settings, catalog and database-role checks pass. Missing required settings with the flag true fail startup. No actual keys, fake catalog IDs or live fallback were installed by this verification.

## 3. Security/billing boundary verified independently

| Requirement | Evidence and limit |
| --- | --- |
| Restricted worker role | Fresh disposable PostgreSQL creates an independent faip_test_payments login inheriting faip_payments. Readiness tests pass; runtime cannot call financial apply/write tables; payments login cannot read session tokens. Actual external BILLING_DATABASE_URL is unavailable, so its deployment privileges are not certified |
| Tenant isolation | Runtime tenant SELECT policies use current active organisation authority; writes use owner checks and org locks. Existing RLS/RBAC/ownership tests and sandbox cross-tenant denial pass |
| Worker authority | Explicit platform-wide sandbox read policies and narrow helper-function execution are intentional. The worker is a trusted financial service principal, not a tenant user; DB JSON apply trusts that principal's verifier. Protecting that credential remains essential; this is not cryptographic payment verification inside PostgreSQL |
| MFA | Commands require fresh password/current-session MFA at API and SQL boundary; stale/missing DB proof is denied. Admin grant/MFA restrictions remain unchanged |
| Raw signatures | Webhook route precedes global JSON/browser-Origin middleware. Maintained SDK validates signed bytes; additional signed timestamp check accepts only a bounded five-second past/future window. Tampering, invalid, old and future signatures fail local tests |
| Replay/idempotency | Unique event ID, digest conflict quarantine, unique payment references, command idempotency/claiming and transactional state guards pass local tests. Same-window replay is deduped; stale timestamp replay rejected. Actual Paddle retry/manual replay shapes remain unverified |
| Event ordering | Worker reads current provider records instead of applying payload snapshots; old success cannot reopen cancelled coverage in local tests. Duplicate/conflicting, future-period and refund scenarios pass with controlled adapter evidence |
| Server pricing/seats | Real SDK with mocked HTTP constructs sandbox transaction using server-mapped price/quantity only. Strict requests reject client amount/status fields and fewer than two seats. SDK preview and charge amount are not browser authority |
| Activation | Verified completed collection, exact persisted transaction/order mapping, price/money/quantity/customer/agreement and funded dates required. Checkout callbacks only refresh. Controlled-adapter DB tests establish activation/revocation and prediction denial |
| Recovery | Local tests verify seven-day recovery bounds with no unfunded feature access; portal creation alone grants nothing; old expired agreements do not reactivate |
| Flag/live/model gates | Sandbox default false, production flag enablement rejected, live-shaped key/token/URL rejected, SDK hard-pinned sandbox; disabled flag denies sandbox entitlements. Predictions remain hard-denied in every tested status |

All four payment tables retain ENABLE/FORCE RLS. Runtime cannot assume billing/payment/auth/reporting helper authority under readiness checks. The 15 migrations replay successfully. This establishes the checked local boundaries, not a claim that an unprovided deployed database has identical grants.

## 4. Tests completed in this phase

| Category | Result | What was actually exercised |
| --- | --- | --- |
| API unit/contracts/SDK tests | **53 passed**, 6 files | Local request/configuration validation, SDK signature verification; Paddle SDK HTTP responses mocked |
| Web tests | **61 passed**, 8 files | Component/route contracts, fixture prices, owner controls, proration consent, MFA links, sandbox-only checkout IDs, recovery URL rejection; browser provider SDK mocked |
| PostgreSQL/API integration | **97 passed**, 1 file | Actual disposable PostgreSQL/restricted roles/transactions/RLS and API/auth flows; 18 sandbox cases use a controlled in-memory provider adapter |
| Python/inference regression | **25 passed** | Unchanged legacy artifacts/calculations and private integration contract regressions; not billing/provider E2E |
| **Total automated** | **236 passed** | Reconfirmed the prior report's count |
| **Genuine Paddle provider E2E** | **0 executed** | No actual provider checkout, transaction, renewal, adjustment, portal session or signed delivery |

Commands executed: `npm test`; `npm run test:integration --workspace=@faip/api`; inference `.venv/Scripts/python.exe -m pytest`; API typecheck; web `tsc --noEmit`; root lint/build; full and omit-dev npm audits. API/web TypeScript and builds pass. Lint has zero errors/eight existing Fast Refresh warnings. Build has existing dependency module-directive warnings. Python has one upstream Starlette/httpx deprecation warning.

Current audits: **18 moderate package findings overall, 4 moderate in omit-dev, zero high/critical**. Root advisories remain esbuild dev-server exposure through the optional loader/Drizzle chain and minimatch in lint tooling. No dependency update/force fix was performed. Production packaging and prior Phase 6.1 security dispositions remain unresolved.

A separate local mocked audit probe exercised a cancelled agreement with refunded payment evidence. It observed **zero financial apply calls**, reproducing finding F1 below. This manual probe is not another automated suite test, not a provider request and not E2E evidence. No new test/runtime source file was added.

## 5. Provider E2E scenario ledger

Every provider column below is **blocked/not executed**. Passing local equivalents must not be relabelled as real checkout success.

| Scenario | Independent evidence available | Actual provider evidence still required |
| --- | --- | --- |
| Monthly/annual two-seat checkout | SDK request/pinned catalog mock and DB pending-to-active tests | Real sandbox price fetch, hosted payment and completed transaction/reference |
| Failure/abandonment/cancellation | Controlled failed/unknown/cancelled checkout; no unfunded access | Decline/3DS/checkout-close and provider cancellation semantics |
| Signature/replay/duplicate | Maintained verifier with locally signed fixture; real SQL inbox/payment dedupe | Authentic destination secret and genuine delivery/retry/manual replay |
| Out-of-order events | Current-record adapter fixtures, old success/cancellation and conflict tests | Capture/redeliver actual provider events in altered order |
| Renewal success/failure/recovery | Local period advancement/cutoff/revocation/recovery and reconciliation | Genuine recurring invoice/collection, failure, portal update and recovery |
| Seat increase | Local funded amendment and consent tests; SDK implementation inspected | Real provider quote, max-charge handling, prevent_change failure and transaction/order metadata |
| Pending decrease | Local no-mid-period reduction plus verified renewal application | Actual do_not_bill update and next renewal amount/quantity, including intervening refund/reconciliation |
| Period-end cancellation | Local coverage retained then cancelled; old success cannot reopen | Provider effective date, scheduled-change state and invoice behaviour |
| Full/partial refunds | Controlled current-period refund hold; provider SDK reads adjustments | Create test adjustments in provider dashboard and observe actual async statuses/deliveries |
| Tax and buyers | Exact approved tax-exclusive USD fixture validation | US/UK/Germany/Nigeria, individual/business and tax-ID cases where supported |
| UI/reconciled access | Component tests show API fields, no callback activation; DB entitlement checks | Actual UI → API → Paddle → webhook → worker → DB → UI evidence and references |

No provider transaction/event IDs, screenshots or receipts are attached because none were generated. The phase did not launch a new real-provider browser journey.

## 6. Findings and unresolved risks

### F1 — Refund facts skipped after cancellation/pause (confirmed local audit)

`applyPayment()` in `apps/api/src/modules/subscriptions/sandbox.ts` returns after observing a cancelled/paused agreement **before** `faip_sandbox_apply()` records the verified payment/refunded amount. The local mocked probe reproduced this path. Access remains denied, but newly received refund facts for an already-cancelled/paused agreement can remain absent/stale in FAIP's financial evidence. Separate recording of verified money/adjustments from permission to grant access, and add cancelled/paused-refund regression tests before accepting refund reconciliation as complete. No runtime fix was made in this missing-credentials verification phase.

### F2 — Proration ceiling is checked before, not atomically with, provider mutation (code finding)

The adapter calls preview, checks `maximumChargeMinor`, then separately calls subscription update. No ceiling is passed to that update, and later financial application does not compare the verified increase payment to that consent ceiling. Do not claim a provider-enforced hard maximum from current tests. Validate provider quote/update guarantees and race/failure behaviour with real fixtures; add final verified-charge exception handling and regression coverage before accepting this guarantee. This review does not demonstrate an actual overcharge or invent a provider locking protocol.

### F3 — Pending requested seats labelled as paid (confirmed UI source finding)

`SandboxBilling.tsx` labels `agreement.seats` as “Paid seat capacity” for every agreement state. A pending account is created before payment and that field contains its requested quantity. Pending status/paid-through fields reduce ambiguity, but this label still overstates funding. Display requested seats until funding is verified and test that distinction before signing off accurate payment information.

### F4 — Account-specific schema/lifecycle assumptions still unverified

Prorated item/credit shapes, initial billing-period correlation, subscription-update custom-data propagation, scheduled decrease behaviour and manual replay delivery metadata are represented by mocks or source assumptions. Actual Paddle responses must validate them. Missing/mismatched evidence currently fails closed, which can deny paid sandbox access rather than prove interoperability. No account-level catalog/key/destination/permission pairing can be certified from prefixes alone.

### F5 — Known operational limits remain

Reconciliation scans are bounded to 200 transactions per agreement and 1000 recent transactions for unknown checkout lookup; no persistent historical cursor/full settlement reconciliation. Unknown amendments require review instead of blind resubmission. Cancelled/expired accounts lack a replacement-generation checkout flow. Raw card/payload storage is absent, but automated evidence-retention expiry, production telemetry/runbooks, rate/edge controls and approved operator exception resolution remain unfinished. Information reads can lag expiry jobs; paid-period entitlement bounds, not a displayed active label alone, govern access.

The audit did not weaken RLS/MFA or alter existing policies to bypass these gaps. Fixes and real sandbox acceptance should be completed without enabling live billing. Existing production security/advisory/model-owner blockers remain separate release gates.

## 7. Concise setup and acceptance checklist

1. **Securely supply sandbox configuration:** API key, browser-safe test token, two distinct matching price IDs, notification secret and restricted billing DB URL. Keep values in private API configuration; do not paste them into Git/report/chat.
2. **Prepare local database and owner:** apply reviewed migrations, provision the separate payment login using existing local-only `db:local-user -- --payments` opt-in procedure, verify readiness/grants, and use an active verified owner with fresh password and MFA. Do not overwrite existing roles/data.
3. **Prepare Paddle sandbox:** prices USD 2000/month and 20000/year per seat, external tax, no trials/discounts/overrides; configure sandbox default payment link/client token and relevant transaction/subscription/adjustment events to HTTPS `/api/webhooks/paddle/sandbox`, preserving raw bytes. Verify clock synchronization.
4. **Resolve/validate findings F1–F3 and capture actual fixtures for F4**, then enable BILLING_ENABLED only in isolated sandbox dev/staging. Use documented provider test instruments, never real cards/live keys.
5. **Execute and retain sanitized evidence for every scenario in section 5:** provider/local references, before/after subscription/entitlement/seat state, dedupe counts and audit receipts; no secrets/card data. Re-run regression checks after changes.

**GO:** continue isolated local remediation and prepare credentialed sandbox testing. **NO-GO:** declare Phase 7B provider E2E complete, certify real merchant/worker configuration, deploy or activate live payments/predictions. Completion requires the external setup, genuine successful provider evidence and resolution of the identified acceptance gaps. Stop here while those prerequisites are unavailable.

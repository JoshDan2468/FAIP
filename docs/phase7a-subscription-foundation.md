# Phase 7A — Subscription foundation

## Scope and preservation

Implemented the internal plan, subscription, seat and entitlement foundation. No gateway, charge, price, currency, invoice, payment history, customer-facing prediction, deployment or Git commit was introduced. Existing dirty Phase 3–6.1 and inference work was preserved on the existing branch. Before editing, a source snapshot, binary Git diff, status including ignored files and audit were saved under the local temporary directory `faip-before-phase7a-92gzfG`.

The previous 10 migrations remain unchanged; migrations 0010 and 0011 are additive. Existing organisations are not automatically subscribed or charged. Existing membership/workspace flows remain available when no subscription is configured. Legacy demo pricing interfaces are not the authoritative billing API; new validated contracts live in `packages/contracts/src/schemas/billing.ts`. The old demo plan-selection component remains outside the new authoritative `/plans` experience.

## Database and authority

| Table | Purpose |
| --- | --- |
| billing_plans | Configurable enabled catalog codes and names |
| billing_plan_versions | Immutable published versions, minimum/maximum seats; no prices |
| plan_entitlements | Versioned feature flags and optional monthly usage limits |
| organisation_subscriptions | One current subscription per organisation, plan/version, lifecycle, seat quantity, optimistic version |
| subscription_seat_allocations | One allocation per active membership, composite tenant foreign keys |
| subscription_usage_events | Internal future usage ledger, positive units, tenant/subscription foreign key, unique organisation/idempotency UUID |

All six tables have ENABLE and FORCE RLS. Runtime has catalog/tenant SELECT only, no direct subscription, allocation or usage DML. Identity privileges are unchanged. The new `faip_billing` function owner is a non-login, non-inheriting, non-table-owner role without BYPASSRLS; no application role may assume it. Migration rejects a pre-existing unsafe helper role. Narrow fixed-search-path functions authorise the current active verified owner and lock the organisation before changes. Readiness checks include all six tables and deny runtime billing-role membership or direct billing writes.

The snapshot function returns consistent counts in one SQL statement, including pending invitation counts for ordinary members without exposing invitation emails/tokens. Platform reporting has separate explicit policies and a separate static function owned by existing `faip_reporting`; it calls the existing database-backed fresh-session/MFA guard and writes a sanitized immutable report receipt. No new admin mutation is enabled.

Published versions/entitlements cannot be changed or deleted; add an unpublished version and entitlements through a reviewed migration, then publish it. No runtime catalog-administration endpoint exists. Enterprise terms and limits require a reviewed version, not browser-supplied entitlement overrides.

Billing customer, payment transaction and webhook tables were deliberately deferred: there is no approved provider or payment workflow to populate them safely.

## Plans and initial entitlement matrix

| Plan | Seats | Selection result | Workspace | Engineering assessments | Predictions |
| --- | --- | --- | --- | --- | --- |
| Free | Exactly 1 active member | free | Existing authorised member access | Disabled, conservative configured monthly limit 0 | Always denied |
| Professional Team | Minimum 2, additional seats configurable | pending_activation | Existing authorised member access | Catalog permission exists, pending status denies execution | Always denied |
| Enterprise | Minimum 1; reviewed versions can set other limits | pending_activation | Existing authorised member access | Catalog permission exists, pending status denies execution | Always denied |

No final evaluation quota or commercial operating limit was invented. Free starts with workspace evaluation only; product-approved engineering evaluation limits require a new version. Paid catalog permissions are declarations for future approval, not activated access. No price or currency is returned. The application ceiling of 100,000 seats is request/database abuse protection, not a commercial entitlement promise.

The central server-side service checks active verified identity, active organisation/member, role permission, lifecycle, plan feature and current UTC-calendar-month usage. Missing subscriptions deny engineering access. Viewer role cannot acquire assessment permission through a plan. Workspace reading preserves existing access regardless of commercial state. `predictions.execute` always returns `model_validation_required`, even for a privileged role and hypothetically active unlimited plan.

Usage events have no public insertion endpoint or runtime write privilege. Monthly usage is read from actual events, never fabricated. No assessment/model execution route is connected in this phase. A future approved feature must combine entitlement admission and idempotent usage recording atomically under the organisation lock before exposing a quota-consuming action; this phase does not claim an integrated quota-reservation workflow.

## Seat policy (confirmed by user)

Every active membership occupies one seat, including owner, admin, engineer and viewer. Account suspension alone does not remove an active membership or free capacity; membership suspension/removal does. Role changes do not change occupancy. Pending invitations reserve no seats. A removed membership reactivated by invitation acceptance must reacquire capacity. No separate endpoint releases a seat while its membership remains active.

At first configuration, all active memberships are allocated atomically. Membership INSERT/UPDATE/DELETE triggers maintain allocations thereafter. Organisation row locks serialize subscription capacity changes and invitation/member changes; triggers reject over-allocation and shrinking below active occupancy. Failed invitation acceptance rolls back both membership and invitation consumption, leaving the invitation pending and retryable after capacity increases. A configured Free workspace therefore cannot accept a second active member until its configuration changes.

Unconfigured legacy organisations have no purchased/configured capacity limit and no allocations; UI reports actual active members, null quantity/availability and zero allocations. This preserves prior onboarding without granting engineering entitlements. On cancellation/expiry/suspension, membership and allocation records remain; engineering access is denied by lifecycle. Seats describe capacity, not paid invoices or revenue.

## Lifecycle and future payment boundary

States: free, trialing, pending_activation, active, past_due, cancelled, expired, suspended. A database trigger enforces the transition graph, mirrored by the server lifecycle definition:

- free → pending_activation, cancelled, suspended, expired.
- pending_activation → free, trialing, active, cancelled, suspended, expired.
- trialing → active, past_due, cancelled, suspended, expired.
- active → past_due, cancelled, suspended, expired.
- past_due → active, cancelled, suspended, expired.
- suspended → active, free, pending_activation, cancelled, expired.
- cancelled/expired → free or pending_activation.

Free plan constraints prohibit paid/trial states. Public configuration accepts plan/version/seat quantity/expected version only. It derives free or pending_activation; browser status fields are rejected. Owners may configure absent/free/pending/cancelled/expired subscriptions and cancel free/pending configurations. Active/trial/past-due/suspended commercial amendments are refused pending a separately verified workflow. Optimistic versions prevent lost updates.

There is no payment-state field pretending a payment occurred. Payment lifecycle will be separate from subscription lifecycle. Future verified provider events will need authenticated signatures, durable unique event ingestion, reconciliation, idempotent audited transitions and verified agreement/currency/amount/period matching. A browser callback must never activate paid access. Active amendments, cancellation effective dates, trial eligibility, grace periods, refunds/proration and Enterprise contract approval require explicit policy before Phase 7B.

## API

All endpoints require an active verified authenticated account; organisation reads additionally require current active membership. Writes require trusted Origin/JSON, current owner authority, fresh password sign-in (five minutes) and fresh current-session MFA when MFA is enabled. Strict schemas reject unknown fields. Private responses use no-store. Database error details and secrets are not returned.

| Method/path (under /api/v1) | Result |
| --- | --- |
| GET /plans | Published enabled plan versions and entitlements; paymentsEnabled:false |
| GET /organisations/:organisationId/subscription | Current nullable subscription, seats, owner capability |
| GET /organisations/:organisationId/seats | Capacity, allocations, active count and pending invitation count |
| GET /organisations/:organisationId/entitlements | Server decisions, reason codes, usage; modelValidationApproved:false |
| POST /organisations/:organisationId/subscription/configure | Strict planVersionId, seatQuantity, expectedVersion (0 when absent) |
| POST /organisations/:organisationId/subscription/cancel | Strict expectedVersion; free/pending only |
| GET /admin/subscriptions?page=1&size=25 | MFA-protected paginated actual records, by-plan/status counts, allocated/available and unconfigured organisations |

Successful configurations/cancellations and membership seat allocation/releases create organisation audit events in the same transaction. Initial allocation is covered by subscription.configured. Rejected changes roll back; existing sanitized request logging records errors. No inference service or sensitive engineering data is queried by billing reports.

## Frontend

Authenticated `/plans`, workspace `/app/workspaces/:organisationId/billing`, workspace navigation and admin subscriptions report use actual validated API data. Owners see versioned configuration/cancel controls; other members get read-only information. Zero/no-subscription/error/loading states are explicit. Paid configuration says pending activation. Checkout is disabled and prices/payment history/revenue are absent. Existing FAIP components, navy/teal styling and responsive layout are preserved.

Browser QA used a disposable PostgreSQL/API/Vite fixture and actual cookies: sign in, create organisation, view unconfigured state, select Free, select Professional Team with two seats, observe pending activation, one allocated/one available, denied engineering/model access and disabled checkout. Mobile 390px viewport/document widths both measured 390px. Desktop/mobile screenshots are outside Git in the visualization directory (`phase7a-billing-desktop.png`, `phase7a-billing-mobile.png`, `phase7a-plans-desktop.png`). Browser and fixture were stopped. Frontend implementation used the frontend-design skill; different-provider design evaluation was unavailable, so direct visual QA and automated tests are the executed checks. Admin MFA/authorization and report contracts were exercised automatically, not a new manual MFA browser journey in this phase.

## Verification

- PostgreSQL integration: **79 passed**, disposable restricted-role cluster, 12 migrations and idempotent migration replay.
- API unit/contracts: **47 passed**.
- Web tests: **48 passed**, including eight billing UI tests.
- Python inference regression: **25 passed**; one upstream Starlette/httpx deprecation warning. No Python source/artifact/calculation changes.
- API and web TypeScript: passed (`npm run typecheck --workspace=@faip/api`; `npm exec --workspace=@faip/web -- tsc --noEmit`).
- Lint: passed, zero errors; eight existing web Fast Refresh warnings.
- Root production build: passed; existing dependency module-directive warnings remain.
- npm audit: **18 moderate, zero high/critical**, unchanged; no dependency/lockfile edits in this phase. Detailed paths/reachability/remediation constraints remain in the Phase 6.1 report and audit artifact.
- Git tracked whitespace check passed. The 21 captured inference/validation source files were byte-identical to the pre-phase snapshot; Python tests also verify original artifact/source hashes. Existing model binaries remain ignored; no secret or model artifact was added to staging.

New tests exercise minimum seats/Free selection, strict requests, all decision dimensions/model fail-closed, stale concurrent configurations, real simultaneous membership allocation, shrink/release, cross-tenant reads/writes, direct runtime DML denial, inactive paid changes, invalid state transitions, invitation capacity rollback/retry, member read-only permissions, admin grant/MFA denial/report validation and audit events. A duplicate static test invitation digest was replaced with a random fixture digest after colliding with an existing fixture; a schema-error expectation was corrected to the existing HTTP 422 convention. An initial existing MFA journey run transiently returned 403; subsequent complete integration runs passed without changing authentication implementation.

## Outstanding risks and decisions

Phase 6.1 production blockers remain: residual dependency advisories, secure production role/operator provisioning, lost-factor recovery/key rotation procedures, reverse-proxy/distributed abuse controls, email delivery and operational staging review. This foundation does not remove those blockers or make the platform deploy-ready.

Before payments: approve prices/currencies/taxes, Free evaluation quotas, seat charge/renewal rules for all roles and suspended accounts, Enterprise negotiation approval, trial/grace/cancellation semantics, verified commercial activation authority, payment provider, webhook security/replay/reconciliation, immutable financial retention and idempotent quota admission. Add protected production migrations/rollback rehearsals and staging concurrency/load checks. Review catalog additions through migrations; there is intentionally no public plan editor.

The next milestone requires separate authorisation and decisions for payment integration after outstanding security blockers are addressed. Phase 7B, live payments, privileged admin mutations and model activation were not begun.

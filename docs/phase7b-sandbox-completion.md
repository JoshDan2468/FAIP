# Phase 7B — Paddle sandbox billing implementation

Status: independently testable sandbox implementation complete; **real Paddle-account end-to-end verification remains outstanding**. No live billing, deployment, commit or push. No credentials were available or created.

## Approved configuration and isolation

Implemented the user's approved sandbox fixtures: Professional Team, USD 20/seat/month or USD 200/seat/year, minimum two seats, tax-exclusive. These are test fixtures, not live commercial prices. Trials, discounts, credits and Enterprise invoicing are excluded. Individuals/businesses and US/UK/Germany/Nigeria tax/checkout scenarios require actual account testing where supported; no tax rates or country acceptance results are invented.

`BILLING_ENABLED=false` is the default. Enabling requires complete valid sandbox configuration and a separate payment database login. `NODE_ENV=production` refuses billing enablement. Only `PADDLE_ENVIRONMENT=sandbox` and `PADDLE_API_URL=https://sandbox-api.paddle.com` are accepted. Live-shaped API keys/client tokens are rejected. The SDK is constructed with `Environment.sandbox`, not an arbitrary URL. No live fallback exists. Disabling the activation flag also denies engineering entitlements derived from existing sandbox accounts, even if their stored state is active.

Before changes, Git status/branch were inspected and a source/hash/diff snapshot saved in local temporary folder `faip-before-paddle-cazc3C`. Existing dirty Phase 3–7A/model work was preserved. Original migrations 0000–0011 and inference/model-owner files retain their pre-phase hashes. Work remains on the existing `codex/phase5-organisations-rbac` branch and nothing is staged.

## Implementation

### Provider boundary

- Maintained `@paddle/paddle-node-sdk` 3.10.0 on the API and `@paddle/paddle-js` 1.6.5 on the web.
- Provider-independent `BillingAdapter` covers catalog validation, checkout/amendment/cancellation, proration preview, signature verification, transaction/agreement/adjustment read-back, payment-method portal and reconciliation lookups.
- At startup and before commercial commands, fetch both configured prices and require active USD catalog prices, exact unit amounts 2000/20000 minor units, monthly/annual frequency one, tax mode external, no trial or geographic price overrides. Browser amount/price-ID/status overrides are rejected by strict API contracts.
- Checkout uses a server-created automatic transaction with the approved price and quantity, correlated to a local operation UUID. Paddle.js receives only the server transaction ID, sandbox environment and browser-safe test token. Browser checkout events only refresh status.
- Server-created transaction reference must match the persisted order before first activation. Browser-origin transactions cannot fulfil metadata-linked server orders; unknown checkout lookup requires API origin. Provider custom data is a correlation hint, not tenant authority.
- Provider totals, credits/discounts, mapped price snapshot, quantities, customer/agreement IDs, completed status, refund/dispute adjustments and funded dates are checked before SQL application. Amounts are bounded exact integer minor units. Net payout/fees are not substituted for gross invoice due.
- Renewals use provider-supplied periods. Initial invoices can omit `billing_period`: only a correlated subscription's first-billed/current-period dates close to the invoice's billed time may supply it. Later reads may reuse already verified stored dates for that same transaction. No month/year arithmetic or guessed coverage is used. Missing/ambiguous dates do not grant access.

### Database and roles

Additive migrations **0012–0014**, bringing the migration journal to 15 entries:

| Table | Purpose |
| --- | --- |
| sandbox_billing_accounts | Current managed agreement, committed capacity, funded/recovery bounds, scheduled decrease/cancellation and version |
| sandbox_billing_operations | Durable checkout/amendment/cancel commands, unique org/request key, state, provider reference, lease and approved proration ceiling |
| sandbox_billing_events | Authenticated event ID/digest/type/resource/time, durable retry/lease/quarantine state; no raw payload |
| sandbox_billing_transactions | Unique provider payment reference, org/agreement, exact USD totals/refunds, item/interval/coverage evidence |

These are a deliberately sandbox-specific subset of the broader architecture, not a production general ledger, complete invoicing system or multi-provider account model. Fixed approved prices are pinned in contracts/configuration and validated against Paddle instead of adding a live price editor. Provider-issued historical financial documents stay with Paddle; FAIP stores minimal verification facts/references.

All four tables have ENABLE/FORCE RLS and tenant relationships/FKs. Runtime receives tenant-scoped SELECT only; it cannot write payment facts or execute ingest/apply/worker functions. Raw inbox is not tenant-readable. `faip_payments` is a separate non-login/non-BYPASSRLS/non-owner service role. Its login may read the explicitly authorised sandbox reporting/work tables and invoke narrow fixed-search-path functions, but cannot directly update them or read auth sessions/membership tables. The existing restricted `faip_billing` function owner applies effects through explicit policies; runtime/auth cannot assume either helper role. Readiness checks reject combined/unsafe roles and missing FORCE RLS.

Owner commands are checked in API and database: active verified identity/org/membership, owner authority, fresh password session AND recent server-established current-session MFA/factor proof. A frontend MFA flag/header cannot satisfy the DB check. All billing changes require MFA, including users who have not enrolled yet (they are denied). Existing platform-admin grant/MFA/mutation restrictions are preserved.

Organisation locks serialize commands, membership changes and paid-capacity updates. Request UUID plus payload consistency gives command idempotency; a partial unique index blocks competing unresolved commands. The Phase 7A configuration function is guarded once a sandbox account exists, preventing a side path around managed capacity/state. A separate internal 7A helper is not executable by runtime. The Free-version NULL-limit CHECK defect identified in the architecture was fixed additively; seeded/business seat behaviour is unchanged. Drizzle generation reports no remaining schema drift.

### Webhooks, processing and partial failures

Exact `POST /api/webhooks/paddle/sandbox` is mounted before global JSON parsing/browser-Origin checks. It accepts bounded raw JSON bytes, uses the maintained SDK signature validator plus a bounded past/future timestamp check, and records only authenticated minimal event evidence. No cookie/Origin-based provider impersonation. Existing browser CSRF/Origin rules remain unchanged.

Inbox event ID is unique; same ID/different digest is quarantined. Signature/bytes/timestamp failures are rejected. Acknowledgement follows durable ingestion, not an in-memory queue. Workers lease events and fetch current provider-authoritative resources instead of trusting event snapshots. Duplicate/delayed/out-of-order delivery therefore re-evaluates current financial facts. Unique payment IDs, monotonic refund/state guards, paid-period bounds and organisation locks prevent duplicate activation or rollback to older funded capacity.

Financial facts, access/capacity and their audit changes commit in the SQL application transaction. Event completion is a subsequent checkpoint; a crash between them replays read-back/application idempotently rather than losing the event. This is exactly-once local financial effect protection, not a claim of exactly-once network delivery. Retry/backoff is bounded; repeated verification failure is quarantined after eight attempts.

External mutation commands are persisted before submission. Interrupted/timeout/error outcomes become **unknown**, never blindly resubmitted. An SDK call can complete after the local 15-second wait; reconciliation finds its API-created transaction and recovers that same reference rather than creating another charge. Unknown amendments remain blocked for review unless subsequent verified financial evidence resolves them. No automatic cross-provider retries.

The API process runs a non-overlapping worker tick every 15 seconds and reconciliation every 60 ticks (about 15 minutes, plus work duration). Provider reads occur outside SQL locks. Expired mutation leases become unknown; expired read-only event leases may be reclaimed. Reconciliation calls the same verification/application path and writes sanitized success/deferred receipts. Event/operation failures are visible through durable states/audits rather than fabricated success.

### Lifecycle, seats and recovery

- Initial paid activation requires verified completed collection, an exact mapped order/reference and usable current coverage. A created subscription, issued invoice or frontend redirect cannot activate access.
- Monthly/annual renewals extend coverage to the verified period end; duplicate payments/events do not add another month/year. Calendar-month usage limits remain calendar-month limits under annual billing.
- Seat increases require provider preview, explicit UI approval of subtotal/tax/maximum charge, and a persisted ceiling. Worker recalculates and refuses a higher charge without renewed consent; SDK amendments use immediate proration and `onPaymentFailure: prevent_change`. Capacity does not increase merely because a command/SDK call was accepted; verified funded transaction evidence is required.
- Decreases change provider renewal quantity with `do_not_bill`, preserving current paid FAIP capacity until verified renewal. FAIP records the target/effective bound and applies the lower capacity only to the new funded period. New member admission respects the scheduled lower ceiling; no member/owner is automatically removed. This is application-level access scheduling, not a claim that Paddle's generic scheduled_change supports arbitrary future item changes.
- Period-end cancellation is the default. Paid access remains to its coverage boundary, then is denied; provider cancellation cannot be undone by an old successful payment. Cancellation and refund are separate.
- A failed initial checkout stays unfunded; verified provider cancellation marks the unpaid command/account cancelled. Closing a browser checkout alone does not claim provider cancellation. Existing accepted checkout transactions can be resumed without creating a new charge.
- Renewal recovery lasts seven days from paid_until. Expired coverage denies paid features immediately, even before the sweep updates state; recovery does not create unfunded grace. Fresh-MFA owners can open a short-lived, exact-origin sandbox customer portal to update a payment method. Portal creation grants nothing; only subsequent verified coverage may restore access. After seven days, late funds do not resurrect the expired account automatically.
- Full/partial refunds and chargebacks are read from approved provider adjustments; original collections are retained and refunded value cannot regress. A refund affecting the current funded period puts that account on a conservative suspended hold, denying paid engineering access. Historical unrelated refunded periods do not revoke a later funded period. No operator refund-creation/override endpoint was enabled.
- Model prediction access stays hard-denied in every billing state. Billing activation is not model-owner approval.

### API and UI

All organisation paths below are under `/api/v1/organisations/:organisationId`:

| Endpoint | Behaviour |
| --- | --- |
| GET /billing | Tenant-scoped sandbox flag, approved fixture display, actual agreement/coverage/recovery/schedule and recent command/provider references |
| POST /billing/checkout | Strict interval/seats/expectedVersion/requestId, fresh owner MFA; durable command |
| POST /billing/preview | Provider-derived increase quote; fresh owner MFA |
| POST /billing/seats | Durable increase/decrease; increases include consent ceiling, never a client charge price |
| POST /billing/cancel | Durable period-end cancellation |
| POST /billing/recovery | MFA owner within seven-day past-due window; exact sandbox portal URL only |

Private responses are no-store. Members can read sanitized status; only owners receive the browser-safe sandbox token/control capability. Server keys, webhook secrets, portal URLs and raw payment details are not put in loader data/logs/storage. Portal URLs are returned only by the protected POST and validated against the exact HTTPS sandbox Paddle portal origin.

The existing billing route now displays a clearly identified **Sandbox only / Test billing** panel, fixture prices, MFA links, unavailable configuration state, bounded refresh, provider references, proration confirmation, recovery and protected controls. It never presents mock invoices/revenue or treats a browser callback as payment evidence. Cancelled/expired/unfunded/scheduled agreements show appropriate read-only states.

## Configuration needed for real sandbox E2E

No local non-example environment file or process billing variables were found. Independently testable work is complete; these external prerequisites were not fabricated:

1. A Paddle **sandbox** account, with Professional Team recurring catalog prices:
   - Monthly: USD minor amount `2000`, interval month/frequency 1, tax external.
   - Annual: USD minor amount `20000`, interval year/frequency 1, tax external.
   - No trials, discounts or geographic price overrides; app enforces minimum quantity 2.
2. Privately configure the following names in process environment or ignored `apps/api/.env.local` (never paste secrets into this report/Git):

| Variable | Requirement |
| --- | --- |
| BILLING_ENABLED | `true` only in isolated sandbox development/staging; default false |
| PADDLE_ENVIRONMENT | `sandbox` |
| PADDLE_API_URL | `https://sandbox-api.paddle.com` |
| PADDLE_API_KEY | Actual sandbox key (`pdl_sdbx_apikey_…`); least privilege for catalog reads, transaction create/read/list, subscription read/update/cancel, adjustment read/list, portal-session creation |
| PADDLE_CLIENT_TOKEN | Actual browser-safe `test_…` sandbox token |
| PADDLE_MONTHLY_PRICE_ID | Actual sandbox monthly `pri_…` matching the approved fixture |
| PADDLE_ANNUAL_PRICE_ID | Distinct actual annual `pri_…` matching the approved fixture |
| PADDLE_WEBHOOK_SECRET | Actual sandbox notification-destination signing secret |
| BILLING_DATABASE_URL | Independent restricted login inheriting only faip_payments in the same application DB |

3. Apply reviewed migrations to the intended local disposable/dev DB. Existing local-only provisioning supports `npm run db:local-user --workspace=@faip/api -- --payments` with explicit local migration opt-in and `LOCAL_PAYMENTS_PASSWORD`; it refuses to overwrite an existing login. This is not production provisioning.
4. Configure Paddle's sandbox notification destination to an HTTPS endpoint reaching `/api/webhooks/paddle/sandbox`, preserving raw bytes. Enable relevant transaction/subscription/adjustment events. Configure the sandbox checkout/default payment-link domain as Paddle requires. Tunnels/proxy/secret provisioning were not created automatically.
5. Enrol an actual FAIP owner in MFA and use a recent password/MFA session. Use Paddle's documented test instruments only.

Then run actual hosted success/decline/3DS/cancel flows, monthly/annual renewals, US/UK/Germany/Nigeria individual/business tax cases where supported, proration/failure prevention, no-bill renewal decreases, portal recovery, full/partial adjustment delivery, retry/reordering and reconciliation. Confirm first-invoice period evidence and portal/cancellation semantics using real sandbox responses. These account-level scenarios **have not been executed**, and mocks do not prove them.

Provider references used during implementation: [sandbox isolation](https://developer.paddle.com/sdks/sandbox/), [subscription update/proration and payment-failure controls](https://developer.paddle.com/api-reference/subscriptions/update-subscription/), [transaction periods](https://developer.paddle.com/api-reference/transactions/get-transaction/), and [sandbox portal links](https://developer.paddle.com/changelog/2025/subscription-management-links-customer-portal/). These document provider behaviour; they are not evidence of FAIP account approval.

## Verification actually executed

| Check | Result |
| --- | --- |
| API unit/contracts/SDK | **53 passed**, including six Paddle isolation/signature/catalog/SDK-request/evidence tests |
| Restricted PostgreSQL + API integration | **97 passed**, including 18 new sandbox boundary/lifecycle/concurrency cases; 15 migrations replay idempotently |
| Web | **61 passed**, including 13 Paddle UI tests |
| Unchanged Python inference regression | **25 passed**, one upstream Starlette/httpx deprecation warning |
| Total | **236 tests passed** |
| API and web TypeScript | Passed |
| Root lint | Zero errors, eight existing Fast Refresh warnings |
| API/web production builds | Passed; existing dependency use-client directive warnings |
| Drizzle generation | No schema drift |
| Dependency audit | 18 moderate overall, 4 moderate omit-dev; zero high/critical |

SDK HTTP tests mock transport while executing the maintained SDK; DB tests use a separate restricted payments login and a controlled provider adapter. They test authoritative verification/application, not a real Paddle purchase. Cases include exact raw signatures/changed bytes/stale/future stamps, live-key/endpoint rejection, missing configuration, strict inputs, real DB MFA proof expiry, tenant denial, direct financial-write denial, concurrent idempotent command claiming, activation/model gate, duplicate/conflicting events, failed/unknown/cancelled checkout, recovered same checkout reference, funded seat increases, scheduled decreases applied on verified renewal, cancellation/out-of-order old success, full/partial refunds, expired coverage/recovery cutoff and disabled-flag entitlement denial.

Browser QA used a disposable actual PostgreSQL/API/web fixture: sign in, create org, read the real disabled-configuration panel and test prices, disabled checkout, MFA links and desktop/mobile rendering. Mobile viewport and document width both measured 390px. No actual provider checkout was attempted. Browser/server fixture stopped. Screenshots are outside Git: `phase7b-sandbox-desktop.png`, `phase7b-sandbox-mobile.png` in the visualization directory. Frontend-design implementation was delegated; no different-provider evaluator was available, so direct browser/visual checks and automated tests are the executed evaluation.

SDK installation reproduced the known Windows esbuild optional-binary mismatch. Restored the 26 verified 0.28.2 nested platform entries from the pre-phase lock, then `npm ci` succeeded; subsequent tests/builds passed. No forced audit fix or global incompatible override. The four production-graph findings remain the old esbuild/loader/Drizzle optional-peer chain; fourteen further overall findings remain lint/minimatch propagation. Their prior reachability/mitigation assessment remains in the Phase 6.1 report. No newly demonstrated payment HTTP exploit is claimed, and the production graph is not declared clean.

## Remaining risks and production blockers

- Real sandbox account E2E and provider eligibility/catalog/webhook/payout confirmation remain outstanding.
- This intentionally does not provide live prices, a live environment switch, Enterprise terms, trials, discounts, refund-creation powers, general admin mutation or unvalidated prediction access.
- Cancelled/expired sandbox accounts are retained and do not offer a replacement checkout. A reviewed agreement-generation/history and re-enrolment workflow is required before supporting restart/migration; do not delete records to bypass it.
- Ambiguous amendments are not charged again automatically. Provider failure/reconciliation evidence and an approved operator process are required to resolve exceptions. Quarantine/manual holds have no new privileged UI bypass.
- Reconciliation scans at most 200 transactions per agreement and 1,000 recent account transactions for unknown checkout lookup. Persistent cursors, comprehensive historical settlement reconciliation and production-scale scheduling/telemetry remain future work. Webhooks for a specific historical adjustment still trigger targeted verification.
- Partial current-period refunds conservatively suspend paid access pending review; no automatically prorated feature restoration or customer refund policy is inferred. Finance/product must approve live refund/access semantics.
- Evidence retention is minimal in fields (no raw card/payload/PII), but automated expiry/deletion periods and lawful financial archival policy are not implemented without an approved duration. Provider references/audit/facts are retained.
- The sandbox does not implement atomic assessment usage admission because no execution workflow is connected. Future engineering execution must enforce coverage/role/usage atomically; informational entitlement reads are not an execution permit.
- Remaining dependency, proxy/abuse controls, production role provisioning, key rotation/MFA recovery, mail delivery, backups/restore, alerts/on-call and staging security blockers from Phase 6.1 remain. Hosted checkout is not a PCI/compliance certification.

No commit, push, deployment, real charge, provider credential creation or production billing activation occurred. Original Python artifacts/calculations and model-owner validation were not changed. Live payment enablement requires a separately approved implementation and release review; this sandbox cannot silently fall back to it.

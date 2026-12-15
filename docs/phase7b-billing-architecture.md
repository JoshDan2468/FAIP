# Phase 7B — International billing architecture and provider selection

Status: **proposed architecture; integration and payments await approval**. Reviewed 2 November 2026.

Provider facts below are from public first-party documentation checked during this review, not an approved FAIP merchant account. Provider processing fees are not FAIP prices. Product prices/currencies remain undecided. No account was opened, checkout created, or authenticated payment-provider API called.

## 1. Recommendation

**Recommend Paddle Billing as primary, conditional on approval of FAIP's Nigerian entity, engineering-software product and payout arrangement. Recommend Paystack as the Nigeria-based processor fallback, conditional on international recurring-payment approval and an approved tax/operations plan.** This is architectural judgement: integrated SaaS subscriptions and a merchant-of-record (MoR) arrangement can reduce international transaction-tax administration. Processing fees alone omit tax, dunning, reconciliation and support costs.

Paddle serves software businesses except listed unsupported supplier jurisdictions; Nigeria is not on that list. This supports considering an application, **not guaranteed merchant acceptance**. Obtain explicit classification of FAIP as software; subscriptions must not imply approval of unvalidated predictions or separately delivered engineering consultancy. [Supplier-country policy](https://www.paddle.com/help/start/account-verification/which-countries-are-supported-by-paddle), [acceptable-use guidance](https://www.paddle.com/help/start/intro-to-paddle/what-am-i-not-allowed-to-sell-on-paddle).

Paystack offers a local merchant route, but its agreement assigns assessment, collection, reporting and remittance of business sales taxes to the merchant. Switching from Paddle to Paystack changes the legal seller/tax model, not just an API key. [Paystack merchant agreement](https://paystack.com/terms?localeUpdate=true).

If retaining an MoR is mandatory, **Lemon Squeezy is the alternate MoR candidate**, subject to separate approval. Flutterwave is another processor candidate, without a demonstrated initial FAIP subscription advantage over Paystack. Direct Stripe is not the default for the existing Nigerian entity: Nigeria is listed as an extended-network market linking to Paystack. A genuinely eligible supported-country entity/account requires a separate business decision; extended network is not proof of native Stripe Billing access. [Stripe availability](https://stripe.com/global).

Fallback means approved new subscriptions or a planned migration. Never reroute an ambiguous charge automatically to another provider. Recurring mandates/tokens, consent, invoices and refund liability are not presumed portable.

## 2. Audit of actual Phase 7A

Reviewed the completion report, subscription routes/service, database schema/context/readiness, journal and migrations 0010/0011, billing contracts, subscription unit/PostgreSQL tests, admin guards/reporting and UI server boundary. Architecture, authentication, organisation and Phase 6.1 reports were consulted. Principal paths:

- `apps/api/src/modules/subscriptions/{routes,service}.ts`
- `apps/api/src/database/{schema,context,client}.ts`
- `apps/api/migrations/{0010_quiet_scream,0011_subscription_security}.sql`
- `packages/contracts/src/schemas/billing.ts`
- `apps/api/src/tests/{subscriptions.test,database.integration.test}.ts`
- `apps/api/src/modules/admin/routes.ts`, `apps/api/src/app.ts`
- `apps/web/src/lib/billing.ts`, workspace billing route/components.

| Area | Verified implementation | Integration implication |
| --- | --- | --- |
| Catalog | Three codes; immutable published plan versions/features; no amount/currency/interval | Add immutable commercial price versions separately |
| Subscription | One current row per org, plan/version/status/seats/optimistic version | Missing billing anchor, paid-through, grace, provider agreement and renewal history |
| Lifecycle | free, trialing, pending_activation, active, past_due, cancelled, expired, suspended; SQL guard and TS graph | A legal transition is not payment evidence |
| Seats | Every active membership counts, all roles; pending invites reserve none; membership removal/suspension releases | Preserve confirmed occupancy; distinguish paid from requested/scheduled capacity |
| Concurrency | Org locks, membership allocation triggers, tenant composite FKs; shrink below occupancy rejected | Reuse lock order for paid-capacity and scheduled changes |
| Existing orgs | No automatic subscription, workspace/team accessible without purchased cap | Never infer purchased seats or charge without consent |
| Entitlements | Active verified identity/member/org, role, plan/status/usage checks; Free assessment disabled; prediction hard denial | Monetary approval cannot clear model-owner gate |
| Usage | UTC calendar-month sum, no runtime usage insertion or integrated consumption | Annual billing does not imply annual quota; atomic admission remains future work |
| Public changes | Owner, fresh identity, MFA if enabled; strict body; derives free/pending only; active paid changes refused | Replace with explicit orders, never arbitrary status writes |
| DB | Six ENABLE/FORCE RLS tables; runtime read-only; non-login restricted faip_billing helper owner | Future worker needs narrow service authority, not runtime UPDATE/BYPASSRLS |
| Admin | Explicit grant, fresh password/MFA, static audited reports; mutations disabled | Reporting permission never grants refunds/overrides |
| Payment storage | No customers/payments/invoices/inbox/outbox/reconciliation | Proposed entities below are not implemented |
| HTTP | Global JSON parser precedes /api/v1; unsafe API requires frontend Origin | Exact raw webhook route must precede parsing/browser-Origin policy; preserve global controls |
| Audit | User actor required by helper/billing policy; metadata allowlist only requestId/outcome/reasonCode | Add truthful service attribution/evidence links; do not fake owner sessions or store payloads in metadata |

Additional findings to address in separately approved additive migrations/tests:

1. Entitlement reads span READ COMMITTED statements with no paid-period bound. Future feature admission must bind subscription generation/version, valid coverage, holds, allocation and quota reservation in one transaction. A fetched frontend decision cannot authorise execution.
2. `billing_version_limits` CHECK permits NULL Free maximum because SQL CHECK accepts UNKNOWN. Seeded Free is correctly 1; the separate subscription CHECK still enforces one seat. Tighten the version constraint and add a regression test. No migration was modified here.
3. One current row is not financial history. Preserve prior agreements, invoices, attempts and adjustments separately. Existing suspended → active graph permission must not let monetary events clear a security/operator hold.

## 3. Provider comparison

### Merchant fit and capabilities

| Candidate | Publicly verified | Account-level confirmation needed |
| --- | --- | --- |
| **Paddle — primary** | Software MoR, recurring billing; cards with bank-required 3DS2; multiple payment currencies including USD/EUR/GBP, with distinct balance/payout currencies. [Cards](https://developer.paddle.com/concepts/payment-methods/card/), [currencies](https://developer.paddle.com/concepts/sell/supported-currencies/) | Nigerian entity/beneficial-owner KYC, FAIP product/domain acceptance, target markets, recurring acceptance, actual bank/payout currency, reserves/holds and Enterprise invoices. Do not assume NGN presentment/payout |
| **Paystack — fallback** | Nigerian international access is compliance-dependent; Nigerian merchants can collect NGN or approved USD; published USD payout requires Zenith Bank USD domiciliary account; international cards supported. [International payments](https://support.paystack.com/en/articles/2130690) | Registered entity activation, international toggle, USD/bank approval, recurring authorizations, limits and settlement terms. GBP/EUR-issued cards do not imply GBP/EUR merchant pricing |
| Flutterwave | Local/international cards; payment plans manage subsequent card billing and bind subscriptions to email. [Cards](https://flutterwave-website-v3-pilot.f4b-flutterwave.com/us/support/payment-methods/pay-with-card), [plans](https://developer.flutterwave.com/docs/payment-plans-1) | Nigerian activation, exact API generation, recurring approval, presentment currencies/limits and corporate domiciliary bank. Email binding needs payer-change testing; never use email as tenant key |
| Lemon Squeezy | Nigeria explicitly listed for bank payouts; MoR/subscription products. Currency docs distinguish display currencies from USD processing/payout conversion. [Countries](https://docs.lemonsqueezy.com/help/getting-started/supported-countries), [MoR](https://docs.lemonsqueezy.com/help/payments/merchant-of-record), [currencies](https://docs.lemonsqueezy.com/help/payments/currencies) | Store/product approval, bank route, recurring acceptance, seat changes/Enterprise invoices and actual account currency behaviour. Do not promise that displayed NGN/EUR equals charge currency |
| Stripe direct | Nigeria is extended network. [Availability](https://stripe.com/global) | An actually eligible legal entity/bank/underwriting and complete commercial/tax review. None supplied, so no applicable Stripe fee/settlement quote asserted |

### Published costs, settlement and operations

These schedules are a dated comparison, not FAIP quotes. Separate processing fees, buyer tax, FX, disputes and bank fees. Payment verification compares gross invoice due, not net payout.

| Provider | Published fees and settlement | Refunds, tax, events and restrictions |
| --- | --- | --- |
| Paddle | **5% + US$0.50** standard checkout fee, custom pricing possible. Monthly payouts, threshold starts at US$100 or stated equivalent balance threshold, sent by 15th; not on demand. Wire/intermediary/FX costs can apply. [Pricing](https://www.paddle.com/pricing), [schedule](https://www.paddle.com/help/manage/get-paid/when-and-how-do-i-get-paid), [payout fees](https://www.paddle.com/help/manage/get-paid/is-there-a-fee-taken-for-payouts) | MoR handles transaction sales tax/VAT, not all FAIP corporate/income/accounting obligations. Separate full/partial refund/credit adjustments; most live refunds require approval. Signed at-least-once events. [Tax coverage](https://developer.paddle.com/concepts/sell/supported-countries-locales/), [adjustments](https://developer.paddle.com/build/transactions/create-transaction-adjustments/), [events](https://developer.paddle.com/webhooks/about/how-webhooks-work/) |
| Paystack | Nigeria local **1.5% + NGN100** with published waiver/cap; international NGN **3.9% + NGN100**, USD **3.9%**; AMEX differs. Local pricing advertises next-working-day payouts; confirm USD timing. [Pricing](https://paystack.com/pricing), [international schedule](https://support.paystack.com/en/articles/2130690) | Card and Nigerian Direct Debit subscriptions, monthly/annual plans; **failed subscription charges are not automatically retried**. Refunds async, original processing fee non-refundable. API verification/HMAC webhooks; merchant retains sales-tax duties. [Subscriptions](https://paystack.com/docs/payments/subscriptions/), [refund policy](https://support.paystack.com/en/articles/2127106), [refund API](https://paystack.com/docs/payments/refunds/), [webhooks](https://paystack.com/docs/payments/webhooks/) |
| Flutterwave | Published Nigeria **2.0% local** (1.4% transaction + 0.6% platform), **4.8% international**. Schedule indicates T+1 local/T+5 international business days, subject to account terms. Naira-card proceeds settle in NGN regardless of purchase currency; domiciliary account must be corporate. [Fees](https://flutterwave.com/mw/support/pricing/pricing-for-receiving-payment), [schedule](https://www.flutterwave.com/rw/support/payments/settlement-schedule), [FAQ](https://www.flutterwave.com/gb/support/payments/settlement-frequently-asked-questions) | FAQ describes 3–15 working days for refunds. Processor; VAT remitted on its fee is not global SaaS tax coverage. API-generation-specific webhook authentication must be confirmed. [Fee VAT](https://flutterwave.com/gb/support/pricing/value-added-tax-vat-for-flutterwave-merchants), [webhooks](https://developer.flutterwave.com/docs/webhooks), [terms](https://flutterwave.com/ng/terms) |
| Lemon Squeezy | Base **5% + US$0.50**, potential **+1.5% international**, **+0.5% subscriptions**, **+1.5% PayPal**; non-US bank payout fee **1%**. Twice-monthly schedule/holding period affect cash flow. [Fees](https://docs.lemonsqueezy.com/help/getting-started/fees), [payouts](https://docs.lemonsqueezy.com/help/getting-started/getting-paid) | MoR, signed webhooks; seller refund policy subject to provider rights, including discretionary refunds within 60 days to prevent chargebacks; fee/dispute deductions possible. [Signing](https://docs.lemonsqueezy.com/help/webhooks/signing-requests), [refunds/disputes](https://docs.lemonsqueezy.com/help/payments/refunds-chargebacks) |

No provider guarantees every international card or off-session renewal. Initial payment success is not proof of recurring acceptance. Before selection obtain written/dashboard confirmation of entity/product eligibility, target countries, currencies, recurring channels, settlement bank/timing, reserves/holds/termination, refund windows/fees, dispute deadlines, rate limits, support escalation and data retention. Sandbox does not prove live settlement. Confirm FAIP's own tax/accounting obligations with its advisers; this document sets no tax rates or filing conclusions.

## 4. Commercial lifecycle proposal

### Server price and quote authority

Add immutable `billing_price_versions` separate from entitlement versions: plan_version_id, ISO currency/exponent, exact unit_amount_minor, interval/count, tax mode, effective/published state and fixed provider/account/environment price mappings. Use bigint/exact numeric and bounded decimal-string money on the wire, never floating point or an unconditional multiply-by-100. Historical contracts retain agreed prices unless an explicit consented amendment changes them.

Customer selects an allowed commercial version and seat quantity, not amount/tax/provider-price-ID/discount/status. Server validates plan, market, currency and minimums, obtains/calculates an approved quote and persists quote hash/expiry/terms version. Provider tax/proration must match the consented quote and approved calculation rules. Changed total/address/tax requires renewed consent. Do not infer currency only from IP; display actual charge currency and total.

Professional Team bills configured **paid capacity >=2**, even with one allocated seat. Removing a member frees occupancy, not contracted capacity/refund. Account suspension alone does not release an active membership. Preserve all-active-role occupancy.

| Operation | Proposed rule |
| --- | --- |
| Initial checkout | Fresh authenticated owner, conditional MFA, server quote; persist immutable order/command and expected generation/version; provider-hosted checkout, no PAN/CVV in FAIP; short-lived URL only |
| Initial activation | Independently verify collection and correlate account/env, order, customer, agreement, price/items/currency/amount, interval, seats and period. Apply once atomically. Subscription-created/invoice-issued alone never suffices |
| Monthly/annual renewal | Provider recurring engine owns normal charging. One invoice/period identity; verified collection extends to exact confirmed period end, never now + month/year. Store calendar anchors/leap/short-month rules; no 30/365-day approximation. Annual billing retains monthly quota unless approved otherwise |
| Upgrade/add seats | Keep existing funded access/capacity while change pending. Consented provider-backed proration; collect increment before extra access. Credit/zero-cash changes need verified credits/approved commercial evidence, not arbitrary zero amount. Failed change leaves funded base intact |
| Downgrade/reduce seats | Recommend next renewal, no automatic mid-cycle refund. Target >= active occupancy and plan minimum. While scheduled, reserve lower future admission ceiling; adding beyond it requires fresh schedule cancellation/requote. Recheck under lock at application; never auto-remove owners/members |
| Period-end cancellation | Separate cancel_at_period_end/effective_at; confirm provider schedule before UI says confirmed. Keep paid access to paid_until then cancel/expire. Cancellation is not refund |
| Immediate cancellation | Only with approved policy/confirmation/provider verification; preserve history and handle refund separately; no generic admin override implied |
| Failure | Initial failure never activates. Renewal failure retains already-funded coverage to its end, then denies engineering. Failed add-seat payment does not make funded base unpaid |
| Grace | Recommend **no unfunded engineering grace** initially, preserving fail-closed intent. Positive grace needs approved duration/features/notices and grace_ends_at; current past_due denies access. Workspace/team/billing reading retains existing membership controls |
| Recovery/late payment | Fund only the verified valid invoice/period of current generation; respect security holds. Stale/expired/superseded order money is recorded and reconciled for approved refund/credit, never silently activates or undoes cancellation |
| Enterprise invoices | Issuing/billing an invoice is not collection. Net terms/credit grants require explicit commercial authority and bounded coverage evidence |
| Refund/dispute | Preserve collection, append separate adjustment/dispute records. Request/approval is not completed refund. Apply approved full/partial effects to related coverage, not unrelated periods; old success cannot clear dispute/security holds |

Recommended first launch: one provider, approved currencies, fixed monthly/annual per-seat prices, native renewals, period-end decreases/cancellation, no unfunded trials/credit/discounts. Expose prorated increases only after sandbox evidence; otherwise future-period changes, not improvised local math. These remain proposals requiring approval.

Store committed paid capacity separately from requested/scheduled capacity. Pending checkout does not reserve invitation seats; recheck occupancy/price/version before applying payment. If changed circumstances invalidate the accepted order, record real funds but quarantine for requote/refund instead of mismatched access. Bind each order to a subscription **generation**, so old agreements cannot activate replacements.

## 5. Separate state machines

### Collection attempts

Each invoice/change can have multiple attempts. Network timeout means **unknown**, not failed; do not charge again while unknown.

```mermaid
stateDiagram-v2
  [*] --> created
  created --> pending: provider accepted
  pending --> requires_action: customer authentication
  requires_action --> pending: action completed
  created --> unknown: ambiguous response
  pending --> unknown: verification unavailable
  unknown --> pending: provider confirms pending
  unknown --> succeeded: provider confirms collection
  unknown --> failed: terminal failure verified
  pending --> succeeded: collection verified
  pending --> failed: terminal failure verified
  pending --> cancelled: cancellation verified
  pending --> expired: expiry verified
  requires_action --> expired: expiry verified
  created --> cancelled: not yet submitted
```

Failure is terminal for that attempt; a consented retry is a new linked attempt after prior outcome verification. Contradictory authoritative evidence needs audited reconciliation, not an ordinary unguarded edge. Old failure never overwrites verified success.

Separate refund state: requested → pending_approval/processing → succeeded/rejected/failed, with full/partial amount and attempts. Separate dispute state: open → won/lost/closed. Payout/settlement is another accounting state. Delayed payout or requested refund does not mean collection failed.

### FAIP access projection

```mermaid
stateDiagram-v2
  [*] --> free: valid explicit Free selection
  [*] --> pending_activation: paid intent
  free --> pending_activation: paid order
  pending_activation --> active: verified funded coverage
  pending_activation --> trialing: separately approved trial
  pending_activation --> expired: confirmed checkout expiry
  active --> active: verified renewal or amendment
  trialing --> active: funded coverage
  active --> past_due: coverage ended unpaid
  trialing --> expired: trial ended unpaid
  past_due --> active: verified valid recovery
  past_due --> expired: recovery window closed
  active --> cancelled: confirmed cancellation effective
  pending_activation --> cancelled: cancel unpaid intent
  active --> suspended: security or contract hold
  past_due --> suspended: approved hold
  suspended --> active: hold cleared and funded coverage
```

This is a proposed paid-access subset, not a change to today's broader graph. Replacement generations and transitions into Free still need capacity/order checks. cancel_at_period_end, requested plan/seats, provider status and security hold are independent attributes. Do not mirror provider status text into FAIP. Admission checks paid_until/trial/grace bounds even if an expiry job is delayed; money cannot clear account/org suspension or operator hold.

Failed payment never grants Free/trial automatically. Keep cancelled/expired paid history and memberships if the org cannot fit Free's one-seat limit; do not force a conversion violating owner/capacity constraints.

## 6. Secure event and command architecture

```mermaid
flowchart LR
  Browser[Owner browser] --> API[Express billing commands]
  API --> Rules[Identity RBAC MFA and server quote]
  Rules --> DB[(PostgreSQL RLS billing domain)]
  DB --> Commands[Durable command outbox]
  Commands --> Adapter[Provider adapter]
  Adapter --> Provider[Approved hosted checkout and renewals]
  Provider --> Hook[Exact raw-body webhook route]
  Hook --> Inbox[(Verified durable inbox)]
  Inbox --> Worker[Leased billing worker]
  Worker --> Verify[Provider read verification]
  Verify --> Provider
  Worker --> Apply[Scoped transactional functions]
  Apply --> DB
  Apply --> Audit[Audit and notification outbox]
  Reconcile[Scheduled reconciliation] --> Verify
  Reconcile --> Inbox
  Browser --> Status[Read local order status]
  Status --> DB
```

```mermaid
sequenceDiagram
  participant O as Owner
  participant A as API
  participant D as Database
  participant P as Provider
  participant W as Worker
  O->>A: Request quote and checkout intent
  A->>D: Authorise and persist order plus command
  A-->>O: Pending local order
  W->>D: Lease command
  W->>P: Create checkout with fixed command identity
  P-->>W: Provider reference and checkout URL
  W->>D: Persist reference and mapping
  O->>P: Authorise in hosted checkout
  P->>A: Signed event, raw bytes
  A->>D: Commit authenticated inbox record
  A-->>P: Success after durable commit
  W->>P: Verify collection, agreement, items and period
  W->>D: Lock org/order, apply once, audit, mark processed
  P-->>O: Redirect to result page
  O->>A: Read local order status
  A-->>O: Pending or verified; redirect grants nothing
```

### Authenticity and ingress

Mount exact provider/environment webhook routes before global JSON parsing and browser-Origin policy. Preserve all existing browser CSRF/Origin/MFA checks. Webhooks authenticate a service, not a user cookie/fabricated MFA identity. Use HTTPS, bounded raw body/headers/time, edge abuse limits and fixed schema/API version. Verify byte-identical raw payload, never parsed/re-serialized JSON. Never log bodies, signatures, authorization codes, tokens, portal URLs or buyer PII.

- **Paddle Billing:** verify `Paddle-Signature` with destination secret and raw payload, HMAC-SHA256 over timestamp plus body. Prefer maintained SDK with documented freshness tolerance (currently five seconds default). Verify at ingress before queueing, synchronize clocks and alert on drift. Worker trusts stored ingress receipt rather than reapplying a five-second freshness check after queue delay. [Verification](https://developer.paddle.com/webhooks/about/signature-verification/).
- **Paystack:** raw-body HMAC-SHA512 against `x-paystack-signature`, length-checked timing-safe comparison. This contract is not Paddle-style signed timestamp freshness; dedupe/read-back are essential. [Webhook authentication](https://paystack.com/docs/payments/webhooks/).
- **Flutterwave if selected later:** pin API-generation contract and prove it with fixtures. Reviewed guidance contains legacy `verif-hash` examples alongside signature guidance. A shared header value does not prove a body signature. Never opportunistically accept legacy/new modes; read back before fulfilment. [Webhooks](https://developer.flutterwave.com/docs/webhooks).
- Lemon Squeezy needs its own `X-Signature` verifier, not reused Paddle validation. [Signing](https://docs.lemonsqueezy.com/help/webhooks/signing-requests).

Separate sandbox/live accounts, keys, endpoint secrets and mappings. Bind provider + merchant account + environment. Allow bounded old/new secret overlap only for approved rotation. IP filtering, where supported, is defence in depth, not signature replacement.

### Durable inbox and duplicate handling

After authentication/minimal schema validation, commit inbox payload digest, verification time/key version and delivery metadata, then acknowledge. DB unavailable → retryable non-2xx, never acknowledge-and-drop. Invalid authentication → reject, no commercial effect. Authenticated unsupported event → durable ignored/quarantined record, not an endless retry. Metadata tenant IDs are correlation hints, not authority.

Use unique `(provider, account, environment, event_id)` when stable identity is guaranteed. Paddle event_id differs from notification_id; dedupe the event, not each destination notification. Delivery is at least once and may be out of order. [Event guarantees](https://developer.paddle.com/webhooks/about/how-webhooks-work/).

If no stable event ID exists, store exact-body digest for transport dedupe and an adapter resource/event key. Do not dedupe every invoice.update solely by invoice ID; genuine updates share that ID. Financial effects have separate unique keys, such as provider payment ID + invoice/coverage allocation. These prevent duplicate grants when bodies/event IDs differ. Same event ID with conflicting authenticated payload → quarantine, not overwrite.

### Verification and atomic application

Worker leases a record, obtains identifiers and reads provider transaction/invoice/subscription data. Proposed conservative activation policy requires read-back for primary and fallback. No event name alone grants access. [Paystack verification API](https://paystack.com/docs/payments/verify-payments/).

Match account/environment, provider/local transaction and agreement IDs, local order/generation, org/customer mapping, price/items, currency/exponent, exact gross due after approved taxes/credits/discounts, seats, interval, funded dates and refund/dispute state. Never match email alone or net payout against gross total. Mismatch → store actual evidence, quarantine/alert, no activation. An agreement may exist without collected cash, especially manual invoices. [Paddle creation semantics](https://developer.paddle.com/webhooks/subscriptions/subscription-created/).

Network reads occur **outside SQL transactions**. Persist evidence; under a fenced per-agreement application lease, begin a short transaction and lock consistently **organisation → subscription/generation → order/invoice/payment → allocation/usage**. Re-read versions/holds and refuse stale work. Reuse org locks with invitation acceptance. If observation could be stale or commands changed, reverify. Resource timestamps can tie/differ; timestamp ordering alone is not financial authority.

Atomically record normalized facts, dedupe financial effects, apply funded coverage/paid capacity, append audit linkage, enqueue notifications and mark processed. Crash before commit has no effect; crash after commit replays idempotently. Guarantee exactly-once **local effects through constraints/transactions**, not exactly-once network delivery or charging.

Track provider resource revisions/high-water information where available. Older events remain history and may add unseen financial facts, but cannot roll current access backward/resurrect old generations. Missing prerequisites defer to reconciliation. Refund-before-success must fetch both and avoid overgranting funded coverage.

### Commands, retries and reconciliation

Outbox command has immutable payload hash and unique tenant/operation idempotency key. Same key/different request → conflict. Native provider idempotency must be capability-tested **per endpoint**, not assumed. Timeout after submission → unknown, then lookup/reconcile using fixed reference. Never blindly repeat a charge, checkout, refund or fallback attempt. If safe lookup is unavailable, quarantine for manual review.

Provider recurring engine is the sole normal renewal scheduler. Reconciliation must not also charge cards on cron. Paystack does not automatically retry failed subscription charges, so fallback recovery needs approved dunning/customer reauthorization or a separately consented verified retry that cannot duplicate the next normal cycle. [Subscription limitations](https://paystack.com/docs/payments/subscriptions/).

Proposed operational defaults for approval: pending/unknown/due sweep every 15 minutes; daily financial reconciliation with overlapping lookback and durable cursor; periodic historical refund/dispute sweeps beyond that lookback. Reconcile invoices/payments/adjustments against coverage and settlement separately by currency. Never combine currencies into invented revenue. Use bounded exponential backoff/jitter/Retry-After; exhausted work enters quarantine/dead-letter with alert and audited replay through the same unique effect path.

Start with DB inbox/outbox/jobs; a queue may transport work but cannot be the only durable record after webhook acknowledgement. Leases need fencing/expiry/crash recovery. Before production assign on-call ownership and alerts for backlog age, verification lag, mismatch rates, dead letters and reconciliation differences.

## 7. Proposed additive data model and DB authority

No tables/migrations below were created in this review.

| Entity | Facts and constraints |
| --- | --- |
| billing_price_versions | Immutable plan-version/currency/interval/unit amount/tax mode/effective state; unique account/env provider mappings |
| billing_customers | Org FK + provider/account/env/customer ID; minimal protected address/tax data or provider-hosted; never email tenant key |
| billing_agreements | Durable generation, org/current-subscription linkage, provider agreement, accepted commercial version/anchor, holds/cursor; unique provider agreement; at most one effective charging agreement per org |
| billing_orders / amendments | Generation, immutable quote/consent/hash/expiry, order type, requested capacity/price, versions/effective date/command; no callback-created retroactive order |
| billing_invoices / lines | Provider invoice identity, generation/order, exact currency/tax/credit/item amounts, seat/period evidence; immutable issued facts plus adjustments |
| payment_attempts | Unique local/provider references, normalized collection states, exact gross money and verification; multiple attempts linked to one invoice |
| payment_allocations | Unique payment/credit → invoice/coverage effects; cannot allocate more than verified usable funds |
| billing_adjustments / disputes | Original payment FK, provider identity, amount/state/evidence; refund sum bounded by eligible collection under lock |
| billing_event_inbox | Stable key/digest, provider/account/env, occurrence/receipt/verification, minimal encrypted payload, state/lease/retries/errors; unknown tenant stays unbound |
| billing_command_outbox | Immutable request hash/idempotency, org/generation/operation/reference, lease/fence/unknown outcome |
| billing_reconciliation_runs | Cursor/window/lease/completion, counts and mismatch links, no raw response logs |
| billing_audit_links | Audit UUID + order/event/payment IDs, truthful user/service actor kind and unique effect linkage; preserve audit metadata allowlist |

Extend current projection with generation, committed price/paid seats, paid_until, trial/grace ends, scheduled price/seats/effective date, cancel_at_period_end, lifecycle reason/hold and version. Normalize exact columns during approved migration design; avoid competing sources of truth. Provider/funding ledger is evidence, current subscription is projection. Past invoices survive changes. Require indexed lookups, composite tenant FKs, positive period lengths, exact bounded amounts, matching linked currencies, unique invoice/coverage/payment effects.

New tenant financial tables get ENABLE/FORCE RLS and narrow sanitized tenant reads. Raw inbox/outbox/PII/tokens/evidence are not tenant-readable. Public API cannot insert financial facts/mark paid/unrestricted activate. Distinct ingress/worker service principals must have no inheritance into runtime/auth/reporting, no superuser/BYPASSRLS/table ownership. Fixed-search-path functions narrowly claim jobs/apply correlated effects; no arbitrary tenant SQL. Worker authority comes from an authorized job/provider mapping, not a spoofable app.organisation_id. Readiness/direct-SQL tests must reject unintended memberships/column grants.

Worker audit needs truthful service attribution: actor_user_id may be null in schema, but current helper/billing policy expects a matching user. Add restricted service-event policies/functions and linkage, not broad audit writes or owner impersonation. Keep initiating owner consent separate from applying service identity. Actions include billing.checkout_requested/event_verified/payment_verified/payment_mismatch, subscription.activated/renewed/change_scheduled/capacity_committed, billing.refund_updated/reconciliation_completed. Denials use sanitized logs; raw payload never enters audit metadata.

Payment/portal tokens stay at provider or encrypted restricted storage. Short-lived hosted URLs are secret-like, allowlisted provider hosts/fixed return paths, never browser-controlled arbitrary redirects. No engineering assets/predictions, DB credentials, API keys, MFA secrets or recovery codes in metadata. Private no-store responses. Retention/deletion policy must balance financial history and minimal PII; actual durations need business/legal approval.

## 8. Provider-independent adapter (design only)

Adapter translates capabilities/evidence; it never decides tenant access or writes subscriptions. Proposed server-only interface, not an added runtime file:

```ts
type Provider = 'paddle' | 'paystack' | 'flutterwave' | 'lemonsqueezy';
type Scope = Readonly<{ provider: Provider; account: string; environment: 'sandbox' | 'live' }>;
type Money = Readonly<{ currency: string; exponent: number; minor: string }>;
type Operation = 'checkout' | 'amend' | 'cancel' | 'refund';
type Resource = Readonly<{ kind: 'payment' | 'invoice' | 'agreement' | 'adjustment'; id: string }>;
type Context = Readonly<{ signal: AbortSignal; commandId: string; idempotencyKey: string }>;
type Quote = Readonly<{
  orderId: string; generation: string; hash: string; providerPriceId: string;
  seats: number; total: Money; interval: 'month' | 'year'; returnUrl: string;
}>;
type Change =
  | { operation: 'amend'; agreementId: string; quote: Quote; effectiveAt: string }
  | { operation: 'cancel'; agreementId: string; effectiveAt: string }
  | { operation: 'refund'; paymentId: string; amount: Money; reasonCode: string };
type Result =
  | { outcome: 'accepted'; reference: string; checkoutUrl?: string }
  | { outcome: 'declined'; reasonCode: string }
  | { outcome: 'unknown'; reference?: string; reasonCode: string };
type AuthenticatedEvent = Readonly<{
  scope: Scope; eventId?: string; type: string; resource: Resource;
  occurredAt?: string; rawDigest: string; verifiedAt: string; keyVersion: string;
}>;
type VerifiedSnapshot = Readonly<{
  scope: Scope; resource: Resource; status: string; observedAt: string;
  updatedAt?: string; customerId?: string; agreementId?: string; invoiceId?: string;
  orderReference?: string; priceId?: string; seats?: number; amount?: Money;
  period?: { startsAt: string; endsAt: string };
  adjustmentIds: readonly string[]; evidenceDigest: string;
}>;
interface BillingProviderAdapter {
  readonly scope: Scope;
  capabilities(): Readonly<{
    chargeCurrencies: readonly string[]; recurring: boolean;
    proration: boolean; scheduledChanges: boolean; stableEventId: boolean;
    nativeIdempotency: Readonly<Partial<Record<Operation, boolean>>>;
  }>;
  verifyWebhook(raw: Uint8Array, headers: Readonly<Record<string, string>>,
    receivedAt: Date): AuthenticatedEvent; // throws on invalid authenticity/schema
  createCheckout(quote: Quote, context: Context): Promise<Result>;
  previewChange(change: Change, context: Context): Promise<Quote>;
  submit(change: Change, context: Context): Promise<Result>;
  fetchVerified(resource: Resource, signal: AbortSignal): Promise<VerifiedSnapshot>;
  lookupCommand(commandId: string, signal: AbortSignal): Promise<Result>;
  listChanged(cursor: string | undefined, since: string, signal: AbortSignal): Promise<{
    resources: readonly Resource[]; nextCursor?: string;
  }>;
}
```

Unsupported operations produce an explicit typed unsupported error; no silent emulation/synthetic success. Actual implementation needs operation-specific previews (including cancellation/refund) and complete items/tax/credit/adjustment evidence, beyond this abbreviated snapshot. AuthenticatedEvent proves ingress origin, not collection. VerifiedSnapshot proves an observation, not local consent/funding/tenant invariants. Keep verification types opaque/internal; browser-submitted serialized evidence must never activate anything.

Normalize exact amounts per provider. Translate provider status to facts, then apply domain states. Fix server API origins/versions/keys/timeouts/retry rules; never verify at callback-supplied URLs. Outage/unsupported operation returns pending/unavailable while retaining valid funded coverage. Reuse adapter fixture tests; maintain provider-specific capability tests instead of assuming equal APIs.

## 9. Security and risk assessment

| Risk | Required control/release condition |
| --- | --- |
| Forged/altered event or wrong environment | Raw-body authentication, scope/schema validation, provider read-back and negative fixtures |
| Duplicate/out-of-order collection/refund/cancel | Inbox and financial-effect uniqueness, generation binding, resource reconciliation; no last-arrival-wins |
| Timeout/failover double charge | Unknown outcome, command dedupe, lookup/reconcile, no automatic cross-provider retry |
| Price/currency/tax/seat tampering | Immutable server quote, exact money, mapped prices, explicit consent and full invoice/period verification |
| Invitation/checkout/decrease races | Org lock order, versions, requested vs paid capacity, scheduled admission ceiling |
| Late payment restores revoked access | Current generation/period checks, independent security hold; money never clears tenant/account/MFA restrictions |
| Worker/DB overprivilege | Separate principals/scoped functions; no general UPDATE/BYPASSRLS; readiness/direct-SQL denial tests |
| Sensitive action/session theft | Existing owner permission, five-minute reauthentication/conditional MFA; platform actions retain explicit grant/fresh MFA; provider dashboard MFA/least privilege |
| Refund/operator abuse | No generic admin mutations; separate workflow authority, amount caps/dual approval for exceptions and auditable evidence |
| Provider holds/termination | Account terms, cash buffer, escalation, planned migration; no promise of instant mandate portability |
| Tax/legal-seller mismatch | Provider-specific seller/finance policy, approved invoice/tax treatment; MoR vs processor remains explicit |
| Clock drift/backlog/missed renewals | Verified durable records, clock alerts, period-bound entitlements, reconciliation/on-call runbooks |
| Quota race/unpaid execution | Atomic admission tied to coverage/version/usage; no billing approval can open unvalidated predictions |

Hosted checkout reduces card-data handling but does not certify PCI/compliance/security. Confirm the applicable provider integration/attestation requirements. Separate sandbox/live secret stores; no keys in VITE/public variables, Git, logs or screenshots. Provider metadata never contains sensitive engineering data. No platform mutation is implied by this design.

## 10. Production dependency/security review

Fresh executed audits of current lockfile:

- `npm audit --json`: **18 moderate package findings, zero high/critical**.
- `npm audit --omit=dev --json`: **4 moderate package findings, zero high/critical**.
- No SDK/install/update/override or lockfile change. Current audit JSON is retained in temporary local files; prior detailed paths/dispositions remain in [Phase 6.1 report](phase6-security-hardening.md) and [audit evidence](phase6-security-dependency-audit.json).

| Root advisory | Installed path/relevance | Required disposition |
| --- | --- | --- |
| esbuild dev-server cross-origin read, <=0.24.2; patch >=0.25.0 | Better Auth optional drizzle-kit peer → esm-loader 2.6.5 → core-utils 3.3.2 → esbuild 0.18.20. Four nodes remain in omit-dev graph. Reviewed loader calls transforms, not vulnerable serve; billing HTTP reachability not established | Isolate/remove CLI tooling from actual production artefact or migrate compatible parent chain; verify deployed SBOM/no dev server and obtain security disposition. Audit's major tooling downgrade is not automatically safe. [Advisory](https://github.com/advisories/GHSA-67mh-4wv8-2f99) |
| minimatch glob amplification, audit <11.0.1; patch 11.0.1 | Older 3.x/10.x via ESLint/typescript-eslint; remaining 14 root/propagated lint-tool findings, not 14 demonstrated billing HTTP exploits. Untrusted CI patterns remain relevant | Coordinated compatible lint migration/tests; no global major override/force. Isolate secret-bearing production billing jobs from untrusted CI/configuration. [Advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249) |

Previous Vite/Zod high findings do not reappear. No payment SDK is installed/selected, so its advisory status is unknown; audit chosen SDK/transitives before implementation acceptance and deployed packaging. Zero high findings does not mean production is clean.

Phase 6.1 blockers remain: production operator provisioning/lost-factor recovery, encryption-key rotation, proxy/distributed abuse design, reliable production email, HTTPS/no-store, deployed restricted roles and operational staging review. Sandbox implementation can follow explicit approval; live collection needs independent release acceptance.

## 11. Implementation milestones and verification gates

| Milestone | Future deliverable | Exit gate |
| --- | --- | --- |
| A — Decision | Provider/legal seller, currencies/prices/intervals/refund policy, architecture and sandbox scope | Product/security/finance sign-off; entity/product/payout diligence |
| B — DB/domain | Additive prices/orders/agreements/financial ledger/inbox/outbox/audit links; paid period/capacity; version constraint fix | Disposable PG migration replay/RLS/role/FK/bounds/immutability tests; no runtime activation |
| C — Adapter | Primary sandbox adapter, simulator fixtures, capability matrix | Raw bytes/signature/clock/schema/currency/timeout tests; no secret logs |
| D — Processing | Commands, durable ingestion, verified transactional effects, reconciliation | Replays/reordering/crashes, concurrent workers/memberships, refund-before-success, replaced generation, expiry/hold preservation |
| E — UX | Consented quotes, pending state, protected changes/cancellation and hosted payment-method update | Cookie/RBAC/freshness/MFA/CSRF/tenant tests, no redirect activation, responsive keyboard flow |
| F — Rehearsal | Alerts/restore/reconcile/lease recovery/outage/key rotation/dispute/refund runbooks | Per-currency finance checks, dependency/package evidence, staging load/concurrency/security acceptance |
| G — Separate live decision | Approved merchant/policies/prices, production secrets/HTTPS/roles, rollback/kill-switch plan | Explicit live launch approval; sandbox approval never authorises deployment or real charges |

Negative tests: forged body/header/signature, stale/future timestamp, test/live mix-up, cross-tenant/non-owner order access, tampered prices/seats/tax/credits, duplicate ID/conflicting body, semantic duplicate payment, renewal-before-creation, dispute then old success, cancellation/renewal/decrease races, security hold, quota exhaustion, delayed expiry, return-URL spoofing and direct worker SQL denial. Exercise crash before/after provider submission, SQL commit and webhook acknowledgement. Unknown outcomes must recover without duplicate charging. Test shared billing emails across orgs and payer email changes without tenant access changes.

Paystack fallback needs specific tests for recurring authorization, failed renewal/no retries, calendar anchors, method updates and seat-amount changes/replacement without duplicate agreements. Do not presume Paddle-style item/proration support; unsupported changes stay disabled until a compatible consented flow is approved. Paddle has documented configurable proration modes; select and verify the intended funds/access timing. [Proration](https://developer.paddle.com/concepts/subscriptions/proration/).

## 12. Exact owner decisions and approval checklist

Unfilled decisions are blockers, not defaults. Account confirmation and product-policy approval are different evidence.

| Decision | Required answer/record |
| --- | --- |
| Legal seller | Registered name/country/entity, beneficial owners, contracting entity, software vs consulting scope, MoR acceptance |
| Provider/account | Approve Paddle primary/Paystack fallback or name alternative; approved merchant/account and sandbox/live responsible owner; no secrets here |
| Payout | Legal account holder/bank/currency, settlement/reserves/holds, FX/fee tolerance and cash buffer |
| Customer markets | Initial countries and B2B/B2C, restricted markets, address/tax evidence and buyer support responsibility |
| Prices | Actual per-seat amount for each plan/currency; Professional minimum two billed seats; Enterprise authority, effective date and grandfathering |
| Currency/tax | Actual charge vs display/payout currency, inclusive/exclusive tax, calculation/remittance owner, rounding/FX presentation |
| Frequency | Monthly/annual/both, annual amount/discount, calendar anchors, trials/eligibility/abuse limits |
| Seats | Existing all-active-role occupancy, paid capacity/minimum/maximum, add-seat proration, decrease date/admission ceiling and suspended-account treatment |
| Changes | Immediate funded/prorated vs renewal-only upgrade, proration source/mode, downgrade/unused-time credit policy |
| Failure/grace | Approve no unfunded grace or give exact duration/features/notices; dunning/retry cadence/consent/owner; expiry/recovery window |
| Cancel/refund | Period-end/immediate, refund eligibility/window/full/partial/proration, required buyer rights, authority/exception limits, chargebacks/late-payment treatment |
| Enterprise | Contract/PO/invoice approval, net terms/credit authority, nonpayment consequences and coverage evidence |
| Security/operations | Any owner MFA mandate beyond current conditional policy, refund dual approval, principals/SDK, data retention, on-call/dispute/reconciliation owner and advisory disposition |
| Scope | Record architecture approval, subsequent sandbox permission, and later live launch as separate decisions |

- [ ] Product owner approves provider recommendation and commercial flows; unresolved assumptions assigned.
- [ ] Selected provider confirms FAIP entity/product, international recurring payments and actual settlement bank/currencies.
- [ ] Actual prices/currencies/frequencies/tax/consent wording approved.
- [ ] Seat/proration/decrease/grace/cancellation/refund/Enterprise decisions completed.
- [ ] Security approves migrations, worker/ingress authority, protected APIs/MFA, retention and dependency disposition.
- [ ] Finance/operations accepts reconciliation, settlement/FX/reserve costs, disputes/refunds and incident ownership.
- [ ] Explicit permission recorded for **sandbox implementation only**, disabled by default, no deployment implied.
- [ ] Live payments blocked pending separate provider/staging/security acceptance and explicit launch approval.
- [ ] Model-owner approval stays independent; payment approval cannot open predictions.

## 13. Executed review and stop point

Only this architecture document was changed. No code, contract, migration, dependency, auth/RLS/MFA setting or Python model changed. A temporary source-hash baseline supports the final preservation check. No commit/push/deploy/session/charge occurred.

Executed current review checks: full/omit-dev audits and dependency-path inspection; API unit/contracts **47 passed**; disposable PostgreSQL integration **79 passed** (including its API pretest build). No provider implementation exists to integration-test. Full frontend/Python suites/builds were not rerun for a document-only change; Phase 7A results are historical, not claimed new checks.

**Stop here. Obtain explicit approval of this architecture and a defined sandbox integration scope before writing payment integration. Live enablement is not included.**

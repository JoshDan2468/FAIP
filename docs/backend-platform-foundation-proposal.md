# FAIP backend architecture and platform administration foundation

**Status: proposed, awaiting architecture approval.** Review date: 31 October 2026. This is a design document, not a migration or implementation authorization.

## 1. Repository audit

Inspected the repository inventory, workspace manifests/configuration, existing architecture documentation, API source, shared contracts, frontend authentication/onboarding/routes, demo stores, SSR handling, environment examples and existing tests. UI primitives and media were inventoried; they do not establish backend capability. This is an architecture audit, not a dependency vulnerability assessment. No local secret values were read.

### Verified baseline

- Branch `master`, HEAD `f5ecc2b` (`feat(config): implement type-safe environment configuration and validation (Phase 2)`). Initial working tree clean. No Git remotes configured (`git remote -v` returned nothing). No commit or push performed.
- Root npm workspaces include `apps/*` and `packages/*`, not `services/*` as ADR-001 states. Python appropriately remains outside npm. A lockfile and node_modules exist. Available Node v24.9.0 and npm 11.6.0; no dependencies installed for this review.
- `apps/web` uses React 19, TanStack Start/Router/Query, Tailwind, Vite and Nitro. Production build selects `cloudflare-module`; a Node API needs a separate runtime and a same-origin edge proxy.
- Actual routes: `/`, `/login`, `/signup`, `/register-company`, `/onboarding`, `/app`, and root layout. `/app` is an unprotected placeholder. Sidebar/stub/demo helpers exist, but the engineering dashboard and `/admin` routes described in documentation are not implemented.
- `apps/api/src/server.ts` only exports an inference fetch helper and configuration. It creates no HTTP app, listener, authentication middleware or database connection. Runtime dependencies are Zod and shared contracts; neither Express nor NestJS is installed.
- The helper attaches a bearer header and casts response JSON. There is no runtime input/output validation, deadline, bounded retry or durable job state. `services/inference` has only a README; no supplied model exists.
- `packages/contracts` exports TypeScript interfaces, not runtime validation schemas. Assets/assessments lack tenant IDs. `FaipRole` mixes persona, organisation administration and platform privilege. User-embedded workspace/plan fields cannot model multiple memberships. Subscription contracts lack authoritative price/currency, reconciliation and entitlements.
- `packages/config` is a README only, despite describing shared configuration files.
- `apps/web/src/lib/mock-auth.ts` stores plaintext demo passwords and an editable session ID in localStorage. Signup/company/onboarding trust browser role and plan choices. This is explicitly a prototype, not production authentication.
- `workspace-store.ts` stores browser-global demo assets/assessments and calculates demonstration scores. It cannot isolate tenants. Preserve only as an isolated demo; never migrate these credentials or present these scores as scientific predictions.
- Environment examples separate browser `VITE_*` values from server settings. But demo mode defaults true and is not enforced in auth/store modules. Disabling the flag does not establish real authentication.
- API configuration accepts development credentials in production, enforces only 16-character session secrets, permits an unvalidated database string, and parses ports without a strict integer/65535 bound. No API `.env.local` loading is implemented despite README setup instructions.
- API dev references undeclared `ts-node/esm`; build is `tsc --noEmit`, not an executable artifact. Bundler resolution and source-TypeScript contracts need a production runtime/build decision. Root dev starts only web. README root preview command has no root script.
- No database driver/ORM, authentication/mail/billing adapter, API test script or implemented tenant repository exists. Existing tests cover public environment parsing and home-route matching only.
- `apps/web/src/start.ts` has server-function CSRF middleware; this does not protect a separate API. SSR error capture retains a process-global most-recent error and expands arbitrary errors/causes, risking concurrent-request misattribution and sensitive error logging.

### Gaps, risks and documentation drift

| Priority        | Gap                                                   | Consequence                                                                              |
| --------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Release blocker | Browser-local auth/roles/plans and demo scores        | Server authority and explicit demo isolation required before production                  |
| Release blocker | No runnable API, database or tenant isolation         | Establish runtime, repositories and isolation tests before real data                     |
| High            | Development defaults accepted in production           | Fail startup on placeholder secrets, unsafe origins and demo deployment                  |
| High            | Unvalidated inference transport                       | Keep production predictions unavailable until owner contract and validated adapter exist |
| High            | No billing authority, admin controls or durable audit | Entitlements and privileged auditing precede paid/admin operations                       |
| Medium          | Documentation overstates implementation               | Reconcile documentation alongside the first approved milestone                           |

README describes Express, but it is not installed. `docs/architecture.md` describes planned persistence. `docs/api-contracts.md` claims validation/JWT sessions that do not exist. The inference README calls a one-way bearer header mutual authentication; it is not mTLS. ADR-002 already recommends Express while source comments still offer both choices. Existing roadmap completion claims are not verification evidence. This proposal refines the existing direction; reconcile conflicting documents after approval without erasing their history.

## 2. Recommended architecture

| Criterion       | Modular Express 5                                    | NestJS                                                             |
| --------------- | ---------------------------------------------------- | ------------------------------------------------------------------ |
| Repository fit  | Extends ADR-002 and ESM/TypeScript/Zod direction     | Introduces module/decorator/DI conventions                         |
| Maintainability | Small explicit modules; enforce boundaries in review | Strong framework conventions helpful for larger teams              |
| Security        | Explicit middleware and policies; requires tests     | Guards/pipes standardise enforcement; still requires tenant design |
| Development     | Lower initial conceptual overhead                    | More setup; attractive if maintainers already know Nest            |

Recommend **Express 5 modular monolith**, with explicit dependency injection, Zod request/response validation, feature services and PostgreSQL repositories. This is a project-specific judgment, not a claim that Express is inherently more secure. See [Express security guidance](https://expressjs.com/advanced/best-practice-security/) and [Nest modules](https://docs.nestjs.com/modules).

Propose PostgreSQL, `pg` pooling and Drizzle typed schemas/repositories with reviewed SQL migrations. Validate auth-adapter compatibility and transaction-local RLS in a small spike before adoption. Select supported package versions at implementation and preserve a reviewed lockfile. No migrations are generated or applied in this review.

```text
Browser / React / TanStack Query
        | HTTPS, opaque session cookie, same-origin /api
Edge reverse proxy ------> existing TanStack Start SSR (Cloudflare target)
        |
        +---------------> Node modular API
                            | PostgreSQL: domain data, sessions, jobs, audit/outbox
                            | transactional email adapter
                            | future billing adapter (disabled)
                            + private authenticated HTTP -> supplied Python service
```

One backend codebase/database initially. A worker command from that codebase handles jobs/outbox; it is not a separate business microservice. PostgreSQL leases with `FOR UPDATE SKIP LOCKED`, bounded attempts and lease expiry avoid an initial queue dependency. Keep Python independent, privately reachable, and versioned against the owner's actual model contract.

### API and frontend boundary

- Preserve frontend design/components. Replace auth/store callers incrementally with typed API clients. Add runtime DTO schemas without prematurely removing legacy demo interfaces.
- Production exposes library-owned `/api/auth/*` and application `/api/v1/*` through the same origin. Proxy must preserve cookies/Set-Cookie, raw webhook bodies and trace headers. Do not expose database/internal credentials.
- Browser fetches use credentials and CSRF protection. Development permits exact credentialed CORS origins, never wildcard credentials. Relative production `/api` requires adapting the current frontend URL-only environment schema.
- SSR forwards only current-request session cookies to a fixed trusted API origin. No global user/session cache. Maintain per-request QueryClient, tenant-scoped query keys and cache clearing on logout/workspace switch. Private SSR/API responses use `private, no-store`; never shared CDN caching.
- Pipeline: request context/security limits -> special auth/raw webhook handlers -> JSON parser -> session -> membership -> permission/entitlement -> validation -> service transaction -> repository -> sanitized response. Follow adapter-required body-parser ordering.
- Use cursor pagination and bounded limits, UUIDs, UTC ISO timestamps and integer monetary minor units with currency. Errors include code, safe message and request ID: 401 unauthenticated, 403 capability denied, 404 inaccessible tenant object, 409 conflict, 422 validation, 429 rate/quota limit, 503 unavailable inference.
- Reject mass-assignment of roles, organisation ownership, paid status, entitlements, prices and prediction results. Profile patching never changes authorization.

| Proposed endpoint                                                   | Enforcement                                              |
| ------------------------------------------------------------------- | -------------------------------------------------------- |
| `GET /api/v1/me`, `/me/organisations`                               | Own authenticated identity/memberships                   |
| `POST /api/v1/organisations`                                        | Verified user; atomically create owner/free tenant       |
| `GET/PATCH /api/v1/organisations/:orgId`                            | Active membership, read/manage permission                |
| `GET/POST /api/v1/organisations/:orgId/invitations`                 | Owner/admin plus capacity policy                         |
| `POST /api/v1/invitations/accept`                                   | Verified intended recipient, one-use token               |
| `GET/POST/PATCH /api/v1/organisations/:orgId/assets[/:assetId]`     | Scoped engineering read/write policies                   |
| `GET/POST /api/v1/organisations/:orgId/assessments`                 | Membership, permission, entitlement                      |
| `POST /api/v1/organisations/:orgId/assessments/:id/prediction-jobs` | Atomic quota reservation/idempotency; returns 202/job ID |
| `GET /api/v1/organisations/:orgId/prediction-jobs/:id`              | Scoped job/result access                                 |
| `GET /api/v1/organisations/:orgId/subscription`, `/entitlements`    | Workspace billing/read policy                            |
| `POST /api/v1/organisations/:orgId/subscription/change-requests`    | Billing permission; intent only until provider approved  |

## 3. PostgreSQL logical schema

Logical design only, not executable DDL. UUID primary keys unless specified; timestamps `timestamptz`; mutable rows carry creation/update timestamps and optimistic version. Required fields NOT NULL unless optional. Status values checked. Auth physical schema must match the chosen library/provider; do not hand-create incompatible authentication tables.

### Platform and identity tables

| Table / scope                           | Columns, keys and rules                                                                                                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users` / identity                      | id, normalized_email UNIQUE, display names, persona, status, optional email_verified_at/deleted_at. Persona grants no privilege                                                       |
| `auth_accounts` / private identity      | id, user_id FK users, provider, provider_account_id; UNIQUE(provider,provider_account_id). Credential hash only under chosen auth library; no plaintext passwords                     |
| `auth_sessions` / private identity      | Library-owned ID/token representation, user_id FK, expiry/activity/revocation and minimal security metadata; UNIQUE supported lookup key; indexes user_id/expiry                      |
| `auth_verifications` / private identity | Library-managed verification/reset identifier, purpose, token representation, expiry and supported one-use consumption                                                                |
| `roles` / catalogue                     | id, scope organisation/platform, stable code; UNIQUE(scope,code), UNIQUE(id,scope)                                                                                                    |
| `permissions` / catalogue               | code PK, description, scope; e.g. asset.write, billing.manage, platform.user.read                                                                                                     |
| `role_permissions` / catalogue          | (role_id,permission_code) PK and FKs; require matching permission/role scope through reviewed composite keys or trigger                                                               |
| `platform_role_assignments` / privilege | user_id/role_id PK, scope CHECK platform with composite role FK, granted_by FK users, granted_at, optional revoked_at                                                                 |
| `subscription_plans` / catalogue        | id, code/version UNIQUE, min_seats >=1 and team >=2, active flag; immutable sold catalogue versions                                                                                   |
| `plan_prices` / catalogue               | id, plan_id FK, monthly/annual interval, currency, amount_minor >=0, effective dates, optional provider reference UNIQUE(provider,provider_price_id); immutable once used             |
| `plan_entitlements` / catalogue         | (plan_id,feature_code) PK, enabled, optional quota >=0, reset policy; version changes to sold terms                                                                                   |
| `model_versions` / operations           | id, version UNIQUE, artifact checksum, input/output schema versions, lifecycle status, approved_by FK, approval/retirement times. Version labels do not establish scientific validity |

Global identities are not readable by arbitrary organisation members. Self-profile/auth repositories and protected platform services have separate grants. No credential material appears in public DTOs.

### Organisation-owned tables

| Table                                | Columns, keys and rules                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `organisations`                      | id, name, slug UNIQUE, kind personal/company, lifecycle status, created_by FK users, optional country/industry/deleted_at. Personal workspaces use the same tenant boundary                                                                                                                                                                  |
| `organisation_memberships`           | id, organisation_id FK, user_id FK, role_id plus scope CHECK organisation/composite role FK, active/suspended/removed status, joined_at; UNIQUE(org,user), UNIQUE(org,id). Reactivate existing membership explicitly                                                                                                                         |
| `invitations`                        | id, org FK, normalized email, intended org role FK, tenant-scoped inviter membership FK, token_digest UNIQUE, expiry, status, optional accepted/revoked timestamps. Partial UNIQUE(org,email) WHERE pending; expire stale pending invitations transactionally before re-invite                                                               |
| `subscriptions`                      | id, org FK, plan FK, optional price FK, internal status, purchased_seats >=1, billing interval, period start/end, grace deadline, cancel_at_period_end, pending change/effective time, optional provider/customer/subscription references; UNIQUE(provider,provider_subscription_id), UNIQUE(org,id), partial UNIQUE(org) WHERE is_current   |
| `subscription_seats`                 | id, org, subscription_id, membership_id, allocated_at, optional released_at; composite tenant FKs; partial UNIQUE(subscription_id,membership_id) for unreleased seats. Service enforces one allocation in the current subscription                                                                                                           |
| `subscription_entitlement_overrides` | org, subscription FK, feature_code, explicit limit/enabled, reason, approver, expiry; UNIQUE(subscription_id,feature_code); enterprise grants audited                                                                                                                                                                                        |
| `payments`                           | id, org, tenant-scoped subscription FK, provider/payment ID, amount_minor >=0, currency, status, paid/refund timestamps; UNIQUE(provider,provider_payment_id); references only, no card data                                                                                                                                                 |
| `pipeline_assets`                    | id, org FK, external_code, name, unit-labelled engineering fields, status, tenant-scoped creator membership FK, optional archive timestamp; UNIQUE(org,id), UNIQUE(org,external_code). Derived risk nullable until real assessment                                                                                                           |
| `assessments`                        | id, org, asset FK, creator membership FK, scenario type, state, input schema version, immutable submitted input JSONB and asset snapshot/version, optional submitted_at; UNIQUE(org,id), composite asset/member FKs. Reruns retain history                                                                                                   |
| `prediction_jobs`                    | id, org, assessment FK, model_version FK, requester membership FK, queued/running/succeeded/failed/cancelled state, idempotency_key, request_digest, lease owner/expiry, attempts/max_attempts, next_attempt_at, timing, safe error code, optional validated result JSONB; UNIQUE(org,id), UNIQUE(org,idempotency_key), composite tenant FKs |
| `usage_buckets`                      | (org,metric,period_start) PK, period_end, reserved/consumed >=0, approved limit snapshot; index org/period_end                                                                                                                                                                                                                               |
| `usage_ledger`                       | id, org, tenant-scoped job FK, metric, reserve/consume/release action, quantity >0, period_start, timestamp; UNIQUE(job_id,metric,action)                                                                                                                                                                                                    |

All references abbreviated `org` above mean `organisation_id`. Parent/child tenant references are composite, not just globally unique IDs. Validate price-plan consistency through composite FKs; team minimum and cross-table invariants require service transactions/appropriate triggers, not a CHECK that queries another table. Period end follows start. Seat/quota checks lock authoritative rows; unlocked counts are insufficient. Owner transfer/removal locks organisation and preserves an active owner.

### Operational and mixed-scope tables

| Table                | Ownership / rules                                                                                                                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `billing_events`     | Platform inbox: provider/event ID UNIQUE, event type, receipt time, processing state/attempts, optional resolved org/subscription FKs, sanitized metadata, optional encrypted short-lived payload reference. Resolve tenant from provider mappings; unresolved rows never tenant-readable         |
| `audit_events`       | Append-only: explicit organisation/platform scope, org required only for organisation scope by CHECK; optional actor_user FK plus actor snapshot, action, target, outcome, reason, request/trace IDs, timestamp, allowlisted metadata. Platform support action may include separate target_org_id |
| `application_events` | Same scope/nullability checks, event name/version, severity, safe code, service, timestamp, request/trace/job/model references, bounded safe metadata. Internal security/errors restricted to operations                                                                                          |
| `outbox_messages`    | Same scope checks, event type/version, safe payload/reference, delivery state, attempts, next_attempt_at, lease and timestamps. Insert atomically with domain change; consumers deduplicate IDs                                                                                                   |

### Indexes, lifecycle and retention

- Tenant-referenced parent rows expose UNIQUE(organisation_id,id); children use composite FKs, e.g. `(organisation_id,asset_id) -> pipeline_assets(organisation_id,id)`. Prevent cross-tenant reference insertion even when application code fails.
- Explicitly index referencing FKs. Membership `(user_id,status,organisation_id)`; asset `(org,status,id)`; assessment `(org,created_at DESC,id)` and `(org,asset_id,created_at DESC)`; job `(org,state,created_at)` plus eligible queue `(next_attempt_at)` partial index; audit/application `(org,occurred_at DESC,id)` and global time/action indexes for authorized operations. Add BRIN/partitioning only with volume evidence and reviewed uniqueness implications.
- Restrict deletion of referenced billing/engineering records; archive assets/tenants/memberships first. Submitted inputs/results/provenance immutable. Pseudonymise deleted identities and preserve actor snapshots rather than cascading audit removal. Auth cleanup follows supported library lifecycle.
- Proposed retention requiring approval: expired auth records 30 days; application telemetry 30 days; security events 90 days; audit 24 months; processed raw billing payload 30 days, minimal deduplication keys through replay/reconciliation windows; engineering data contract term plus 90-day recovery window. Billing ledger retention, region/residency, erasure/legal holds and contractual timelines require business/legal decisions. Define backup expiry and deletion-tombstone replay after restore. No existing data is deleted.

### Strict isolation and Row-Level Security

Recommend RLS as defence in depth, plus mandatory tenant-aware repositories and application permissions. [PostgreSQL policy documentation](https://www.postgresql.org/docs/17/ddl-rowsecurity.html) describes policy checks and bypass privileges.

1. Session identifies user; org ID is only a selector. Verify active membership/capability before creating TenantContext. Do not trust browser roles or stale identity-provider org claims.
2. Every tenant repository accepts authenticated TenantContext. Check out one pooled connection, begin transaction, set parameterized transaction-local `set_config('app.organisation_id', value, true)`. All repository calls use that transaction handle, never the global pool.
3. ENABLE and FORCE RLS. SELECT/UPDATE/DELETE USING and INSERT/UPDATE WITH CHECK require tenant equality; absent context denies access. No session-level SET; local context ends with transaction. Apply equally to workers.
4. Runtime role is not table owner/superuser, has no BYPASSRLS, DDL or role switching. Separate migration owner. RLS protects against omitted predicates; a fully compromised runtime able to set arbitrary tenant context remains a threat.
5. Membership discovery/self-profile use narrow identity policies keyed by authenticated user context before selecting a tenant, not disabled RLS or a global user listing. Catalogue reads have explicit grants; normal runtime writes denied.
6. Cross-tenant admin uses separate protected repository/connection identity with narrowly granted aggregate views/functions and auditing. No `skipTenant` flag or broad BYPASSRLS. Any SECURITY DEFINER function needs fixed search_path, restricted execution, and vetted queries.
7. Test actual runtime-role SQL and HTTP: missing tenant, A/B reads/writes, cross-tenant FKs, suspended members, rollback and reused pooled connection, worker context and admin aggregate permissions. RLS does not replace RBAC.

## 4. Authentication strategy

| Option                   | Benefits                                                                                      | Operational tradeoffs                                                               |
| ------------------------ | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Better Auth + PostgreSQL | TypeScript/ESM fit, React and Express integration, database sessions and email/password flows | FAIP owns patching, mail, abuse prevention, recovery and session operations         |
| Managed Auth0            | Hosted identity, standard OIDC integration, enterprise identity direction                     | Vendor cost/availability/residency, hosted-login adaptation, provider/local mapping |

Recommend **Better Auth with database sessions**, conditional on operating identity securely. Prefer managed Auth0 if enterprise support/SSO and reduced identity operations dominate. Choose one before implementation. Auth0 alternative uses a maintained OIDC client with authorization code + PKCE, state/nonce, validated issuer/audience and server-held provider tokens; local FAIP permissions still apply. See [Auth0 authorization code flow](https://auth0.com/docs/authenticate/login/oidc-conformant-authentication/oidc-adoption-auth-code-flow).

Better Auth owns password hashing, session/token generation, reset and verification protocol. Use its supported PostgreSQL adapter and schema. Never invent crypto or a parallel auth protocol. Mount auth handlers before body parsing as required by [Express integration](https://better-auth.com/docs/integrations/express). Validate implementation configuration using [security guidance](https://better-auth.com/docs/reference/security), [session management](https://better-auth.com/docs/concepts/session-management) and [email flows](https://better-auth.com/docs/concepts/email).

- Require verified email before engineering access/invite acceptance; use transactional mail/outbox, generic registration/reset responses and no account linking based on unverified email.
- Library session cookie: Secure production, HttpOnly, SameSite=Lax, host-only, Path=/, compatible `__Host-` name if supported. No localStorage credentials. Proposed normal absolute/idle limits: seven days/24 hours; admin: eight hours/15 minutes; sensitive step-up within five minutes. Confirm library support/configuration in spike rather than building another protocol.
- Validate session/account status on every API request. Logout revokes session and clears cookie; reset/compromise revokes all sessions. Avoid stale privilege/session caching for admin or suspension checks. Document supported secret rotation.
- Use library origin/CSRF checks plus supported protection for cookie-authenticated application mutations, including login/logout. SameSite alone is insufficient. Exact trusted origins/proxy trust, no mutations through GET. Future webhooks use verified provider signatures instead of browser CSRF.
- Shared durable rate limits across replicas for login, signup, reset, verification and invites: trusted IP plus normalized account limits/progressive delay, no easy permanent-lockout denial of service. Library-supported DB limiter initially or approved shared Redis; process memory alone insufficient. Test enumeration behavior.
- Recovery uses supported expiring one-use reset and MFA recovery flows; no security questions/support bypass. Enforce administrator MFA, preferably supported WebAuthn or TOTP, with documented recovery and second approval for privileged recovery.
- Invitations bind email, tenant, bounded organisation role, expiry and one-use token. Verified recipient must match. Transactionally check capacity/allocate seat/accept. Reject replay, expiry, revocation and role escalation. Store digest only for FAIP-owned invite tokens; use supported library semantics for library-owned tokens. Adopt organisation plugin only if it can satisfy atomic seat invariants; do not maintain conflicting membership authorities.
- Separate persona, organisation membership role and platform role DTOs. Registration cannot accept authorization roles. Trusted organisation creation grants owner. Engineer writes assessments; viewer reads; owner/admin manage members; billing permission explicit. Preserve at least one owner.
- Platform grants are never selectable at signup. Initial admin uses a reviewed operator procedure with MFA and no default password. Subsequent grants require fresh MFA, reason and second approval. Separate support/billing/operator permissions; restrict full administrator. Approved-vault break-glass access is audited and alerted.

## 5. Subscription and entitlement design

Subscriptions belong to organisations, including personal free workspaces. Browser plan choices are intent, never paid authority. Server catalogue owns price/currency/tax treatment/terms/entitlements. No real prices or quota values are invented.

- Free: proposed one seat; approved limited entitlements. Real-model access is an open decision; initially no production prediction access.
- Team: minimum two purchased seats, additional seats, explicit monthly/annual price versions. Do not infer annual discounts from prototype labels or treat its 50-seat UI cap as policy.
- Enterprise: explicit contract price/seats/quota and expiring audited overrides, never implicitly unlimited.
- Internal states cover free-active, paid-incomplete/pending, active, trialing only if approved, past_due, unpaid/suspended and cancelled/expired. Store provider-native state separately and map through explicit policy.
- Renewal advances covered period once using verified provider evidence. Payment failure enters past_due; proposed seven-day grace, then no new predictions with agreed read/export access preserved. Retries cannot extend grace indefinitely.
- Default cancellation at period end. Immediate cancellation/refunds need separate policy. Downgrade/seat reductions take effect next period; require owner selection/release when allocations exceed new capacity. No automatic deletion of engineering history; over-limit read-only behavior explicit.
- Proposed seat rule: all active members including viewers/owner consume seats; pending invites do not reserve. Acceptance locks current subscription and allocates atomically. Suspension/removal releases via same service. Owner retains a seat; concurrent acceptance cannot oversubscribe.
- Access = active account + membership + permission + feature entitlement + required seat + quota. Recheck atomically on admission. Already admitted jobs finish unless security revocation requires cancellation; removed members cannot retrieve results.
- Reserve quota on job admission, consume once on success, release once on terminal failure/cancellation. Retries reuse job/reservation. Record original quota window for late completion; annual billing may have monthly usage windows. Reconcile orphan reservations and ledger inconsistencies.

### Future provider boundary, disabled now

No live provider, checkout or payment integration here. Provider choice depends on merchant geography, currencies, settlement and tax/invoicing obligations. [Stripe webhook guidance](https://docs.stripe.com/webhooks) is a reference for delivery semantics, not a provider selection.

Later: server resolves change-request price -> provider request with idempotency key -> pending state. Browser return page only fetches status. Provider webhook verifies SDK signature/timestamp against raw bytes, resolves stored provider mapping, inserts UNIQUE(provider,event_id) inbox and acknowledges only after durable receipt. Worker locks subscription, retrieves authoritative current provider state for ambiguous/out-of-order events, applies idempotent transition + audit/outbox + processed state transactionally. Handle semantic duplicates with distinct event IDs. Bounded backoff/dead-letter alerts and scheduled reconciliation repair missing events through the same service. Refund/dispute/cancel behavior explicit. Unverified callbacks never activate access. Store references, not PAN/CVC or secrets.

## 6. Platform administration

Dedicated `/admin` TanStack layout with server-side session/platform permission checks before loading data. Every API also enforces permissions; frontend navigation is not protection. Org admin has no platform authority. Sensitive reads and mutations audited with actor, target, scope, reason and request/trace IDs. Engineering payload access requires separate support permission; no default impersonation.

| Module           | Proposed endpoint under `/api/v1/admin`                   | Database source / policy                                     |
| ---------------- | --------------------------------------------------------- | ------------------------------------------------------------ |
| Overview         | `GET /overview?from=&to=`                                 | Users/orgs/current subscriptions/jobs/events; overview read  |
| Users            | `GET /users`, `/users/:id`; `POST /users/:id/suspensions` | Sanitized identities/session summaries; read/manage separate |
| Organisations    | `GET /organisations`, `/organisations/:id`                | Lifecycle metadata/counts; org read                          |
| Subscriptions    | `GET /subscriptions`                                      | Current state/plan/seats; subscription read                  |
| Billing overview | `GET /billing/overview`                                   | Settled payments/refunds by currency; billing read           |
| Prediction usage | `GET /prediction-usage?from=&to=&orgId=`                  | Jobs/ledger, failures/latency/model; operations read         |
| Model operations | `GET /models`; `POST /models/:id/activation-requests`     | Supplied registry only; reviewed activation                  |
| Audit logs       | `GET /audit-events`                                       | Restricted append-only ledger; audit read                    |
| System health    | `GET /health`                                             | DB/queue/inference status and freshness; operations read     |
| Settings         | `GET /settings`; `POST /settings/change-requests`         | Nonsecret typed settings; high-risk approval/step-up         |

Aggregates include UTC range, `asOf`, definitions and freshness/completeness. Define users as nondeleted, active users as distinct validated activity within range, organisations by lifecycle, subscriptions as current by plan/state, usage as actual admitted/succeeded/failed jobs and consumed units. Errors come from recorded safe application events. Empty DB yields zero/empty; missing source yields unknown/unavailable. Never hardcode production statistics. Revenue separates gross/refunds/net and currency; no mixed-currency sum. Defer MRR until price/tax/proration semantics approved. Indexed SQL first, reconciled rollups later. Cursor pagination, bounded filters and admin rate limits mandatory.

## 7. Monitoring and audit

Propose Pino JSON logs, AsyncLocalStorage request context and early-loaded OpenTelemetry instrumentation. Generate or validate bounded request IDs; propagate trace context SSR -> API -> worker -> Python if supported. Job IDs bridge asynchronous work. See [OpenTelemetry instrumentation](https://opentelemetry.io/docs/languages/js/instrumentation/).

| Trigger                                                 | Collection                                                    |
| ------------------------------------------------------- | ------------------------------------------------------------- |
| Registration, login success/failure, reset/recovery/MFA | Auth hooks -> sanitized security/application events           |
| Organisation creation, invites/member/role changes      | Business transaction -> audit + outbox                        |
| Subscription/seat/entitlement changes                   | Transaction -> audit, billing-event reference                 |
| Prediction request/start/completion/failure             | Durable job lifecycle, ledger and safe events                 |
| API/SSR errors                                          | Sanitized event/log/span with request ID                      |
| Admin reads/actions and denied privileges               | Restricted audit/security events                              |
| Health                                                  | Probes, metrics, deployment markers, health-transition events |

Allowlist log fields: timestamp, severity, service/version/environment, route template, method/status/duration, safe error code, request/trace/job IDs, access-restricted pseudonymous actor/tenant IDs. Never log passwords, request bodies, cookies, Authorization, session/reset/invite tokens, URL queries, DB URLs, mail, payment secrets/raw provider payloads or engineering inputs/results. Disable SQL parameter/body capture; sanitize exception messages/stacks/causes, including SSR error capture. Route templates avoid high-cardinality metric labels. IP/device metadata needs limited access/retention.

Audit inserts commit with mutations and fail them if persistence fails. Runtime has append-only audit rights; separate archive/retention role. Optional immutable external archive follows enterprise requirements. Failed/denied events use independent writes after rollback. Transactional outbox retries sink delivery; console output is not business audit.

Minimal public `/health/live`; protected/internal `/health/ready` checks DB/schema readiness. Unsupplied inference reports not configured/unavailable, never healthy. Track API errors/latency, DB pool, job/outbox age, retries/dead letters, quota rejections, auth abuse and webhook reconciliation lag. Inference unavailability need not disable account/workspace readiness. Protect diagnostics/metrics and separate environments. Alert thresholds/SLOs, backup/PITR, restore drills and RPO/RTO require operator approval and measurements.

## 8. Revised project structure

Proposed paths only; build incrementally after approval.

```text
apps/api/
  src/
    server.ts                 # listener/lifecycle/graceful drain
    app.ts                    # application factory, no listen side effect
    worker.ts                 # same-codebase job/outbox process
    config/env.ts
    infrastructure/
      db/                     # pool, transaction, tenant context
      auth/                   # supported library configuration/adapter
      logging/                # request context, redaction
      telemetry/              # early OTel bootstrap
      mail/
      billing/                # disabled until separately approved
      inference/              # private adapter, deadlines/validation
    http/
      middleware/             # session, tenant, CSRF, limits, errors
      router.ts
    authorization/            # separate org/platform policies
    modules/
      identity/
      organisations/
      invitations/
      subscriptions/
      assets/
      assessments/
      predictions/
      administration/
      audit/
      operations/
    shared/                   # small generic utilities only
  db/
    schema/
    migrations/               # only after schema/DDL approval
  tests/
    integration/              # real PostgreSQL, runtime roles
    fixtures/                 # synthetic tenants, no substitute model
packages/contracts/src/
  types/                      # preserve compatibility/demo types
  schemas/                    # public runtime request/response DTOs
  index.ts
```

Each feature starts with `routes.ts` (HTTP translation), `service.ts` (use cases/transactions), `domain.ts` (invariants), `repository.ts` (persistence), `schemas.ts` (validation refinements), `policy.ts` and colocated tests. Add subfolders only with size. Controllers do not query DB or activate subscriptions. Services receive explicit authenticated context and dependencies. Infrastructure implements integration interfaces. Public contracts never import DB/credential/configuration types. Compose dependencies in app.ts; avoid circular imports and oversized shared abstractions.

## 9. Prioritised implementation milestones

Every milestone is a separate reviewable change. Dependencies are ordering, not authorization to execute all work. Schema application requires reviewed physical schema/DDL approval.

| Milestone                  | Objective / affected files                                               | Dependencies                  | Acceptance criteria / tests                                                                                                                            | Deliverables                                                                        |
| -------------------------- | ------------------------------------------------------------------------ | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| 0: Review                  | This proposal                                                            | None                          | Required domains/risks and decisions documented; docs-only diff                                                                                        | Architecture for approval                                                           |
| 1: Runnable foundation     | API manifests/build, app.ts/server.ts, config, HTTP/logging, README/ADRs | Framework/deployment approval | Dev starts; emitted Node artifact runs; graceful shutdown; startup rejects placeholder secrets/demo; request-limit/origin/parser/redaction/error tests | Health-only API, reproducible build and deployment guide                            |
| 2: Schema/auth spike       | db/schema, auth adapter spike, contracts/schemas, schema/RLS ADR         | 1; auth/DB/tenancy choice     | Verify library schema and transaction support; review FK/RLS/schema design; no production migration execution                                          | Physical schema/ERD, draft SQL, adapter results, explicit DDL review gate           |
| 3: Persistence/isolation   | DB transactions/repos, reviewed migrations, integration fixtures         | 2 plus schema/DDL approval    | Disposable/local DB first; actual runtime-role RLS tests: A/B, missing context, cross-tenant FK, rollback/pool reuse; restore/backout reviewed         | Tested roles/schema and migration runbook; production migration separately approved |
| 4: Real auth               | Identity/auth/mail, frontend auth-client seam and existing routes        | 3; mail/MFA/domain decisions  | Registration/verification/login/logout/reset/revocation, enumeration, distributed rate limiting, CSRF, suspension/MFA tests; production demo gate      | Auth flow without redesign and recovery runbook                                     |
| 5: Organisations/invites   | Org/invite/policy modules, membership/seats, workspace selector          | 4; seat rules                 | Atomic owner/free tenant; multi-org switch; wrong-recipient/expiry/replay/escalation/concurrent-capacity tests; last-owner protection                  | Real tenancy/RBAC                                                                   |
| 6: Engineering persistence | Assets/assessments, DTOs, workspace API seam                             | 5                             | Tenant CRUD, units/ranges, immutable submissions, viewer write denial/conflict/isolation tests; no fabricated outputs                                  | Persisted assets/assessment provenance                                              |
| 7: Entitlements/usage      | Subscriptions/catalogue/seats/ledger/policies                            | 5; commercial approval        | Min-two team, current uniqueness, concurrent seat/quota, idempotency, rollover, grace/cancel/downgrade tests using explicit fixtures                   | Backend authority, no live provider                                                 |
| 8: Admin/observability     | Protected /admin/API modules, audit/outbox/OTel, SSR context             | 4–7; admin policy/bootstrap   | Org admin denied platform routes; MFA freshness; audit/redaction; aggregates match seeded DB, empty/unavailable cases                                  | Database-backed console and operations runbooks                                     |
| 9: Supplied inference      | Job worker/adapter/model registry, owner integration docs                | 6–8; supplied model/contract  | Owner fixtures/envelope/units/output validation; deadline/retry/lease crash/idempotency/quota tests; explicit unavailable response                     | Versioned private integration and model rollback                                    |
| 10: Billing sandbox        | Provider adapter/inbox/reconciler/change requests                        | 7–8; provider approval        | Invalid signature/replay/duplicate/out-of-order/missed-event/refund tests; callbacks cannot activate; reconciliation passes                            | Sandbox integration; live enablement requires later approval                        |

Milestones 6/7 can be reviewed independently after tenancy. Model work waits for owner artifacts; other foundations can proceed. No automatic commit/push. Production promotion is not implied by local acceptance.

## 10. Open decisions requiring approval

1. Express modular monolith; PostgreSQL + pg/Drizzle subject to adapter/RLS spike; Node hosting and same-origin proxy alongside current Cloudflare frontend target.
2. Better Auth operated by FAIP versus managed Auth0; email provider/domain; verified-email/session/MFA/recovery rules and initial administrator procedure.
3. Logical schema/RLS/DB roles, personal workspace as organisation, owner role and multi-membership model. Review physical auth schema and SQL before any migration application.
4. Seat consumption/invite policy; free real-model access; feature/quota catalogue/windows; approved monthly/annual prices/currencies; grace/cancellation/downgrade/read/export rules. Prototype pricing is not contractual.
5. Platform permission matrix, sensitive approval/support boundaries, audit visibility and privileged provisioning ownership.
6. Hosting/data/mail/telemetry regions/vendors, retention/erasure/legal holds, backups/RPO/RTO, operational ownership and SLOs.
7. Future payment provider after merchant/tax/settlement review; sandbox then separately approved live enablement.
8. Model owner supplies artifacts, runtime dependencies, exact features/units/envelope, output semantics/calibration evidence and reference fixtures. Current prediction interfaces remain provisional.

Recommended next scope after approval: milestone 1 only. Stop here: no backend implementation, database access/migrations, auth provisioning, frontend rewrite, substitute Python model, live payments, data deletion, commit or push.

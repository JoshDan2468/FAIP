# FAIP architecture — Phase 5

Express 5 modular monolith, TypeScript/Zod, Drizzle/node-postgres, PostgreSQL and Better Auth. Phase 3 tenant isolation is preserved; Phase 4 adds restricted identity operations and real browser/server sessions. Python is an independent private service containing the supplied legacy hydrate pipeline; no public assessment integration is enabled.

```text
React / TanStack Start -> same-origin /api credentialed client
  server session guards -> fixed internal API URL / request cookie only
Express
  /api/auth -> Better Auth -> restricted identity pool
  /api/v1 -> validated session -> verified account/membership
          -> scoped tenant transaction -> restricted tenant pool
PostgreSQL / FORCE RLS
  preserved user UUIDs, tenant tables, audit
  auth accounts/sessions/verifications/rate limits, explicit platform grants
```

Existing design/components remain; auth forms now call the backend, /app and /onboarding validate sessions server-side, and verification/recovery routes are added. No localStorage credentials or browser role authority remain. Company registration creates only a verified identity; it does not invent a company workspace or grant administrative rights. Phase 5 adds explicit organisation onboarding and management; see [organisations](organisations.md).

The web Nitro target remains Cloudflare. Deploy the Node API separately behind a same-origin HTTPS proxy that forwards cookies and never caches private responses. Vite supplies the local /api proxy. SSR forwards only the current request cookie to fixed server-only API_INTERNAL_URL. No shared module-level session state. No deployment is performed here.

`app.ts` is an injectable factory that composes middleware and routers; `server.ts` validates environment and database roles, then starts/drains the listener and pools. All HTTP endpoints live in `apps/api/src/routes/`, with versioned routes composed in `routes/index.ts`. Auth endpoints are in `routes/auth.routes.ts`; profile/session endpoints are in `routes/profile.routes.ts`; signed webhooks are in `routes/webhooks.routes.ts`. Business services, repositories, workers and authorization policies remain in `modules/`. `config/application.ts` defines injectable application dependencies. See the [folder structure and endpoint map](project-structure.md) for placement conventions.

Better Auth maps onto existing users rather than duplicating IDs. A trigger synchronizes its boolean verification flag with existing email_verified_at. Its non-owner identity DB role has no tenant-table access and cannot change account status or platform grants. The separate tenant role retains all Phase 3 policies, verified account/membership checks, transaction-local context and scoped business access. All ten tables ENABLE/FORCE RLS. Identity/session storage privileges do not bypass tenant isolation.

Platform grants are separate from persona and organisation membership. Provisioning requires an explicit verified user UUID and privileged local operator access, with transactional audit. /api/v1/admin/access checks current grant/revocation and a five-minute fresh session, and now returns only the Phase 6 reporting.read capability. Phase 6.1 adds maintained-library MFA; dual approval and protected admin mutations remain future work.

Migrations remain explicit, journalled, advisory-locked and local-only; no production DB is contacted. The original Phase 3 reports remain historical records. See [authentication](authentication.md) for the technology comparison, core schema, endpoints, SMTP/local testing, security model, rollback approach and deployment constraints; [database foundation](database-foundation.md) retains the base tenant setup; the [proposal](backend-platform-foundation-proposal.md) describes the wider target architecture.

Subscriptions, payments, engineering persistence, supplied inference integration and full platform administration are not implemented by Phase 4. npm workspaces remain apps/* and packages/*; Python stays outside npm. Shared runtime DTO schemas remain additive to legacy demo interfaces.

## Organisation management

Phase 5 adds a central permission matrix and scoped write services, with organisation-row locking, current actor checks and atomic audit. Creation/owner assignment and invitation acceptance use narrow database functions. A non-login, non-table-owner policy role resolves membership checks without recursive RLS; all existing FORCE policies remain. Platform grants never imply tenant membership. See [organisation security/lifecycle](organisations.md) and [completion evidence](phase5-completion.md). Workspace routes use current request sessions and URL tenant IDs, clear private caches on switching, and never trust tenant headers. No subscriptions are created by onboarding.

## Supplied Python model migration

The [model-owner validation gate](model-owner-validation.md) records the unapproved engineering contract and remaining scientific/transport blockers. No customer-facing inference or assessment workflow is activated by that review.

`services/inference` now holds the copied active legacy model pipeline, verified artifacts (local/Git-ignored), strict raw input schemas, internal FastAPI lifecycle/health/readiness/predict and regression tests. React continues to call only Node. A prepared server-only Node adapter can call a fixed internal Python origin with an independent service token, timeout and validated output; no public route invokes it yet. Existing sessions, tenant permissions, organisations and RLS are unchanged. Python has no access to application identity or tenant database tables.

The legacy backend and frontend disagree on several units. Preserve raw model behaviour and require owner confirmation before mapping engineering inputs or creating persistent assessments. Model artifacts and calculations are not retrained or converted. See [migration inventory and limitations](model-migration.md) and [service setup](../services/inference/README.md). Private networking/encrypted transport and a production operations plan remain separate work; bearer authentication is not mutual TLS.

## Phase 6 platform reporting

The dedicated /admin layout and every admin API require a current explicit platform grant, active verified identity and a five-minute fresh session. Phase 6.1 adds session-bound MFA; all privileged mutations still stay disabled pending their own authorisation controls. Static reporting functions run as a separate non-login, non-table-owner, NOBYPASSRLS role with narrow grants and explicit policies; they do not amend normal tenant access. Sensitive reads commit with sanitized audit receipts. No model or billing operations are connected. See [Phase 6 implementation, definitions and security findings](phase6-completion.md).

## Phase 6.1 security hardening

Maintained Better Auth TOTP/recovery flows add encrypted factor storage and server-only, current-session verification evidence under FORCE RLS. Both API and static reporting functions require that evidence and fresh password authentication. Runtime/identity readiness now rejects combined/partial overprivilege. The frontend handles challenge/setup in memory; model and business security boundaries remain unchanged. See [security report, residual advisories and production blockers](phase6-security-hardening.md).

## Phase 7A subscriptions

The internal billing domain uses versioned plans, current organisation subscriptions, membership seat allocations, versioned entitlements and an unused-by-execution usage ledger. FORCE RLS and a restricted non-login billing function owner protect writes; active membership changes and configuration share organisation locks. Owner configuration derives Free or pending activation and never activates paid access. Read-only administrator subscription reporting retains database-backed fresh MFA and audit receipts. Payments and customer predictions remain disabled. See [Phase 7A implementation and limitations](phase7a-subscription-foundation.md).

# Phase 3 database and API foundation

Historical foundation notes: Phase 4 now integrates Better Auth and adds the separate restricted identity role and migrations 0003/0004. Use [authentication setup](authentication.md) for current configuration, local email testing and session behavior; Phase 3 statements about an unselected provider describe its original completion state. The tenant-runtime setup and isolation remain in effect.

## Decisions and scope

Express 5 modular monolith, PostgreSQL and Drizzle with node-postgres implement the approved foundation direction. Drizzle was chosen after the user's instruction to select the professional, maintainable option: it preserves visible SQL/RLS and fits existing TypeScript/Zod conventions without an additional application framework. [Drizzle PostgreSQL support](https://orm.drizzle.team/docs/get-started-postgresql) documents the adapter. Prisma remains a valid alternative but would introduce a separate schema/generation layer with no benefit for this small initial schema.

Authentication-provider selection is still outstanding. Better Auth is the architecture recommendation; managed Auth0 is the alternative. No provider-specific accounts, sessions, credentials or verification tables are created. Users are domain identities with DB-generated UUIDs, compatible with a future explicit provider identity mapping. Provider-specific migrations must follow its supported schema. No passwords are stored anywhere in this backend.

No subscription, asset, assessment, prediction, admin-dashboard or payment implementation is included. The old unreachable inference proxy scaffold was removed from the server entry; inference interfaces/owner documentation remain provisional and no inference route is exposed. The frontend is unchanged and still uses its clearly non-production browser demo.

## Local PostgreSQL setup

Requires Node 22.16+ (verified with 24.9), npm, and Docker Desktop with the Linux engine running, or a separate local PostgreSQL 18 server. npm workspaces run scripts from the workspace directory.

1. Run `npm install` at repository root.
2. Generate two independent local passwords (for example `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` twice). Store locally; never commit them. Hex values do not need URL encoding; other passwords must be encoded in connection URLs.
3. Set `POSTGRES_PASSWORD` in your shell to the owner password, then run `docker compose -f compose.database.yml up -d --wait`. Port 5432 binds to loopback. Persistent named volume is retained when the container stops. Do not use `down -v` unless intentionally disposing of that local data.
4. Copy `apps/api/.env.example` to `apps/api/.env.local`. Set `DATABASE_MIGRATION_URL` with the owner password. Set `LOCAL_RUNTIME_PASSWORD` with the separate runtime password. Set `DATABASE_URL` to the same runtime password for `faip_app`. Enable `ALLOW_LOCAL_MIGRATIONS=true` only for the explicit local setup commands.
5. Review `apps/api/migrations/*.sql`, then run `npm run db:migrate --workspace=@faip/api`. Run `npm run db:local-user --workspace=@faip/api` once to create the unprivileged login. The latter refuses to change an existing role/password.
6. Restore `ALLOW_LOCAL_MIGRATIONS=false`; optionally remove owner credentials from the app's local file after setup. Run `npm run dev --workspace=@faip/api`.

Default API origin: `http://127.0.0.1:4000`. Liveness: `/api/v1/health`; DB/runtime readiness: `/api/v1/health/ready`. Frontend can continue with root `npm run dev` independently. No database/user/data seeding endpoint exists. No real login is available yet, so protected routes return 401 under the shipped configuration.

If Docker is unavailable, `npm run test:integration --workspace=@faip/api` starts a **real disposable embedded PostgreSQL 18** cluster, runs migrations and tests, stops it and removes only its own temporary directory. It never reads DATABASE_URL or an existing database. Embedded binaries are a development-only dependency and require platform package install scripts; restricted CI can instead provision an approved equivalent test runtime in a later change. Do not use the embedded test setup as production hosting.

## Configuration and startup

`src/config/env.ts` validates at startup without logging supplied values. Node's local-env loader preserves existing shell values. The HTTP app consumes only runtime settings, not migration credentials. No default DB credentials or session secrets exist. HOST defaults to loopback; PORT must be an integer 1–65535; FRONTEND_ORIGIN must be an exact HTTP(S) origin. Body size 32 KiB, DB statement timeout 5 seconds, connection timeout 3 seconds. The runtime rejects table ownership/superuser/BYPASSRLS during readiness. Staging/production startup is deliberately refused while authentication is unconfigured.

API scripts:

| Command in `@faip/api` | Behavior                                                                     |
| ---------------------- | ---------------------------------------------------------------------------- |
| `dev`                  | TypeScript watch process                                                     |
| `build`                | esbuild Node ESM artifact at dist/server.js; bundles shared source contracts |
| `start`                | Runs compiled artifact; no TypeScript loader needed                          |
| `typecheck`            | Strict API TypeScript check                                                  |
| `db:generate`          | Offline Drizzle schema diff; inspect generated SQL before use                |
| `db:migrate`           | Explicit opted-in local-only migration runner                                |
| `db:local-user`        | Explicit local-only runtime login setup                                      |
| `test`                 | HTTP/config/lifecycle unit tests without a running DB                        |
| `test:integration`     | Disposable PostgreSQL migrations/constraints/RLS/HTTP integration            |

Migrations use the Drizzle journal and advisory lock. Runtime startup never applies them. Migration/setup scripts reject non-loopback hosts, query-string host overrides, arbitrary database names and staging/production NODE_ENV. Only `faip_dev` and randomly named `faip_test_<hex>` databases are accepted. There is no production migration command. Loopback checks are an accidental-target guard, not a defense against an operator deliberately tunneling a production database.

Migrations are forward-only. Never edit applied files on a persistent database; produce a reviewed corrective migration. Back up local data before schema changes. Existing data is not dropped by these migrations. Production backup/restore/deployment approvals remain future work.

## Schema

| Table                    | Purpose and constraints                                                                                                                                                                                           |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| users                    | DB UUID, normalized unique email, bounded display name, active/suspended/disabled, optional verification timestamp, created/updated timestamps                                                                    |
| organisations            | DB UUID, bounded name, active/suspended/archived, created/updated timestamps                                                                                                                                      |
| organisation_memberships | DB UUID, user/org restrictive FKs, unique (org,user), organisation-only owner/admin/engineer/viewer enum, membership status, invitation/acceptance times; active requires acceptance                              |
| organisation_invitations | DB UUID, tenant ID, normalized email, tenant-scoped inviter FK to (org,user) membership, bounded role with no owner grant, status/expiry/acceptance, unique 64-hex token digest, one pending invite per org/email |
| audit_events             | DB UUID, actor/optional org restrictive FKs, explicit platform/org scope check, action/target, DB timestamp, bounded allowlisted metadata; immutable append-only                                                  |

Users are platform-level domain identities; the other business entities are tenant-owned. Audit events explicitly support either scope; runtime cannot insert/read platform events. There is **no platform role column** and an org owner/admin has no platform authority. Future platform grants need a separately protected model.

Indexes cover user membership lookup, tenant composite FK/uniqueness, invitation inviter/acceptor/expiry, audit actor and tenant/time. Database triggers maintain updated_at. Invitation acceptance requires both accepted identity/time, an in-window acceptance timestamp and accepted status; other states require both null. Pending expiry must be processed before re-inviting; no time-dependent partial index predicate. Future invitation issuance must use a maintained library or cryptographically random token with only its digest persisted; token issuance/acceptance/email APIs are intentionally absent this phase. Runtime cannot read digest columns.

Audit repository validates exact metadata keys (`requestId`, `outcome`, `reasonCode`), formats and codes; SQL constrains scope/action/key set/size/value formats. No freeform payload or engineering input is allowed. Runtime has INSERT and policy-restricted SELECT, never UPDATE/DELETE; a trigger also rejects mutation. Business mutations must append audit in the same future transaction. Current business routes are read-only; this is not a full authentication-event/outbox/telemetry implementation.

Retention is documented in the architecture proposal and remains subject to approval. This milestone runs no deletion/retention worker. Identity erasure, legal holds, audit archive and backup expiration require later policy decisions.

## Tenant isolation

All five tables ENABLE and FORCE RLS. `faip_runtime` is a NOLOGIN, non-owner group without superuser/BYPASSRLS/DDL/role-management privileges. `faip_app` is a separate local login inheriting only that runtime access. The local compose owner is privileged for setup only and never used by the API. No SECURITY DEFINER or RLS-bypass helper is needed.

The future provider supplies a validated server identity. `withIdentity` checks out one connection, begins a read-only transaction and sets transaction-local user ID, clearing tenant ID. RLS permits only the caller's user and own memberships. An active verified account is required. `withOrganisation` checks active membership before setting the tenant ID on that same transaction. Tenant policies also require active membership, so guessing a tenant ID cannot reveal an organisation even if a repository omits its predicate. Invitations/audit reads require owner/admin membership. Own-membership discovery avoids recursive policies and does not expose a team roster. Runtime has no business INSERT/UPDATE/DELETE privileges in this read-only milestone.

COMMIT/ROLLBACK clears context; rollback failure destroys the pooled connection. No session-level tenant SET, global tenant state, browser role/header authority or skipTenant flag. RLS does not protect a fully compromised runtime that can impersonate arbitrary identity context; no raw SQL interface is exposed. See [PostgreSQL RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) and [single-client transactions](https://node-postgres.com/features/transactions).

## Authentication boundary and frontend migration

`AuthenticationService.resolveIdentity(Request)` must validate a real provider session and return internal `{userId,sessionId,expiresAt}` or null. UUID/schema/expiry validation occurs before DB access; local account status/verification and membership are authoritative. Shipped adapter returns null. Test adapters are passed only through application-factory dependency injection; there is no env-selected demo adapter or identity-header fallback.

Next milestone selects Better Auth or Auth0, establishes provider mapping/tables and cookie/session/CSRF/rate-limiting/email/recovery/MFA behavior. Session IDs are not returned from `/me`. Preserve existing UI while replacing mock-auth and localStorage calls with a credentialed typed API client. Use one production origin via edge proxy, forward only request-scoped cookies in SSR, clear tenant-scoped query caches on switch/logout, and never expose provider/DB secrets in VITE variables. No browser mutation endpoints are implemented yet; CSRF protections are required before adding any.

## Security and remaining production work

Helmet headers, disabled X-Powered-By/proxy trust, exact CORS origin, bounded JSON, server-owned request IDs, private/no-store responses, HTTP deadlines, bounded DB queries and safe centralized errors are implemented. Logs allowlist method/route template/status/timing/ID/error code, without URL queries, bodies, headers or raw exception/database details. SIGINT/SIGTERM drain HTTP before closing pool, with forced HTTP deadline. Production deployment, distributed abuse limits, real auth, admin MFA/permissions, outbox, OpenTelemetry, alerts and retention automation remain outside this phase.

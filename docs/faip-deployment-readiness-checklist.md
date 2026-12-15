# FAIP deployment readiness checklist

## Current decision

**Persistent development readiness: blocked. Deployment readiness: blocked.** This review did not apply migrations, restore a database, change credentials/authentication, or deploy anything.

Read-only inspection of local `faip_dev` found PostgreSQL 18.6 at `127.0.0.1:5432`, migration history through 0021, and pending 0022–0024. The four scenario/assessment/approval tables introduced by those migrations are absent. The runtime readiness predicate returns unavailable. Its expected schema check was tightened in this task to include both 0022 scenario tables and their validation function; a disposable PostgreSQL regression proves a missing scenario table fails readiness.

The configured `faip_owner` login owns `faip_dev` and can create in `public`, but is not superuser, does not have `CREATEROLE`, and is not a member of `faip_org_policy`. It is insufficient for the pending role/function ownership operations. In addition, unmodified migration 0024 requires an admin execution path because its policy-role membership guard conflicts with the automatic admin membership a non-superuser CREATEROLE role receives when creating the new roles. Do not enable the migration opt-in or run `db:migrate` with the existing account.

## Verification completed in this review

- Disposable PostgreSQL 18 migration/integration suite: **135 passed**, including the complete 25-migration chain, repeat application, execution security cases, and a regression that makes `/api/v1/health/ready` return 503 when a required scenario table is absent.
- API TypeScript check and lint: passed.
- Root API/web production build: passed. Vite/Rolldown emitted existing dependency warnings about module-level `use client` directives.
- Local API environment schema validation: passed without printing values. Local inference-service credentials/configuration were not present in the checked files; no service was started.
- Persistent `faip_dev` audit was read-only. No persistent migration, backup, restore, role/configuration change or deployment was performed.

## Migration and backup gates

- [ ] 0022, 0023, 0024 applied in journal order to a new disposable PostgreSQL 18 database. **Verified:** full clean migration path passed in the embedded integration suite (25 migrations). Repeat application passed.
- [ ] Representative backup restore tested with the same migration chain. **Not verified:** no representative FAIP backup was found. The unrelated Books exercise SQL is not suitable.
- [ ] Complete `faip_dev` custom dump made using an authorized role that can read FORCE-RLS tables, including `audit_events`.
- [ ] Dump listing verified; restore succeeded into a separate empty `faip_test_<hex>` clone; schema, migration history and counts were compared.
- [ ] DBA approved and verified migration permissions, including function owner transfer to `faip_org_policy` and migration 0024 role creation/grant. Current `faip_owner` does not qualify.
- [ ] After authorized migration, verify journal markers 0022–0024, expected tables/indexes/FKs, FORCE RLS, ownership, grants and `/api/v1/health/ready`.
- [ ] No `trust` authentication rule in the active local PostgreSQL configuration. **Verified absent:** service data directory is `C:\Program Files\PostgreSQL\18\data`; active local/loopback rules use SCRAM-SHA-256. No configuration edit is needed.

See [the migration and recovery runbook](faip-database-migration-runbook.md) for commands and role details. The current repo migration CLI only accepts loopback `faip_dev` or disposable `faip_test_<hex>`; it cannot safely migrate staging/production. A provider-specific, reviewed deployment migration job is a blocker.

## Configuration review (names and status only)

No secret values are included here. Local checks inspected variable names and validated selected formats without printing connection strings, tokens or passwords.

| Component | Checked configuration | Result and action |
| --- | --- | --- |
| Node API | `apps/api/.env.local` exists; database, migration and identity URL formats target local `faip_dev`; Better Auth secret is present, meets its minimum length and is not a recognized placeholder. | Local development config validates its expected structure. The migration opt-in is false. Keep the migration URL out of the API deployment process. |
| Mail | SMTP username/password are paired; secure SMTP is enabled; configured sender is not the example domain. | Local mail configuration appears populated. Production still needs provider-side TLS, sender-domain verification and delivery verification; the deployment provider’s secret store was not inspected. |
| Browser | `apps/web/.env.local` exists; `VITE_API_BASE_URL` and server-only `API_INTERNAL_URL` have URL formats; demo mode is false. | Do not put database credentials or private inference tokens in any `VITE_` variable. |
| Python inference | No `services/inference/.env.local` was found, and no `INFERENCE_SERVICE_TOKEN` was found in the checked process environment. API local config has neither a paired internal inference URL nor token. | This is consistent with prediction execution remaining disabled, but blocks running the private inference service from these local files. Any later internal service needs an independent secret injection, private networking, and manifest-matched artifacts. `INFERENCE_MODEL_DIR` is optional but artifacts must be provisioned securely. |
| Assessment worker | No worker bootstrap, hosted worker, or production enablement was found. The 7C service is dependency-injected, defaults off, denies staging/production and defaults the worker entitlement callback to false. | No customer or internal assessment execution is operational. Keep it disabled until the scientific, commercial and operations gates are approved. |
| Web build target | Vite/Nitro currently builds with the `cloudflare-module` preset; the staging notes discuss Vercel web plus Render API. | Choose and verify one actual hosting target and its runtime adapter, routing, secrets and cookie behavior before deployment. No deployment provider configuration was verified. |

The API process loads its private `.env.local`; the frontend consumes only public `VITE_` settings plus server-side `API_INTERNAL_URL`. Production API configuration must supply `NODE_ENV=production`, `AUTH_PROVIDER=better-auth`, `DATABASE_URL`, separate `AUTH_DATABASE_URL`, a strong `BETTER_AUTH_SECRET`, matching HTTPS `AUTH_BASE_URL` and `FRONTEND_ORIGIN`, and authenticated TLS SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, verified `MAIL_FROM`). `DATABASE_MIGRATION_URL` belongs only in the controlled migration job, never the application runtime. Billing remains separately sandbox-gated and is not part of migration readiness.

The Python service requires `INFERENCE_SERVICE_TOKEN` (at least 32 non-whitespace characters) and its three manifest-matched model artifacts. It defaults the model directory to `services/inference/models`; a clean deployment must provision those ignored artifacts from controlled storage and verify hashes. Bind privately, use network isolation and TLS/trusted encrypted transport. The internal 7A demonstration remains disabled in production. These requirements do not authorize customer execution.

## Deployment checklist

### Database

- [ ] A privileged complete backup and separate restore rehearsal are verified.
- [ ] The exact target DB, cluster, role, version and migration journal are confirmed immediately before change.
- [ ] The authorized migration principal passes the reviewed DDL/role/ownership preflight. It is not an API login.
- [ ] A reviewed staging/production migration mechanism exists. The local CLI is not used for remote databases.
- [ ] Migrations are applied serially under the maintenance/change window; no reset or destructive schema sync is used.
- [ ] Post-migration RLS, ownership, grants, FKs, indexes, readiness and tenant-isolation checks pass.
- [ ] Backup retention, encryption, restore access and recovery owner are recorded.

### API and frontend

- [ ] API and frontend are built from the same reviewed lockfile and target-compatible runtime.
- [ ] Public frontend environment contains only `VITE_` values; `API_INTERNAL_URL` remains server-only.
- [ ] One public HTTPS origin and API routing/rewrite are verified for session cookies, request bodies, CORS and CSRF/origin checks.
- [ ] API uses separate least-privilege runtime and identity database logins with forced RLS checks.
- [ ] Migration/admin secrets are absent from API runtime variables and frontend bundles.
- [ ] `/api/v1/health` and `/api/v1/health/ready` are checked after migration and app rollout.
- [ ] TLS SMTP, verified sender and real mail delivery are checked in the selected environment.
- [ ] Logs and monitoring redact credentials, session tokens and engineering snapshots.

### Inference and assessment execution

- [ ] Scientific owner has approved input metadata, evidence and the exact model version; no such approval is currently recorded.
- [ ] Product/commercial owner explicitly approves entitlement; the existing `model_validation_required` denial remains in effect.
- [ ] Python runtime and model artifacts are provenance/hash verified in a private, read-only deployment.
- [ ] Node-to-Python connectivity and secrets use private service networking and independent secret management.
- [ ] A dedicated worker deployment, shutdown controls, monitoring, retries and a real server-side entitlement recheck are reviewed.
- [ ] No public/customer prediction endpoint or 7A internal-demo production flag is enabled.

## Rollback checklist

1. Stop rollout and pause writes/workers if schema or readiness checks fail.
2. Roll back the API/frontend release first if the previous code is compatible with the additive schema; keep the schema changes in place.
3. Capture a protected snapshot of the failed state and retain logs/metadata without engineering payloads.
4. If restoration is necessary, restore the verified pre-migration dump to a new database, compare data and grants, and use an approved connection cutover. Do not restore over the live database or run `pg_restore --clean`.
5. Account for any writes after the backup before cutover; retain the failed database until the owner approves cleanup.
6. Use a forward corrective migration for a schema defect whenever possible. These migrations have no down scripts.

## Outstanding blockers and next action

1. Persistent `faip_dev` remains at 0021; 0022–0024 are pending and database readiness is unavailable.
2. No administrator credential is available to the current process; a non-interactive attempt as `postgres` found no preconfigured password source. An operator must authenticate locally with the existing authorized admin credential or arrange secure DBA execution. Do not reset credentials or alter `pg_hba.conf`.
3. The configured `faip_owner` cannot create roles and cannot transfer functions to the policy owner. The unchanged 0024 migration requires an admin execution path; do not weaken runtime roles.
4. No representative FAIP backup is available, so restored-backup rehearsal has not been completed.
5. There is no remote migration release job or confirmed deployment target.
6. Private inference and assessment-worker deployment are not configured, and scientific/commercial approvals remain absent.

**Recommended next operational action:** have an authorized PostgreSQL operator authenticate locally using the established administrator mechanism, create a complete protected `faip_dev` backup and verify restoration into a separate disposable clone. Then rehearse 0022–0024 on that clone using the approved migration principal. Do not modify persistent `faip_dev` until those checks and the role-privilege issue are resolved.

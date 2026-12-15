# FAIP database migration and recovery runbook

## Purpose and current status

This runbook covers migrations 0022–0024, a recoverable development-database backup, and the minimum safe migration process. It does not authorize a database change. No migration or restore was run against persistent `faip_dev` during this review.

Read-only inspection of the configured local development database found:

- Database `faip_dev`, PostgreSQL 18.6 on `127.0.0.1:5432`.
- The migration journal contains 22 distinct entries through `0021_engineering_summary_indexes`.
- Migrations 0022, 0023 and 0024 are pending; their four target tables are absent.
- The configured migration login is `faip_owner`. It owns the database and can create objects in `public`, but it is not superuser, does not have `CREATEROLE`, and is not a member of `faip_org_policy`.
- The current runtime readiness check returns unavailable. Do not treat an API build or a disposable-database pass as evidence that persistent `faip_dev` is ready.

The existing `faip_owner` connection is not sufficient for this pending chain: migration 0022 transfers a function to `faip_org_policy`, and migration 0024 creates restricted roles and grants approval-role membership. Do not set `ALLOW_LOCAL_MIGRATIONS=true` and run the current migration command with that login. First obtain an authorized database administrator or a specifically approved migration principal with the capabilities below.

Milestone 8B follow-up (2026-11-22): PostgreSQL client tools are installed, but no authorized administrator connection is preconfigured. A non-interactive `psql -w` connection as `postgres` stopped with “no password supplied”; there is no `PGPASSWORD`, `PGPASSFILE`, default `pgpass.conf` or `PGSERVICE` in this environment. No password was guessed or requested. Consequently no backup, role/global dump, restore or disposable restored-copy migration was attempted.

To authenticate the existing administrator locally without putting a password in the shell command or chat, the operator can run this from a local PowerShell terminal; `psql` will prompt interactively:

```powershell
& 'C:\Program Files\PostgreSQL\18\bin\psql.exe' --password `
  --host=127.0.0.1 --port=5432 --username=postgres --dbname=faip_dev `
  --set=ON_ERROR_STOP=1 `
  --command="SELECT current_database(),current_user,inet_server_addr(),inet_server_port(),current_setting('server_version')"
```

If no authorized credential is available locally, stop and ask the database administrator to arrange a protected connection. Do not reset a password or change server authentication settings.

## Verified order and dependencies

The Drizzle journal orders these migrations strictly after 0021:

| Order | Migration | Dependencies and changes |
| --- | --- | --- |
| 0022 | `0022_operating_scenarios.sql` | Requires the existing organisation, user, asset and tenant-policy schema. Adds `operating_scenarios` and `operating_scenario_revisions`, validation, tenant foreign keys, indexes, revision triggers and forced RLS. |
| 0023 | `0023_persistent_assessments.sql` | Requires 0022 scenario and revision tables, projects, assets, users and audit schema. Adds immutable `engineering_assessments`, the status enum, snapshot checks, tenant-consistency foreign keys, indexes, trigger enforcement and forced RLS. |
| 0024 | `0024_assessment_execution_engine.sql` | Requires 0023 assessments and the existing audit/role infrastructure. Adds execution lease/request/retry columns and indexes, the version-pinned scientific approval table, restricted roles and transition/claim/result functions. |

Static review found no `DROP`, `TRUNCATE`, `DELETE FROM` or destructive table replacement in these three files. The changes are additive, but they still require a reviewed backup and permissions for role and ownership operations. The migration runner applies journaled entries in order and uses a PostgreSQL advisory lock.

## Disposable migration verification

The complete integration suite was run after this review’s readiness-probe change:

```powershell
npm run test:integration --workspace=@faip/api
```

It passed **135/135 tests**. Its harness creates a new embedded PostgreSQL 18 cluster with SCRAM authentication, applies the complete migration journal (25 migrations through 0024), re-applies it to check repeatability, and removes only its temporary directory. It does not read `DATABASE_URL` and does not touch `faip_dev`.

The same migration sequence was **not** tested against a database restored from a representative FAIP backup because none was available in the repository/evidence or the checked local workspace locations. The only nearby standalone SQL candidate was an unrelated Books-table exercise, not a FAIP backup. Restore-based migration rehearsal remains outstanding.

The API readiness check now requires all 23 expected tenant/RLS tables, including both 0022 scenario tables, and the scenario and assessment payload-validation functions. A disposable integration regression drops `operating_scenarios` after the other cases and confirms `checkDatabase` refuses readiness. The persistent `faip_dev` check currently returns unavailable because migrations 0022–0024 are pending.

## Roles, permissions and RLS

Use an approved migration identity that can own and alter the objects created by earlier migrations, change ownership of newly created security-definer functions to their designated NOLOGIN function owner, create the restricted NOLOGIN roles in 0024, and grant the specified approval-role membership. `faip_owner` in the current local configuration does not meet all of these requirements. A DBA must verify the exact provider role semantics before any target migration; do not grant role-management privileges to `faip_app` or `faip_auth_app`.

The exact unmodified chain has an additional constraint: PostgreSQL requires the current user to be able to `SET ROLE` to a new function owner when changing function ownership. Migrations 0022/0023 transfer functions to `faip_org_policy`, but the current `faip_owner` is not a member of that role. Migration 0024 creates `faip_assessment_policy`, `faip_assessment_worker` and `faip_assessment_approver`; it then rejects membership rows on the policy/worker roles before transferring eight functions to the policy owner. A non-superuser with `CREATEROLE` is automatically granted admin membership in roles it creates, which conflicts with that guard. Therefore the unchanged 0024 migration requires a superuser connection (or a separately reviewed migration refactor); simply granting `CREATEROLE` to `faip_owner` is not a valid workaround. PostgreSQL documents the role-creation and ownership-transfer requirements in [role attributes](https://www.postgresql.org/docs/18/role-attributes.html) and [`ALTER FUNCTION`](https://www.postgresql.org/docs/18/sql-alterfunction.html).

Least-privilege operational strategy for the current files: use the existing `postgres` administrator only for a one-time, approved maintenance/migration session after the protected backup and restore rehearsal; do not change `faip_owner`, `faip_app` or `faip_auth_app` role attributes. Keep the administrator URL out of the API process and remove it from the migration process after the operation. If governance does not permit this one-time admin execution, stop and refactor the migration/ownership choreography in a separately reviewed change before applying it.

Migration 0024 creates PostgreSQL roles, which are cluster-global rather than database-local. For restored-copy rehearsal, restore into an isolated disposable PostgreSQL cluster, not merely a second database in the same persistent cluster. The isolated copy must include the required role/global definitions; secure the globals dump as credential material because it may contain password hashes.

The intended runtime boundaries are:

- `faip_runtime` is a NOLOGIN application group; the `faip_app` login inherits it. It can prepare/read authorized assessments and call only the enqueue function. It cannot directly update assessment state or read/write the scientific-approval table.
- `faip_auth` and `faip_auth_app` remain a separate identity boundary.
- `faip_org_policy` owns the scenario revision function and performs authorized revision/audit writes.
- `faip_assessment_policy` is a NOLOGIN, non-bypass function-owner role with narrowly scoped assessment/audit privileges.
- `faip_assessment_worker` is a NOLOGIN group. A future worker login may call the bounded claim/complete/fail/release/reap functions, but gets no direct assessment, approval or audit-table access.
- `faip_assessment_approver` is separate from application and worker roles. Approval administration remains a controlled operator action, not an application endpoint.

Scenario, scenario-revision, assessment and scientific-approval tables use `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY`. Migration 0024 keeps approval checks inside the policy-owned transition functions. A successful migration must be followed by checks of table ownership, `rolsuper`/`rolbypassrls`, memberships, grants, policies and `relforcerowsecurity`; the disposable integration suite covers these checks.

## Safe backup prerequisites

1. Identify the target interactively using an authorized account: database name, host/port, server version, current role and cluster/data-directory identity. Use a password prompt or an approved secret manager; never put a password in a command, transcript or chat.
2. Use the existing authorized PostgreSQL administrator (`postgres`) or another approved backup principal able to read all rows under FORCE RLS. The configured `faip_owner` is not superuser and does not have `BYPASSRLS`; it previously failed to produce a complete `audit_events` dump. Do not disable FORCE RLS, weaken `pg_hba.conf`, or grant bypass to an application role.
3. Confirm enough protected disk space, use an encrypted/ACL-restricted backup directory, and record the database identity plus backup timestamp separately from the credential.
4. Use PostgreSQL 18 client utilities compatible with the running PostgreSQL 18.6 server. A database custom dump does not include cluster-global roles; preserve role/global definitions separately only when the recovery plan requires it. Treat that separate file as highly confidential because it can contain password hashes.

## Complete backup and restore verification procedure

The following is an operator procedure, not a command run in this review. It uses an interactive password prompt and does not disable RLS.

```powershell
$backupDir = Join-Path $env:USERPROFILE 'faip-secure-backups'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$dump = Join-Path $backupDir "faip_dev-$stamp.dump"
$globals = Join-Path $backupDir "faip-cluster-globals-$stamp.sql"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null

pg_dump --format=custom --verbose --password --host=127.0.0.1 --port=5432 `
  --username=postgres --dbname=faip_dev --file=$dump
if ($LASTEXITCODE -ne 0 -or !(Test-Path $dump) -or (Get-Item $dump).Length -eq 0) {
  throw 'Complete database backup failed; stop before migration.'
}
pg_dumpall --globals-only --password --host=127.0.0.1 --port=5432 `
  --username=postgres --file=$globals
if ($LASTEXITCODE -ne 0 -or !(Test-Path $globals) -or (Get-Item $globals).Length -eq 0) {
  throw 'Role/global backup failed; stop before migration.'
}

pg_restore --list $dump | Select-String 'TABLE DATA public audit_events|TABLE DATA drizzle __drizzle_migrations|TABLE public engineering_assessments'
```

Confirm that `pg_restore --list` exits successfully and includes the audit and migration-journal entries. Do not use `--data-only`, `--exclude-table-data`, `--enable-row-security` or `--no-owner` for the archival dump. If the audit table is empty, confirm its table/schema entry and verify the restored row count rather than assuming an omitted dump entry means complete.

For basic dump verification, restore the database archive to a **new, empty, disposable** database in the same development cluster, never to `faip_dev`. Use a unique name matching the local migration guard, such as `faip_test_<random-hex>`:

```powershell
$restoreDb = 'faip_test_<random-hex>' # replace with a fresh, unique hex suffix
createdb --password --host=127.0.0.1 --port=5432 --username=postgres `
  --owner=faip_owner --template=template0 $restoreDb
if ($LASTEXITCODE -ne 0) { throw 'Could not create a new disposable restore database.' }

pg_restore --password --exit-on-error --single-transaction --verbose `
  --host=127.0.0.1 --port=5432 --username=postgres --dbname=$restoreDb $dump
if ($LASTEXITCODE -ne 0) { throw 'Restore verification failed; preserve the dump and investigate.' }
```

Then compare source/clone counts for the migration journal and representative business tables (users, organisations, projects, assets, audit events, and scenarios/assessments when those tables exist). Verify required constraints, indexes, policies, `relrowsecurity`, `relforcerowsecurity`, and migration marker timestamps. Compare counts only; do not copy engineering values into logs or reports. Keep the clone isolated and drop it only through a separately confirmed disposable-database cleanup after evidence is recorded.

For migration rehearsal, restore both the globals dump and database archive into an isolated temporary PostgreSQL cluster, then apply 0022–0024 to a `faip_test_<hex>` database there. Do not replay 0024 in a second database on the persistent cluster because its role creation is cluster-global. This is currently blocked by the unavailable administrator credential and missing representative backup.

## Safe migration procedure

Before a persistent development migration, require all of the following:

- A complete custom-format backup has been verified by restoring it into a separate database.
- Database identity and the approved migration principal have been checked again immediately before applying.
- The operator has reviewed the exact migration files and confirmed that the target migration history is still 0021.
- A change window prevents API/worker writes during migration, with an operator able to stop the release if post-migration checks fail.
- The principal has the role/ownership capabilities described above. Do not proceed with the current `faip_owner` privileges.

Use an interactive password prompt for a read-only preflight, and compare the returned identity against the approved change record:

```powershell
$migrationRole = Read-Host 'Approved migration role name'
psql --password --host=127.0.0.1 --port=5432 --username=$migrationRole `
  --dbname=faip_dev --set=ON_ERROR_STOP=1 --command="SELECT current_database(),current_user,inet_server_addr(),inet_server_port(),current_setting('server_version')"

psql --password --host=127.0.0.1 --port=5432 --username=$migrationRole `
  --dbname=faip_dev --set=ON_ERROR_STOP=1 --command="SELECT count(*) AS applied_entries,max(created_at) AS latest_marker FROM drizzle.__drizzle_migrations; SELECT rolname,rolsuper,rolcreaterole,rolbypassrls,has_schema_privilege(current_user,'public','CREATE') AS public_create,pg_has_role(current_user,to_regrole('faip_org_policy'),'MEMBER') AS member_org_policy FROM pg_roles WHERE rolname=current_user; SELECT name,to_regclass('public.'||name) IS NOT NULL AS present FROM unnest(ARRAY['operating_scenarios','operating_scenario_revisions','engineering_assessments','faip_scientific_model_approvals']) n(name)"
```

The latest migration marker must map to the reviewed journal entry, and the expected target must be `faip_dev`. In this review the latest marker maps to 0021; the target tables are absent. The current `faip_owner` result has `rolcreaterole=false` and `member_org_policy=false`, so the migration gate fails before running the mutating command.

The established local command is guarded and is the only migration command currently supported by the repository. It accepts only loopback `faip_dev` and randomly named `faip_test_<hex>` targets; the API server never migrates on startup. Run it only after the prerequisites and explicit operational authorization are satisfied:

```powershell
$env:NODE_ENV = 'development'
$env:ALLOW_LOCAL_MIGRATIONS = 'true'
npm run db:migrate --workspace=@faip/api
if ($LASTEXITCODE -ne 0) { throw 'Migration failed. Stop and follow the recovery plan.' }
$env:ALLOW_LOCAL_MIGRATIONS = 'false'
```

The command reads `DATABASE_MIGRATION_URL` from `apps/api/.env.local`; the shell environment takes precedence. For the later approved local migration, inject the authorized administrator URL into the migration process through the approved local secret mechanism before invoking these commands; do not type a password-bearing URL into shell history or expose it in chat. Then reset/remove that process variable and restore `ALLOW_LOCAL_MIGRATIONS=false`. Never point it at a remote or production database. This command was **not run** against `faip_dev` for this task.

After a successful authorized run, verify the journal contains entries for 0022, 0023 and 0024; all 23 expected RLS tables and required functions exist; scenario, assessment and approval tables retain forced RLS; grants and ownership match the role model; `/api/v1/health/ready` succeeds; and a test-only QA workspace can create/reopen a draft/readiness view. Do not insert a scientific approval or run a prediction as part of migration verification.

There is no staging/production migration command in this repository: `migrateLocalDatabase` deliberately rejects non-loopback hosts and arbitrary DB names. Deployment must remain blocked until a separately reviewed migration job/runbook is designed for the chosen managed PostgreSQL provider.

## Recovery and rollback

These migrations are forward-only; there are no down migrations. Preferred rollback is an application rollback while retaining additive database objects, provided the prior app version is compatible. Stop new writes and preserve logs/metadata. Do not run `drizzle-kit push`, reset/sync, `pg_restore --clean`, or restore over the live database.

If data/schema restoration is unavoidable, pause all writers, take a second protected snapshot of the failed state, restore the verified pre-migration dump to a new replacement database, compare data and permissions, and use an explicitly approved connection cutover. Preserve the failed database until the owner approves its disposal. Account for writes after the backup; restoring a stale backup over the current database can lose data.

## Local PostgreSQL authentication check

The Windows PostgreSQL 18 service points to `C:\Program Files\PostgreSQL\18\data`; the default `pg_hba.conf` there has six active local/loopback rules, all `scram-sha-256`, and no active `trust` rule. No `hba_file` override was found in the active configuration. `SHOW hba_file` is restricted for the configured `faip_owner` (`42501`), so the path was verified from the service command line and config files rather than that SQL command. No authentication configuration was changed. No corrective action is required now.

If an authorized operator later finds a temporary `trust` rule, edit only the confirmed active `pg_hba.conf`, remove that specific trust entry, retain/restore the approved SCRAM or certificate method, and reload PostgreSQL configuration through an authorized administrator. Verify parsed entries contain no `trust` (using the privileged `pg_hba_file_rules` view) and confirm a normal password-authenticated connection before resuming work. Do not reset passwords or replace other authentication rules as part of this correction.

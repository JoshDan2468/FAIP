# Phase 5 completion

Implemented locally on `codex/phase5-organisations-rbac`, preserving the existing dirty Phase 3/4 work. A source snapshot and tracked patch were saved before branching at `C:\Users\DANIEL~1\AppData\Local\Temp\faip-phase4-preserved-ZcVwFa`. The user-supplied model directory was excluded from that snapshot and left untouched. No commit, push, production credentials, deployment or production migration was used.

## Delivered

- Atomic organisation/profile/owner onboarding; multi-organisation discovery and URL-selected workspaces; versioned settings.
- Shared owner/admin/engineer/viewer permission matrix, authoritative backend checks and restricted RLS policies.
- Email invitations, digest-only storage, expiry/revocation/status/duplicate handling, intended verified-email acceptance and concurrent single use.
- Member role changes/removal, audited fresh-session ownership transfer, database last-owner protection.
- Responsive creation, overview, settings, team, invitation and workspace-switching interfaces with loading/error/empty states.
- Additive migrations 0005/0006; existing identity provider, user UUIDs, separate restricted roles and FORCE RLS preserved.

The [organisation guide](organisations.md) records the permission matrix, database grants, lifecycle, local onboarding, audit semantics, future seat rules and limitations. [API contracts](api-contracts.md) lists the endpoints. Frontend routes are `/app`, `/app/organisations/new`, `/app/workspaces/$organisationId` and its settings/team children, plus `/accept-invitation`. Authenticated route guards remain server-side; APIs independently authenticate and authorise.

## Verification

Final results: 25 API unit tests, 18 frontend tests and 46 PostgreSQL integration tests passed (89 total). API/contracts/frontend typechecks passed; root API and web builds passed. Root lint passed with zero errors and eight existing React Refresh warnings. Drizzle reported no schema drift; tracked whitespace checks passed with only Git line-ending notices. Public built assets contained none of the checked server environment names (API_INTERNAL_URL, DATABASE_URL, AUTH_SECRET, SMTP_PASSWORD). npm audit remains at 18 moderate and two high findings; no unrelated dependency upgrades were applied.

PostgreSQL tests use actual restricted logins and Better Auth cookie sessions, never an owner connection for application requests. They cover original auth/RLS behaviour plus creation/owner audit, multi-org switching, version conflicts, invitation identity/scope/replay/expiry/reissue/duplicates/concurrency, all roles, last owner/concurrent removals, platform isolation, stale membership, audit rollback and mail failure compensation.

Live browser QA used an isolated disposable database, real cookies and the actual forms. Passed: owner login/create, colleague invitation/acceptance, engineer read-only team, owner role change reflected as viewer on the next colleague load, settings persistence, creation/switching between two organisations, logout and protected-route redirect. At 390×844 the member page measured 390px content width with no page overflow; its screenshot was visually inspected. Desktop screenshot and mobile screenshot were saved outside the repository in the current visualization folder.

Browser QA caught and fixed missing React Refresh hydration configuration and premature invitation-fragment clearing. An automated remount/StrictMode regression verifies the fragment remains recoverable before consumption and is cleared after acceptance. The token was consumed in the disposable fixture; mail contents are never included in product logs or reports.

The browser sessions, QA API/Vite and PostgreSQL were stopped. Automatic approval review blocked deletion of `C:\Users\DANIEL~1\AppData\Local\Temp\faip-browser-qa-EUSRFQ` with the reason "blocked by policy"; that disposable test-data folder remains for manual cleanup. No repository or persistent development database was removed.

## Remaining scope

Mail delivery has compensating revocation rather than durable outbox/retries. Last-owner protection concerns active membership lifecycle; privileged account suspension requires its own operator policy. Ownership freshness uses a five-minute session age rather than MFA. No subscriptions/charges/paid-seat allocation, engineering persistence, model integration or global administration dashboard was added. The existing dependency and lint warnings require separate maintenance scope; see final validation results below.

The next recommended milestone is a separately authorised tenant asset/assessment foundation or approved subscription entitlement design. Phase 6 has not started.

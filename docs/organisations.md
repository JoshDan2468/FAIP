# Organisation onboarding and RBAC

Phase 5 extends the existing Better Auth identity and PostgreSQL tenant foundation. Registration creates an identity; a verified, active user explicitly creates an organisation at `/app/organisations/new`. Creation, initial owner membership and audit event commit together. No subscription is created. `/app` lists accessible organisations; the selected workspace is an explicit URL parameter, never a global session setting or trusted browser header.

## Permissions

The central matrix is `packages/contracts/src/schemas/workspaces.ts`; backend services check it against the current database membership on every request. RLS independently constrains access.

| Capability | Owner | Administrator | Engineer | Viewer |
| --- | --- | --- | --- | --- |
| Read organisation and member directory | Yes | Yes | Yes | Yes |
| Update organisation profile | Yes | Yes | No | No |
| Invite, revoke, change roles, remove members | Yes | Engineer/viewer only | No | No |
| Transfer ownership | Yes, fresh session | No | No | No |
| Future authorised assessment writes | Yes | Yes | Yes | No |
| Future subscription management | Yes | No | No | No |

Assessment/subscription permission names prepare later work; they expose no such operations today. Ordinary role changes and invitations cannot assign owner. Transfer requires a session created within five minutes and an active verified target in the same organisation; it promotes the target and demotes the initiating owner to administrator atomically. Sign out and back in to refresh authentication. Application locks and a database trigger prevent removal/demotion of the last active owner, including concurrent requests.

## Invitations

An owner or authorised administrator sends an invitation through the team dialog. The backend generates 32 random bytes and stores only a SHA-256 digest, with a seven-day expiry. The emailed URL contains the organisation UUID in its query and the secret in a fragment. Fragments do not reach the HTTP server; the acceptance page also sets no-referrer. It retains the fragment until successful consumption so refresh/remount does not lose it, then removes it before workspace navigation. Do not copy invitation URLs into logs, analytics or screenshots. Tokens are never persisted in browser storage, audit metadata or API DTOs.

The recipient signs in with the intended email, verifies their account and reopens the email link. Acceptance requires the intended verified identity, exact organisation and digest, pending/unexpired invitation, and a still-authorised inviter. It locks the organisation and invitation and atomically creates/reactivates membership, consumes the invitation and writes audit. Active/suspended duplicate memberships are rejected; removed memberships may be reactivated. Concurrent acceptance has one winner. Revoked, expired, wrong-email and replayed links fail with a generic unavailable result.

Pending duplicates are rejected case-insensitively. Expired pending records may be replaced by a new invitation. Owners/admins see invitation status, with expired pending rows presented as expired. Cancellation is a soft revocation. Invitations do not grant access before acceptance. Mail is sent after commit; delivery failure attempts to revoke the pending invitation with an audit event and returns 503. There is no durable outbox or automatic retry; ambiguous delivery failures require operator review and a new invitation. Never expose the mail capture mechanism publicly.

## Database and isolation

Apply local migrations using the existing instructions in [authentication.md](authentication.md) and [database-foundation.md](database-foundation.md). Migration `0005_organisation_profiles.sql` adds bounded profile fields, optimistic versioning and nullable creator UUID (legacy creators are not invented). `0006_organisation_rbac.sql` adds scoped write policies, narrowly granted functions, directory projections and last-owner protection. All ten tables retain ENABLE/FORCE RLS; existing identity and tenant logins remain separate non-owner, non-superuser roles without BYPASSRLS.

The helper role `faip_org_policy` is NOLOGIN, NOINHERIT and NOBYPASSRLS. Runtime/identity logins cannot assume it. Explicit policies and limited grants let fixed SECURITY DEFINER functions inspect memberships without recursive RLS. The role does not own tables or retain schema CREATE privilege. Functions fix `search_path=pg_catalog`, qualify public objects, revoke PUBLIC execution, and validate transaction-local authenticated user/organisation context. The identity role cannot invoke onboarding. Runtime cannot insert organisations/memberships directly; atomic functions handle those transitions. Token digests are excluded from runtime SELECT grants.

The API establishes transaction-local context only after validating the real session and current account. Mutations lock the organisation, recheck actor permissions, and append audit in the same transaction. Failure to persist audit rolls back the business change. Profile updates require the current version and reject stale saves with 409. Removal immediately prevents new tenant requests. Platform grants confer no organisation access. Workspace switching clears the private query cache and loads a server-validated workspace. A currently displayed page can remain visible until refresh; every subsequent server action rechecks authority.

Audits record actor UUID, organisation UUID, action, target type/UUID, timestamp and a minimal success outcome. Events cover creation/update, invitation creation/acceptance/revocation, role changes, removal and ownership transfer. They contain no invitation secrets or email payloads.

## Local onboarding and verification

Use the existing Mailpit SMTP setup, verify a test account, open `/app`, create an organisation, then open Team and invite a second test identity. Open that invitation in a separate browser profile with its intended verified account. Exercise settings and the workspace switcher. There is no production email fallback that prints tokens.

For disposable browser QA, from `apps/api` run `node --import tsx src/tests/serve-workspace-qa.ts` in an interactive terminal. It provisions an isolated PostgreSQL cluster and two verified `.example` identities, starts API/Vite on random loopback ports and prints only the frontend URL and temporary inbox file path. The inbox contains secrets: inspect locally, never publish it. Enter `stop` to clean up; the fixture also stops after twenty minutes. The test-only password is in that script. It never uses production credentials or a configured DATABASE_URL. Vite reads server-only API_INTERNAL_URL for its local proxy and includes the React plugin needed for client hydration.

## Future seats

The planned Professional Team starts with two purchased seats; no price, payment provider or allocation policy is implemented. Membership is authorisation, an invitation is an unaccepted offer, and purchased capacity is a separate future subscription entitlement. Neither creation nor invitation purchases/reserves a seat. Before billing implementation, approve which statuses/roles consume seats, pending reservation policy, downgrade/over-capacity behaviour and owner/administrator exemptions. Enforce the approved capacity rule inside the same locked acceptance/reactivation transaction, with independent entitlement records and idempotent billing events. Do not infer purchased capacity from member counts or invitation counts.

## Boundaries

No payments, seat enforcement, global admin dashboard, production rollout, engineering persistence or Python model integration is included. SMTP delivery reliability, MFA/step-up, invitation abuse throttling beyond existing request controls and operational monitoring need a separate production readiness review. Historical Phase 3/4 reports remain historical. See [Phase 5 completion](phase5-completion.md) for actual verification.

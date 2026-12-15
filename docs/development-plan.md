# FAIP development plan

Phase names here follow the current user-requested backend milestone, rather than implying that all older frontend roadmap items are complete.

## Current foundation

- npm-workspace structure and frontend/environment prototype exist.
- Architecture review saved in backend-platform-foundation-proposal.md.
- Phase 3 implements Express runtime, shared validated foundation DTOs, PostgreSQL/Drizzle migrations, five domain tables, FORCE RLS, scoped read repositories, audit storage and local/test DB tooling.
- Phase 4 adds Better Auth, restricted identity DB role, compatible auth tables, verified email/password sessions/recovery, protected frontend routes and explicit platform grant preparation. Browser mock authentication is removed. Staging/production require complete secure configuration.
- See database-foundation.md for actual setup, schema, security, migration/test commands and limitations.

## Phase 4: authentication foundation

Better Auth is selected and integrated without replacing existing user UUIDs or tenant RLS. Signup/login/logout, verification, recovery, expiry/revocation/suspension checks, secure cookies, trusted origins, DB rate limiting and frontend session guards are implemented. Local Mailpit/testing and explicit operator grant tools are documented in authentication.md. Admin operational capabilities remain disabled pending MFA/step-up and approval policy. Production rollout is a separate operational decision.

## Phase 5 delivered

Phase 5 organisation creation, invitation/membership lifecycle, central RBAC and owner invariants are implemented and verified locally. See [completion](phase5-completion.md) and [onboarding](organisations.md). Phase 6 remains unstarted.

## Later independently reviewed milestones

1. Approve the next milestone and capacity policy; organisation authorisation is implemented, paid entitlements are not.
2. Backend-authoritative plans, subscriptions, seats and usage quotas with approved commercial rules; no live payments.
3. Tenant-scoped asset/assessment persistence and immutable provenance, retaining existing frontend components.
4. Separate protected platform permissions/admin APIs/UI, durable event delivery, OpenTelemetry and operations runbooks.
5. Owner-supplied Python model integration only after units/envelope/artifacts/fixtures are supplied. No substitute algorithm.
6. Billing sandbox after provider selection; live activation needs separate approval, verified webhooks, idempotency and reconciliation.

No production deployment, production DB migration, paid activation or automatic commit/push is authorized by completing local Phase 3. Retention/residency/backups/SLO and commercial policies remain open in the architecture proposal. Production promotion requires its own reviewed operational plan.

## Phase 6 delivered locally

Read-only platform reporting, operator directories, audit viewer and health visibility are implemented; see [actual verification and limitations](phase6-completion.md). No privileged mutations are enabled without MFA. Dependency remediation, administrator MFA/step-up/recovery and operational approvals need separately authorised work. No Phase 7 work has begun.

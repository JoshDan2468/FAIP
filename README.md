# FAIP — Flow Assurance Intelligence Platform

Predict the Risk. Protect the Flow.

FAIP is an engineering SaaS project for pipeline flow assurance. Phase 4 integrates Better Auth database-backed registration, verification, login, recovery and protected TanStack Start routes on the existing Express/PostgreSQL tenant foundation. Company workspace management and scientific predictions remain later milestones; no production deployment has been performed.

| Workspace          | Status                                                                                                                              |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| apps/web           | React 19, TanStack Start/Router/Query, Tailwind v4, Vite/Nitro; real auth/recovery forms and server-protected organisation workspaces |
| apps/api           | Express 5, Better Auth, Drizzle/pg, Zod, Pino; verified sessions, tenant reads, restricted identity/tenant roles and PostgreSQL RLS |
| packages/contracts | Existing demo interfaces plus shared runtime foundation schemas                                                                     |
| packages/config    | Documentation placeholder for future shared tooling                                                                                 |
| services/inference | Private copied legacy Python model service; no public assessment integration                                                                |

## Development

Use Node 22.16+ and npm; verified on Node 24.9.0/npm 11.6.0. Install from root with `npm install`.

- Frontend: `npm run dev`; optionally copy `apps/web/.env.example` to `apps/web/.env.local`. Browser `VITE_*` variables are public; never put secrets there.
- Backend: follow [local authentication, database and Mailpit setup](docs/authentication.md), then `npm run dev --workspace=@faip/api`.
- Production-format API artifact: `npm run build --workspace=@faip/api`, then `npm run start --workspace=@faip/api`. Runtime checks require migrated local DB and a non-owner login. Staging/production is blocked while auth is unconfigured.
- Frontend build/preview: `npm run build --workspace=@faip/web`, `npm run preview --workspace=@faip/web`. Root build builds available workspaces.

## PostgreSQL and migrations

Configure independently generated local owner/runtime passwords; no credentials are hardcoded. Docker setup uses `docker compose -f compose.database.yml up -d --wait` with `POSTGRES_PASSWORD` supplied in the shell. See the [step-by-step setup](docs/database-foundation.md) before running commands.

After reviewing SQL and explicitly enabling local migrations in `apps/api/.env.local`:

```sh
npm run db:migrate --workspace=@faip/api
npm run db:local-user --workspace=@faip/api
npm run db:local-user --workspace=@faip/api -- --identity
```

Migration credentials are separate from DATABASE_URL runtime credentials. Migrations never run at server startup and are restricted to local faip_dev/disposable test databases. No production migration command exists. Persistent local volumes are preserved.

## Verification

```sh
npm test
npm run test:integration --workspace=@faip/api
npm run typecheck --workspace=@faip/api
npm run typecheck --workspace=@faip/contracts
npm exec --workspace=@faip/web -- tsc --noEmit
npm run build --workspace=@faip/api
```

API integration tests create a fresh embedded PostgreSQL 18 cluster, apply all migrations, test constraints/RLS and real authentication with separate restricted tenant/identity logins, then stop/remove only that cluster. They never use an existing DATABASE_URL and need no Docker daemon. Mail is captured in memory for tests; local interactive testing uses Mailpit. Root tests run frontend/API unit tests; integration is explicit. `npm run lint` checks both workspaces.

## API and security status

Endpoints under `/api/v1`: GET `/health`, `/health/ready`, `/me`, `/me/memberships`, `/organisations/:organisationId`, `/admin/access`. Better Auth endpoints under `/api/auth` handle signup/signin/signout/verification/recovery. See [contracts](docs/api-contracts.md) and the [auth security model](docs/authentication.md). Browser identity headers and old prototype cookies never authenticate. Tenant reads verify current account/membership and retain FORCE RLS. Organisation roles never grant platform authority. Admin access requires an explicit operator grant and fresh session; no operational admin capabilities are enabled yet.

The plaintext mock-auth module and demo sign-in button were removed. Authentication tokens/passwords are not stored in localStorage, and session tokens are not returned in auth JSON. Remaining marketing demonstrations are not scientific model results. Phase 5 includes organisation onboarding, memberships, invitations and RBAC. No payments, global admin dashboard or public model integration is included.

## Documentation

- [Project folder structure and backend endpoint map](docs/project-structure.md)

- [Architecture and actual implementation boundaries](docs/architecture.md)
- [Authentication architecture, environment, email testing and deployment](docs/authentication.md)
- [API contracts](docs/api-contracts.md)
- [Database schema, local setup, RLS and authentication boundary](docs/database-foundation.md)
- [Current development plan](docs/development-plan.md)
- [Original architecture review and unresolved decisions](docs/backend-platform-foundation-proposal.md)
- [Frontend route specification (planned routes included)](docs/frontend-routes.md)
- [Existing ADRs](docs/decisions.md)
- [Model-owner handoff](services/inference/README.md)

## Organisation onboarding

After local database and SMTP setup, verify your account, open `/app` and create an organisation. Invite colleagues from Team; acceptance requires their intended verified email. See [onboarding, permissions and future seats](docs/organisations.md), [Phase 5 completion](docs/phase5-completion.md) and [API endpoints](docs/api-contracts.md). No subscription is created automatically.

The supplied original Python project is preserved under apps/api/flowassurance_modelv2_1-main. See [model discovery and copy-first migration](docs/model-migration.md) for inventory, raw contract, unit conflicts and verification, and [private inference setup](services/inference/README.md).

## Platform control room

Phase 6 provides a dedicated read-only `/admin` interface for explicitly granted, verified operators with fresh sessions. Every API independently authorises reporting; MFA-dependent mutations remain disabled. See [Phase 6 completion and security findings](docs/phase6-completion.md). No platform privilege is inferred from email or organisation role.

## Security and MFA

Phase 6.1 adds authenticator/recovery management at `/security` and second-factor challenges at `/two-factor`. Platform reports require current-session MFA; administrative mutations remain disabled. Vite/Zod high findings were patched; residual moderate advisories and deployment blockers are documented in [security hardening](docs/phase6-security-hardening.md). No production deployment or billing/model activation is implied.

- [Render backend deployment guide](docs/render-deployment.md)

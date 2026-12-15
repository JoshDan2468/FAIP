# Project structure

FAIP uses a workspace monorepo. Organize executable applications by runtime and shared contracts by responsibility.

```text
apps/
  api/                       Node/Express public API
    src/
      server.ts              Process startup, environment, pools and shutdown
      app.ts                 Express factory and middleware order
      config/                Validated environment and application dependency types
      routes/                All HTTP endpoints and route composition
      middleware/            Request policy, validation, logging and errors
      modules/               Feature services, repositories and domain policies
        admin/               Administrator policy, model demo and provisioning
        assessments/         Assessment execution and restricted demonstration
        audit/               Audit persistence
        auth/                Better Auth configuration, verification and session policy
        memberships/         Membership persistence
        organisations/       Organisation business rules
        subscriptions/       Subscription services, provider adapter and payment worker
        users/               User persistence
      database/              Schema, scoped connections and migration tooling
      integrations/          Mail and internal inference adapters
      shared/                Cross-feature errors, logging and lifecycle utilities
      tests/                 API unit tests, disposable database integration and QA helpers
    migrations/              Ordered SQL migrations (preserve historical filenames)
  web/                       React/TanStack Start application
    src/
      routes/                File-based pages and layouts
      components/            UI primitives and feature components
      hooks/                 Reusable React hooks
      lib/                   Browser/SSR clients and application helpers
      assets/                Bundled application assets
      test/                  Frontend tests and setup
    public/                  Public media, models and textures
packages/
  contracts/                 Shared DTOs, schemas and TypeScript types
  config/                    Shared configuration documentation
services/
  inference/                 Private Python/FastAPI model service and tests
scripts/                     Development and asset-generation tooling
docs/                        Architecture, setup, contracts and implementation records
evidence/                    Captured verification artifacts
```

## Backend endpoint map

Every Express endpoint is defined in `apps/api/src/routes/`. Start with `routes/index.ts` for the versioned API registry and `app.ts` for middleware ordering.

| Route file | Responsibility | Public prefix |
| --- | --- | --- |
| `auth.routes.ts` | Signup, login, logout, email verification, password reset, MFA and compact verification link | `/api/auth/*`, `/api/v` |
| `health.routes.ts` | Liveness and readiness | `/api/v1/health` |
| `profile.routes.ts` | Session status/activity, registration and professional profile | `/api/v1/me/*` |
| `identity.routes.ts` | Current identity, memberships and organisation identity | `/api/v1/me`, `/api/v1/organisations/:organisationId` |
| `organisations.routes.ts` | Workspace creation, management, members and invitations | `/api/v1/organisations/*`, `/api/v1/workspaces`, `/api/v1/me/organisations/*`, `/api/v1/invitations/*` |
| `invitations.routes.ts` | Pending invitation continuation | `/api/v1/invitations/*` |
| `engineering.routes.ts` | Projects, assets, assessments, scenarios and reports | `/api/v1/organisations/:organisationId/*` |
| `subscriptions.routes.ts` | Plans, subscriptions and seat configuration | `/api/v1/*` |
| `billing.routes.ts` | Sandbox billing status and commands | `/api/v1/organisations/:organisationId/billing/*` |
| `admin.routes.ts` | MFA status, administrator reporting and internal model demo | `/api/v1/security/*`, `/api/v1/admin/*` |
| `webhooks.routes.ts` | Signed Paddle sandbox webhook | `/api/webhooks/paddle/sandbox` |

Auth routes keep their existing configuration gate and explicit endpoint allowlist. Webhooks mount before CORS and the JSON parser; auth mounts after CORS but before the JSON parser. Versioned mutations require the trusted browser origin and JSON. Changing these ordering rules can break signatures, authentication or request protection.

## Placement conventions

- Add HTTP handlers to a feature-named `routes/<feature>.routes.ts` and mount versioned routers in `routes/index.ts`.
- Keep business operations, workers and repositories in `modules/<feature>/`; reusable authorization belongs in a module, rather than being imported from a route.
- Put request-only concerns in `middleware/`, external service adapters in `integrations/`, and shared runtime schemas in `packages/contracts`.
- Keep `app.ts` injectable and free of endpoint implementations. Use `config/application.ts` for application dependency types.
- Preserve TanStack's frontend route filenames and generated route tree; its route naming is framework-managed.
- Keep runtime-generated output (`node_modules`, `dist`, `.output`, caches) outside source organization and Git.

The supplied `apps/api/flowassurance_modelv2_1-main/` tree is a preserved upstream reference, not the active API. Its location is referenced by model provenance and regression tooling. The active Python runtime lives in `services/inference/`; do not add application endpoints to the reference snapshot.

## Checks after structural changes

```sh
npm run typecheck --workspace=@faip/api
npm run test --workspace=@faip/api
npm run test:integration --workspace=@faip/api
npm run build --workspace=@faip/api
```

Integration tests use a disposable embedded PostgreSQL cluster and captured mail, rather than the developer database or external email.

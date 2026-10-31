# Architecture Decision Records (ADRs)

## ADR-001: Monorepo Structure with npm Workspaces

- **Context**: The project combines a modern React 19 SSR frontend, a planned Node.js backend, a Python predictive model service, and shared TypeScript contracts.
- **Decision**: Adopt native `npm workspaces` (`apps/*`, `packages/*`, `services/*`).
- **Rationale**: Avoids heavyweight monorepo tooling overhead (e.g. Nx, Turborepo) while providing zero-config workspace dependency resolution and allowing Python service isolation in `services/`.

## ADR-002: Node.js Backend Framework Selection (Express vs. NestJS)

- **Context**: Need to select between Express and NestJS for `apps/api`.
- **Decision**: Express with modular TypeScript architecture.
- **Rationale**:
  1. Lightweight footprint aligning directly with the existing TanStack Start frontend patterns.
  2. Simpler microservice bridging to the Python predictive model over internal HTTP without heavy dependency injection overhead.
  3. Clean middleware composition for multi-tenant tenant isolation and RBAC.

## ADR-003: Shared Contracts Boundary (`@faip/contracts`)

- **Context**: Ensure data consistency between frontend forms, backend persistence, and model inference without duplication.
- **Decision**: Create `@faip/contracts` as a local package referenced by `@faip/web` and `@faip/api`.
- **Rationale**: Enforces a single source of truth for assets, assessments, predictions, and user entities.

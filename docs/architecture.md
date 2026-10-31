# FAIP System Architecture

## 1. System Vision

The **Flow Assurance Intelligence Platform (FAIP)** is an enterprise engineering SaaS application designed to assess, predict, and mitigate hydrate formation and flow bottlenecks across offshore and onshore hydrocarbon pipelines.

## 2. Monorepo Organization

```
Flow_Assuranre_v2/
├── apps/
│   ├── web/                    # React 19 + TanStack Start (SSR) frontend
│   └── api/                    # Node.js + TypeScript backend foundation
├── services/
│   └── inference/              # Python predictive model integration boundary
├── packages/
│   ├── contracts/              # Shared TypeScript API models and types
│   └── config/                 # Shared build and lint configurations
└── docs/                       # Architecture, API, and development guides
```

## 3. Component Responsibilities

- **Frontend (`apps/web`)**:
  - Implements the engineering UI using Tailwind CSS v4 and Radix UI.
  - Server-Side Rendered with TanStack Start and client hydrated.
  - Features modular structure: landing, auth, onboarding, dashboard, assets, assessments, scenarios, reports, subscriptions, organisation, admin.
- **Backend (`apps/api`)**:
  - Node.js & TypeScript service.
  - Manages tenant isolation, organizations, users, RBAC permissions, subscriptions, and assessment audit logs.
  - Interacts with PostgreSQL database.
  - Acts as an authorized gateway to the Python inference engine.
- **Inference Service (`services/inference`)**:
  - Encapsulates the Python predictive model provided by the model owner.
  - Never directly exposed to the public internet; accessed solely via internal RPC with service authentication.
- **Contracts (`packages/contracts`)**:
  - The single source of truth for TypeScript data schemas, eliminating drift between frontend, backend, and inference adapters.

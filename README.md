# FAIP — Flow Assurance Intelligence Platform

**Predict the Risk. Protect the Flow.**

FAIP is an enterprise AI-powered predictive engineering platform designed for flow assurance engineers, pipeline engineers, researchers, engineering consultancies, and oil and gas operators. The platform assesses multiphase hydrate formation risks, evaluates shutdown and restart scenarios, tracks subsea and surface pipeline assets, and automates engineering reporting.

---

## 1. Monorepo Organization

FAIP uses native **npm workspaces** to coordinate the frontend, backend, shared contracts, and predictive model integration:

```text
Flow_Assuranre_v2/
├── apps/
│   ├── web/                    # React 19 + TanStack Start (SSR) frontend (@faip/web)
│   └── api/                    # Node.js + TypeScript backend foundation (@faip/api)
├── services/
│   └── inference/              # Python predictive model integration boundary
├── packages/
│   ├── contracts/              # Shared canonical TypeScript data contracts (@faip/contracts)
│   └── config/                 # Shared build, lint, and compiler configurations (@faip/config)
├── docs/                       # Technical architecture, routes, ADRs, and API specifications
├── .env.example                # Root environment variables reference
├── package.json                # Monorepo workspaces coordinator
└── README.md                   # Project overview & developer guide
```

---

## 2. Technology Stack

- **Frontend (`apps/web`)**: React 19, TypeScript, TanStack Start (SSR), TanStack Router, TanStack Query, Tailwind CSS v4, Radix UI Primitives, Lucide Icons, Vite 8, Nitro.
- **Backend Gateway (`apps/api`)**: Node.js, TypeScript, Express architecture foundation, Zod runtime validation.
- **Predictive Inference (`services/inference`)**: Python integration seam designed for internal RPC communication with the upstream machine learning model.
- **Shared Data Contracts (`packages/contracts`)**: Single source of truth for assets, assessments, predictions, users, and organization entities.
- **Testing & Quality**: Vitest, React Testing Library, JSDOM, ESLint 9, Prettier.

---

## 3. Prerequisites

- **Node.js**: `v20.0.0` or higher (verified on Node `v24.9.0`)
- **npm**: `v10.0.0` or higher (verified on npm `11.6.0`)
- **Operating System**: Cross-platform (Windows, macOS, Linux)

---

## 4. Installation & Setup

Clone the repository and install all workspace dependencies from the root directory:

```bash
# Install dependencies across all workspaces (@faip/web, @faip/api, @faip/contracts)
npm install
```

---

## 5. Environment Configuration

FAIP strictly separates public client variables from server-side secrets.

### 5.1 Frontend Configuration (`apps/web`)

Create a local environment file from the template:

```bash
cp apps/web/.env.example apps/web/.env.local
```

Key frontend variables (prefixed with `VITE_`):

- `VITE_APP_NAME`: Display name for the application.
- `VITE_APP_ENV`: Deployment stage (`development` | `staging` | `production`).
- `VITE_API_BASE_URL`: URL of the Node.js API gateway (default: `http://localhost:4000/api`).
- `VITE_ENABLE_DEMO_MODE`: `true` to enable browser-local simulated authentication and demonstration data.

_Note: Frontend variables are validated at startup using Zod in `apps/web/src/lib/env.ts`. Safe defaults are provided for local development._

### 5.2 Backend Configuration (`apps/api`)

```bash
cp apps/api/.env.example apps/api/.env.local
```

Key backend variables:

- `PORT`: Server listening port (default: `4000`).
- `FRONTEND_ORIGIN`: Permitted CORS origin (default: `http://localhost:5173`).
- `DATABASE_URL`: PostgreSQL connection string.
- `SESSION_SECRET`: Secret used to sign session cookies (minimum 32 characters in production).
- `INFERENCE_SERVICE_URL`: Internal URL for the Python inference service (default: `http://localhost:8000`).
- `INTERNAL_SERVICE_KEY`: Service-to-service authorization token.

---

## 6. Development & Running the Application

### Start the Frontend Dev Server

Run the Vite development server from the repository root:

```bash
npm run dev
```

The web application will be available at:

```
http://localhost:5173
```

### Preview Production Build

```bash
npm run build
npm run preview
```

---

## 7. Backend Development Status

`apps/api` is structured as a dedicated Node.js TypeScript workspace:

- Uses runtime Zod environment validation (`apps/api/src/config/env.ts`).
- Provides the service boundary proxy (`proxyInferencePrediction`) to forward validated inputs from frontend assessments to the Python prediction service.
- Full database schemas (PostgreSQL) and route handlers will be established in Phase 9.

---

## 8. Python Inference Integration (`services/inference`)

The proprietary predictive model was developed in Python and is integrated as a dedicated microservice:

- **Protocol**: Internal HTTP with mutual service token authentication (`Authorization: Bearer <INTERNAL_SERVICE_KEY>`).
- **Endpoint**: `POST /predict`
- **Security Boundary**: The Python service is never exposed to public internet traffic; all requests are authenticated, validated, and proxied through `apps/api`.
- See [`services/inference/README.md`](services/inference/README.md) for detailed feature requirements and integration contracts.

---

## 9. Testing & Quality Checks

Run the verification suite across the monorepo:

```bash
# Run Vitest unit and routing tests across all workspaces
npm test

# Run ESLint across all workspaces
npm run lint

# Format codebase with Prettier
npm run format

# Run TypeScript typechecks across packages
npx --workspace=@faip/contracts tsc --noEmit
npx --workspace=@faip/api tsc --noEmit
npx --workspace=@faip/web tsc --noEmit
```

---

## 10. Architecture & Development Documentation

Detailed documentation is available in the [`docs/`](docs/) directory:

- [`docs/architecture.md`](docs/architecture.md): System architecture and component interactions.
- [`docs/frontend-routes.md`](docs/frontend-routes.md): Frontend routing hierarchy and access control model.
- [`docs/api-contracts.md`](docs/api-contracts.md): Canonical data contracts and API specifications.
- [`docs/decisions.md`](docs/decisions.md): Architecture Decision Records (ADRs).
- [`docs/development-plan.md`](docs/development-plan.md): Milestone progression roadmap.

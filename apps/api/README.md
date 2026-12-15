# FAIP API

The public backend is the Express/TypeScript application in this directory. Start endpoint exploration in [`src/routes`](src/routes); authentication endpoints are in [`src/routes/auth.routes.ts`](src/routes/auth.routes.ts).

## Source layout

| Location | Responsibility |
| --- | --- |
| `src/server.ts` | Process startup and shutdown |
| `src/app.ts` | Express construction and middleware order |
| `src/routes/index.ts` | Versioned endpoint registry |
| `src/routes/*.routes.ts` | Feature HTTP handlers |
| `src/modules/` | Services, repositories, authorization and workers |
| `src/middleware/` | Shared request and error handling |
| `src/config/` | Validated configuration and injected dependencies |
| `src/database/` | Database schema, connections and migration commands |
| `src/integrations/` | SMTP and private inference clients |
| `src/shared/` | Cross-feature infrastructure utilities |
| `src/tests/` | Unit, integration and disposable QA tooling |
| `migrations/` | Ordered SQL migrations |

See the [complete project structure and route map](../../docs/project-structure.md), [authentication setup](../../docs/authentication.md), and [database setup](../../docs/database-foundation.md).

## Commands

Run these from the repository root:

```sh
npm run dev --workspace=@faip/api
npm run typecheck --workspace=@faip/api
npm run lint --workspace=@faip/api
npm run test --workspace=@faip/api
npm run test:integration --workspace=@faip/api
npm run build --workspace=@faip/api
```

Tests use captured email. Database integration tests create and remove their own disposable PostgreSQL cluster.

`flowassurance_modelv2_1-main/` is the preserved upstream model reference used by provenance/regression tooling. The active private model service is [`services/inference`](../../services/inference).

# FAIP local demo and staging readiness

## Local demo

From the repository root with Node.js 24, run `npm ci` if dependencies are missing, then `npm run dev:demo`. Open the printed frontend URL. Sign in as `qa-owner@faip.example` with the disposable fixture password `Local-QA-password-2026!`, or register a fresh account and open its verification link from the printed `inbox.json` path. Keep the inbox private because its links contain tokens. The fixture uses real PostgreSQL, Better Auth, separate restricted database logins and a local file mail catcher. Create an organisation from Workspaces. Type `stop` and press Enter to shut down and remove the disposable data.

Browser verification covered the landing page, anonymous redirect, fresh signup, caught verification email, verified login, authenticated refresh, creation and switching of two workspaces, and sign-out followed by a redirect from the protected workspace. The signed-in header and workspace showed actual names. A second account received API 404 and saw Workspace unavailable for the first account's organisation.

Team, invitation, account security and plan pages connect to existing APIs. This browser run covered the core workspace journey. Password recovery has a UI and API and uses the same mail transport. Platform admin is a separate, explicitly granted read-only area. Payment actions and predictions are disabled. The private inference adapter is outside the workspace demo. SMTP delivery to external recipients was not tested.

## Persistent local setup

Docker Desktop's Linux engine was unavailable during verification. Start it before using the existing Compose setup. Privately supply `POSTGRES_PASSWORD` for Compose. Fill `apps/api/.env.local` with matching URL-encoded owner/runtime/identity passwords, `LOCAL_RUNTIME_PASSWORD` and `LOCAL_AUTH_PASSWORD` of at least 24 characters, and an independent `BETTER_AUTH_SECRET` of at least 32 characters. Set `AUTH_PROVIDER=better-auth`, `AUTH_BASE_URL` and `FRONTEND_ORIGIN` to `http://localhost:5173`, and `BILLING_ENABLED=false`. Mailpit uses `SMTP_HOST=127.0.0.1`, `SMTP_PORT=1025` and `SMTP_SECURE=false`. Process environment overrides the API workspace file.

Run the following from the root for a fresh local database. Set `ALLOW_LOCAL_MIGRATIONS=true` for the database setup commands and restore it to false afterward. The login provisioning commands are for new logins only.

    docker compose -f compose.database.yml up -d postgres mailpit
    npm run db:migrate --workspace=@faip/api
    npm run db:local-user --workspace=@faip/api
    npm run db:local-user --workspace=@faip/api -- --identity

Start the API and web in separate terminals.

    npm run dev --workspace=@faip/api
    npm run dev --workspace=@faip/web -- --strictPort

Open `http://localhost:5173`. Mailpit's inbox is at `http://127.0.0.1:8025`. API readiness is `http://127.0.0.1:4000/api/v1/health/ready`.

## Staging readiness

| Component | Proposed setup and remaining gate |
| --- | --- |
| Vercel web | Install with `npm ci` using the monorepo lockfile and build with `npm run build --workspace=@faip/web`. Select and verify the Vercel Nitro target. The current default targets Cloudflare. Vercel manages function startup. |
| Render API | From the monorepo root, build with `npm ci && npm run build --workspace=@faip/api`. Start with `npm run start --workspace=@faip/api`. Set `HOST=0.0.0.0` and use Render's `PORT`. Set readiness to `/api/v1/health/ready`. Liveness is `/api/v1/health`. |
| Managed PostgreSQL | Use PostgreSQL 18 in the API region with provider-verified TLS and a private connection where supported. Rehearse all 17 migrations through 0016 and verify function ownership, grants and forced RLS. The current migration CLI accepts loopback development databases only, so a separate reviewed staging migration procedure is required. |

- Keep one public browser origin. Configure a Vercel external rewrite for `/api/:path*` to the Render HTTPS service. Verify POST bodies, Origin and Set-Cookie forwarding. Vite's proxy handles development only.
- Set Vercel's server-only `API_INTERNAL_URL` to the Render HTTPS origin without an API suffix. Browser requests use same-origin `/api`. Keep secrets out of `VITE_` values.
- On Render set `NODE_ENV=production`, `AUTH_PROVIDER=better-auth`, `AUTH_BASE_URL` and `FRONTEND_ORIGIN` to the same exact public web HTTPS origin, `DATABASE_URL`, `AUTH_DATABASE_URL`, `BETTER_AUTH_SECRET`, and `BILLING_ENABLED=false`. Use separate runtime and identity logins and keep migration credentials out of the API process. The cookie is host-only by default, Secure on HTTPS, HttpOnly and SameSite=Lax. CORS and mutation checks use the configured web origin.
- Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE=true`, `SMTP_USER`, `SMTP_PASSWORD` and a verified `MAIL_FROM`. Test external verification, reset and invitation delivery.
- Before staging approval, verify managed provider permissions for the role and ownership DDL, the real Vercel artifact, API routing, HTTPS cookies, mail, tenant denial and rollback.

[Vercel TanStack Start](https://vercel.com/kb/guide/deploy-a-tanstack-start-app-to-vercel) · [Vercel rewrites](https://vercel.com/docs/routing/rewrites) · [Render web services](https://render.com/docs/web-services) · [Render readiness](https://render.com/docs/health-checks) · [Render PostgreSQL](https://render.com/docs/postgresql-creating-connecting)

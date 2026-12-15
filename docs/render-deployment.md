# Render and Neon beta deployment

The root [`render.yaml`](../render.yaml) defines a free Render Node web service for the API. The service builds from the repository root so npm workspaces and `packages/contracts` are available. `BILLING_ENABLED` and `INFERENCE_DEMO_ENABLED` remain `false`.

The database for this deployment is the existing Neon project `Flow_assurance`, production branch, database `neondb`, not the existing Render `faip-beta-db`. The Render database is left untouched. All 25 checked-in migrations have been applied and verified, and the API uses separate restricted `faip_runtime` and `faip_auth` logins. Their pooled URLs are in ignored local file `apps/api/.env.neon-secrets.local`. A Neon owner/admin connection is used only by the one-time initialization command; it must never be configured on the Render web service.

## Neon database initialization

For a fresh environment, create a Neon project and database for FAIP, then use its **direct** TLS connection string for initialization (hostname has no `-pooler` suffix and query includes `sslmode=require`). For this beta, initialization is complete. The initialization procedure:

1. Verifies the URL is a Neon direct endpoint, TLS is required, and `FAIP_CLOUD_DATABASE_CONFIRM` exactly equals `faip-neon-beta`.
2. Requires the connected operator to be a Neon administrator or database role with role-creation privilege.
3. Applies every checked-in Drizzle migration under a session advisory lock.
4. Creates new random login roles, refuses to overwrite existing roles, grants each only its matching FAIP restricted role, and verifies their role attributes.
5. Writes pooled `DATABASE_URL` and `AUTH_DATABASE_URL` values to ignored file `apps/api/.env.neon-secrets.local`; it never prints connection URLs or passwords.

Run from `apps/api` in a private terminal. Provide `DATABASE_MIGRATION_URL` and `FAIP_CLOUD_DATABASE_CONFIRM=faip-neon-beta` to that command only, then run:

```sh
npm run db:neon:init
```

The admin URL must be the direct endpoint because migrations use session advisory locks; the generated runtime URLs use Neon’s `-pooler` endpoint. Keep the generated file private, paste each URL into the matching Render environment field, then remove the local file. Do not put `DATABASE_MIGRATION_URL` on the Render service. The normal app startup does not run migrations.

## Render configuration

Use the `faip-api` service from the Blueprint on the Free plan, repository `JoshDan2468/FAIP`, branch `main`, and repository root as the Root Directory. The build and start commands are defined in `render.yaml`. Health check path is `/api/v1/health/ready`. Render injects `PORT`; the service binds to `0.0.0.0`.

Set these values in the Render Blueprint/service configuration:

| Variable | Value/source |
| --- | --- |
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` |
| `PORT` | Injected by Render; leave the existing form default if shown |
| `LOG_LEVEL` | `info` |
| `DATABASE_POOL_MAX` | `5` |
| `ALLOW_LOCAL_MIGRATIONS` | `false` |
| `AUTH_PROVIDER` | `better-auth` |
| `DATABASE_URL` | Generated restricted runtime login URL from `apps/api/.env.neon-secrets.local` (pooled Neon host) |
| `AUTH_DATABASE_URL` | Generated distinct restricted identity login URL from the same ignored file (pooled Neon host) |
| `AUTH_BASE_URL` | Set in Blueprint to the current public frontend origin, `https://faip-indol.vercel.app` |
| `FRONTEND_ORIGIN` | Set in Blueprint to the same exact public frontend origin |
| `BETTER_AUTH_SECRET` | Blueprint asks Render to generate a fresh 256-bit secret |
| `BILLING_ENABLED` | `false` |
| `INFERENCE_DEMO_ENABLED` | `false` |
| `SMTP_HOST` | Set in Blueprint to `in-v3.mailjet.com` |
| `SMTP_PORT` | Set in Blueprint to `2525` for Mailjet STARTTLS on Render Free |
| `SMTP_SECURE` | `false` (the API still requires authenticated STARTTLS) |
| `SMTP_USER`, `SMTP_PASSWORD` | Fresh Mailjet SMTP credentials after rotating the values exposed in the earlier screenshot |
| `MAIL_FROM` | Sender address verified with Mailjet |
| `MAIL_FROM_NAME` | `FAIP` or the approved display name |

Do not use local sample credentials in `apps/api/.env.example`. The public frontend routes `/api/*` through its server-side proxy to the Render API. Set the frontend platform’s server-only `API_INTERNAL_URL` to the Render API HTTPS origin, without `/api` (for example `https://faip-api.onrender.com`). Never expose this as a `VITE_` variable. Browser auth and CORS continue to use the shared frontend origin.

## Consolidated deployment procedure

1. Review and push the deployment changes and `render.yaml` to `main`.
2. In Render, create a Blueprint instance from `JoshDan2468/FAIP` on `main`. Keep the service root directory blank (repository root), accept the `faip-api` Free web service, and use the Blueprint's build/start commands. This monorepo needs root-level `npm ci` so the workspaces are installed.
3. In the Blueprint's initial secret prompts, securely copy the two pooled URLs from `apps/api/.env.neon-secrets.local` into `DATABASE_URL` and `AUTH_DATABASE_URL`. Enter a newly rotated Mailjet username/API key and password/secret key, and a verified sender for `MAIL_FROM`. Delete the local secrets file after entry.
4. Set Vercel's server-only `API_INTERNAL_URL` to the HTTPS origin shown for the new Render service. Keep the Blueprint's `AUTH_BASE_URL` and `FRONTEND_ORIGIN` at the same frontend origin.
5. Review the free plan, environment fields, and database roles. Do not click **Deploy** until you explicitly approve. After deployment, verify `/api/v1/health/ready` through Render and the public frontend `/api/v1/health/ready` proxy.

The free Render web service sleeps after inactivity; Neon’s free-plan compute and storage quotas also apply. Keep a separate database backup before beta data matters.

See [Render Free limits](https://render.com/docs/free), [Neon connection pooling](https://neon.tech/docs/connect/connection-pooling), [Neon role management](https://neon.tech/docs/manage/roles), and [FAIP database setup](database-foundation.md).

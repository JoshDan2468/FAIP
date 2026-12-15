# Render deployment

The root [`render.yaml`](../render.yaml) defines a free Render Node web service for the API. In Render, create a Blueprint from the GitHub repository `JoshDan2468/flowassurance_v2` and choose the free instance plan. The service builds from the repository root so npm workspaces and `packages/contracts` are available. The Blueprint keeps `BILLING_ENABLED=false` and `INFERENCE_DEMO_ENABLED=false`.

## Required production configuration

Set these Blueprint prompted environment values in Render:

- `DATABASE_URL`: PostgreSQL URL for the restricted `faip_runtime` application login.
- `AUTH_DATABASE_URL`: PostgreSQL URL for the separate restricted `faip_auth` login. It can point to the same database as `DATABASE_URL`, but must use a different login.
- `AUTH_BASE_URL` and `FRONTEND_ORIGIN`: set both to the exact public HTTPS origin of the frontend. The web Cloudflare Worker forwards `/api/*` to the Render API using its server-only `API_INTERNAL_URL`, so browser auth, secure cookies and CORS retain the existing single-origin design.
- `BETTER_AUTH_SECRET`: a new random secret with at least 32 characters.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `MAIL_FROM`: authenticated TLS SMTP credentials and a sender address verified by that provider.

Do not use the local values in `apps/api/.env.example`. Do not expose migration credentials (`DATABASE_MIGRATION_URL`) as service environment variables. Apply the reviewed SQL migrations using a separate operator connection before the service starts; the readiness endpoint checks database access and migrations are not run at startup.

The health check is `/api/v1/health/ready`. Render supplies `PORT`; the service binds to `0.0.0.0`. Billing and the internal model demo remain disabled.

## Cloud database initialization

The explicit initializer is restricted to a TLS Render hostname and requires the exact target acknowledgement `FAIP_CLOUD_DATABASE_CONFIRM=faip-beta-db`. It applies the checked-in Drizzle migration journal under the existing advisory lock, then creates two newly named logins (`faip_beta_runtime`, `faip_beta_auth`) with generated passwords. It refuses to replace existing roles. Each login inherits only its matching restricted role (`faip_runtime` or `faip_auth`); the script verifies both logins have no superuser, create-database, create-role, replication or RLS-bypass privileges. It writes the two connection URLs to the ignored `apps/api/.env.render-secrets.local` file and never prints them.

Run it from `apps/api` in a private terminal after setting `DATABASE_MIGRATION_URL` to the external TLS connection URL for **faip-beta-db** and setting the target acknowledgement. This is the only cloud-database operation; the existing local migration command remains loopback-only. Keep the generated file private, paste the two values into the matching Render service variables, then remove the local file. No migrations run on app startup.

## Consolidated deployment sequence

1. Push the deployment changes and `render.yaml` to the GitHub branch Render should deploy.
2. In Render, provision the Blueprint on the free plan and set the required web service variables above. `PORT` is supplied by Render; set `HOST=0.0.0.0`, `DATABASE_POOL_MAX=5`, and leave `NODE_ENV=production`, `AUTH_PROVIDER=better-auth`, billing and inference demo disabled.
3. From a private terminal, run the cloud initializer against the external TLS URL for `faip-beta-db`. Paste its generated `DATABASE_URL` and `AUTH_DATABASE_URL` values into Render. Never add the operator URL or migration flag to the web service.
4. Configure the frontend's Cloudflare Worker variable `API_INTERNAL_URL` to the Render service's HTTPS URL (for example `https://faip-api.onrender.com`). The Worker serves the public frontend origin and proxies only `/api/*` to that fixed backend origin.
5. Set `AUTH_BASE_URL` and `FRONTEND_ORIGIN` on Render to that frontend's exact public HTTPS origin. Set authenticated TLS SMTP values and a sender verified by the email provider. Generate `BETTER_AUTH_SECRET` with a cryptographically secure random generator (at least 32 characters).
6. After migrations and all values are in place, deploy the web service and confirm `/api/v1/health/ready` is healthy through both the Render API URL and public frontend `/api/v1/health/ready`. This step publishes the service and should be performed only after approval.

| Variable                                               | Value source                                                                                                   |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                             | Literal `production`                                                                                           |
| `HOST`                                                 | Literal `0.0.0.0`                                                                                              |
| `PORT`                                                 | Injected by Render; do not enter a fixed production port                                                       |
| `LOG_LEVEL`                                            | `info`                                                                                                         |
| `DATABASE_POOL_MAX`                                    | `5` for the free beta database connection limit                                                                |
| `AUTH_PROVIDER`                                        | Literal `better-auth`                                                                                          |
| `BILLING_ENABLED`                                      | Literal `false`                                                                                                |
| `INFERENCE_DEMO_ENABLED`                               | Literal `false`                                                                                                |
| `DATABASE_URL`                                         | Generated restricted `faip_beta_runtime` URL from the cloud initializer                                        |
| `AUTH_DATABASE_URL`                                    | Generated restricted `faip_beta_auth` URL from the cloud initializer                                           |
| `AUTH_BASE_URL`, `FRONTEND_ORIGIN`                     | Same public HTTPS origin of the frontend/Cloudflare Worker                                                     |
| `BETTER_AUTH_SECRET`                                   | Independently generated random secret, 32+ characters                                                          |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | Authenticated TLS SMTP provider credentials; port 465 for implicit TLS, or provider's documented TLS port/mode |
| `SMTP_SECURE`                                          | `true` for implicit TLS on 465; use the code's supported TLS mode only if the provider requires another port   |
| `MAIL_FROM`                                            | Verified sender address from the SMTP provider                                                                 |
| `MAIL_FROM_NAME`                                       | `FAIP` or approved sender display name                                                                         |
| Cloudflare `API_INTERNAL_URL`                          | Render API HTTPS origin; set as server-side Worker variable, never `VITE_*`                                    |

The Render free service sleeps after 15 minutes without inbound traffic. A free Render Postgres database expires after 30 days; the existing `faip-beta-db` must be checked for its current plan and expiry before using it for persistent beta accounts.

## Free-plan limits

Render Free web services sleep after 15 minutes without inbound traffic and can take about a minute to wake. Render Free Postgres, where offered, expires after 30 days. For ongoing storage, use a PostgreSQL provider with a free plan that meets the app's access and backup needs, and keep a separate backup. Database role grants and the FAIP migrations still need to be applied there. The free web service is suitable for a deploy preview; it does not provide production uptime guarantees.

See [Render's free service limits](https://render.com/docs/free) and [FAIP database setup](database-foundation.md).

# FAIP API contracts — Phase 5

Public runtime schemas live in `packages/contracts/src/schemas/foundation.ts`; these Zod schemas validate data at runtime and infer DTO types. Existing demo/scientific interfaces are retained for frontend compatibility and are not evidence of model validation.

Application endpoints are under `/api/v1`. Responses are private/no-store and include a generated X-Request-ID. Better Auth's separately mounted `/api/auth` routes handle identity mutations; Phase 5 adds scoped organisation mutations; payment/inference remain absent.

| Path                                    | Success body / behavior                                                                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/health`                               | `{status:"ok",service:"faip-api",database:"not_checked"}`; process liveness                                                                       |
| `/health/ready`                         | `{status:"ok",service:"faip-api",database:"ok"}` after DB/schema/runtime role checks; otherwise 503 with unavailable status/database              |
| `/me`                                   | `{id,email,displayName,status,emailVerified}`; valid provider session and active verified local account required                                  |
| `/me/memberships?limit=25&after=<uuid>` | `{items:[{id,organisationId,userId,role,status,acceptedAt}],nextCursor}`; own memberships only, limit 1–100, UUID keyset cursor; no member roster |
| `/organisations/:organisationId`        | `{id,name,status,createdAt,updatedAt}`; active verified user, active membership and active organisation                                           |

The organisation route identifies the current selection explicitly, avoiding a global mutable current-tenant session. A user can select any organisation in their active memberships. Membership discovery includes their own inactive memberships so a future client can show status; these never authorize tenant access.

Paths/query parameters and response DTOs use runtime schemas. IDs are DB-generated UUIDs; times ISO UTC. Unknown paging keys and invalid UUIDs/limits produce 422 after authentication. Inaccessible/unknown tenant IDs both return 404. No internal DB objects, invitation digests, credentials or sessions appear in DTOs.

Errors have `{error:{code,message,requestId}}`. Codes include UNAUTHENTICATED (401), ACCOUNT_UNAVAILABLE/ORIGIN_DENIED (403), ORGANISATION_NOT_FOUND/NOT_FOUND (404), VALIDATION_ERROR (422), INVALID_JSON (400), BODY_TOO_LARGE (413), INTERNAL_ERROR (500). Unexpected exceptions are sanitized, never returned or logged verbatim.

## Authentication boundary

Internal `AuthenticationService.resolveIdentity(Request)` returns `{userId,sessionId,expiresAt,authenticatedAt?}` or null after Better Auth validates its cookie/session. This is never an HTTP credential contract or accepted through user headers/body/localStorage. Local account status/verification and tenant membership are still authoritative. An explicitly unconfigured local/testing adapter denies all sessions and is refused in staging/production.

Selected provider: Better Auth. POST `/api/auth/sign-up/email`, `/sign-in/email`, `/sign-out`, `/send-verification-email`, `/request-password-reset`, `/reset-password`; GET `/verify-email` and `/reset-password/:token` callbacks. See [full auth contracts/security](authentication.md). Signup permits name/email/password/persona/callbackURL, rejects role fields, and returns a generic success body. Session tokens are removed from JSON; credentials live in HttpOnly cookies. All POSTs require trusted Origin and JSON. Runtime request and response validation remain distinct from TypeScript interfaces.

GET `/api/v1/admin/access` returns `{platformAdministrator:true,capabilities:["reporting.read"],mfaImplemented:true,mutationsEnabled:false}` only for an active verified user with explicit non-revoked operator-provisioned grant and session created within five minutes. Otherwise 401/403. It enables no operational admin actions. Organisation role values remain owner/admin/engineer/viewer and never imply platform privileges.

## Professional onboarding (migration 0020)

New Better Auth identities begin with `onboarding_required=true`. Historical accounts retain their current state. The authenticated profile endpoints are `GET /api/v1/me/profile`, `PATCH /api/v1/me/profile`, and `POST /api/v1/me/profile/complete`. A draft PATCH submits fullName, jobTitle, discipline, country, experienceRange, intendedUse, companyName, professionalMembership, and expectedVersion. Required completion fields are fullName, jobTitle, discipline, country, and intendedUse. The PATCH response includes a new version, required flag and nullable completedAt. Drafts persist; a stale expectedVersion returns 409. Profile completion is idempotent. Role grants are never inferred from profile fields.

`POST /api/v1/workspaces` creates either `{kind:"personal",name}` or `{kind:"company",name,country,industry,organisationSize,website?,registrationNumber?,emailDomain?}`. Company size is `solo`, `2-10`, `11-50`, `51-200`, or `201+`. The response is `{organisationId}`. Existing `/organisations` creates an unclassified legacy workspace. Workspace DTOs expose classification, company metadata, and verificationStatus. New companies and historical workspaces start `not_requested`; personal workspaces are `not_applicable`. No endpoint marks a company verified. `DELETE /api/v1/me/organisations/:organisationId` lets a member leave unless they are the last owner.

Invitation continuation uses `POST /api/v1/invitations/pending` with `{organisationId,token}` from the invitation URL fragment. It stores an encrypted HttpOnly cookie. `GET /api/v1/invitations/pending` returns `{pending:false}` or `{pending:true,organisationId}`. After sign-in, `POST /api/v1/invitations/pending/accept` consumes the original invitation using the same email-bound single-use database rules; wrong account, expired/revoked token, or exhausted seats cannot grant membership. `DELETE /api/v1/invitations/pending` clears the continuation. See [onboarding lifecycle](professional-onboarding.md).

## Legacy demo contract

`PredictionRequest`/`PredictionResponse` remain provisional owner-review interfaces. No public inference route is wired in the backend; a separate raw-model client is now prepared. Exact features/units/envelope/output semantics/artifacts and owner fixtures are required before implementation. A future private HTTP bearer header is service authorization, not mutual TLS; choose/document actual transport security at that milestone. Never synthesize scientific outputs to fill missing integration.

## Organisation endpoints (Phase 5)

Runtime inputs/DTOs and the central permission matrix live in `packages/contracts/src/schemas/workspaces.ts`. All routes require active verified identities. Unsafe requests require trusted exact Origin and JSON (including DELETE with `{}`); bodies are limited to 32 KiB. IDs are UUIDs. Lists take `limit=1..100` (default 25), UUID `after`, and return `{items,nextCursor}`.

| Method/path under /api/v1 | Input and success response |
| --- | --- |
| GET /me/organisations | Paginated accessible profiles and current roles |
| POST /organisations | `{name,industry?,country?,description?}`; 201 `{organisationId}` |
| GET /organisations/:organisationId/workspace | `{organisation,membership,permissions}` |
| PATCH /organisations/:organisationId | Full profile plus positive `version`; updated workspace |
| GET /organisations/:organisationId/members | Paginated safe directory with displayName/email |
| PATCH /organisations/:organisationId/members/:id | `{role:admin|engineer|viewer}`; 204 |
| DELETE /organisations/:organisationId/members/:id | Soft removal; 204 |
| POST /organisations/:organisationId/ownership | `{membershipId}`; 204, fresh owner session |
| GET /organisations/:organisationId/invitations | Paginated summaries without token/digest |
| POST /organisations/:organisationId/invitations | `{email,role}`; 201 summary, owner role excluded |
| DELETE /organisations/:organisationId/invitations/:id | Revoke pending; 204 |
| POST /invitations/accept | `{organisationId,token}`; `{organisationId}` |

Profile limits: name 1-200, industry/country 100, description 500 characters. Unknown fields are rejected. Member IDs are membership UUIDs. Invitation tokens contain exactly 43 base64url characters. Existing safe error envelopes apply: 401 unauthenticated; 403 permission/origin/freshness; 404 inaccessible/unavailable; 409 stale save/duplicate/last owner; 422 validation; 503 delivery failure. Wrong recipients and replayed links reveal no invitation details. See [permissions and lifecycle](organisations.md).

## Private raw-model contract

The [model-owner validation gate](model-owner-validation.md) is the detailed review record for unit evidence, provenance, all transformations and unresolved schema differences. No assessment integration is approved. Python's insulation integer domain is broader than JavaScript-safe integers; actual bundle outputs match the stricter Node response schema, but the schemas are not universally equivalent. No runtime schema changes are made by that review.

Python GET `/health` returns minimal liveness. Bearer-authenticated GET `/ready` returns `{status:"ready",modelVersion}` or 503. Bearer-authenticated POST `/predict` accepts exactly: T_inlet, P_inlet, Q_gas, Q_oil, Q_water, D_pipe, T_seawater, gas_gravity, oil_API, salinity, H2S, CO2, wax_content, asphaltene_index, insulation, chemical_injection, age_days, shutdown_time. Values are finite JSON numbers; insulation must be an integer. Unknown keys and string coercion are rejected. Units conflict in the supplied project; see the [input evidence table](model-migration.md). There are no inferred unit conversions or new physical bounds.

The response is `{modelVersion,prediction:{classification,severity,risk_level,operational_status,physics,transient,insights,observations,recommendations}}`. Classification is 0/1/2, severity is the original regression score, risk_level is LOW/MEDIUM/HIGH. Physics contains max_subcooling/hydrate_flag; transient contains 100-value time and temperature_profile arrays, hydrate_equilibrium, max_subcooling and min_temperature. Metadata identifies the manifest's artifact bundle, not accuracy or calibration. No probability/confidence/time-to-blockage is added.

401 means missing/invalid internal authentication, 422 means invalid/unevaluable input, 503 means model unavailable. Errors do not echo submitted values or artifact paths. The Node adapter additionally distinguishes INVALID_INPUT, MODEL_REJECTED, UNAVAILABLE, TIMEOUT and INVALID_RESPONSE; it rejects redirects/oversized bodies and validates both request and response using `schemas/inference.ts`. Default timeout is 5000 ms; maximum 30000 ms. Internal service credentials are never browser environment variables. No public Node endpoint, automatic assessment mapping or production connection is enabled.

## Phase 6 read-only platform reporting

GET `/api/v1/admin/access`, `/overview`, `/users`, `/organisations`, `/audit`, `/health` require explicit non-revoked platform grant, active verified identity and a session created within five minutes. Shared runtime query/response schemas are `schemas/admin.ts`. All admin mutations are denied pending approval controls. There is no email/organisation-role bypass.

Users/organisations accept page (1-10000), size (1-50), q (max100), status, sort and direction; users also accept verified. Audit accepts page/size, exact action, scope and optional organisationId UUID. Directory responses are `{asOf,page,size,total,items}` with explicit safe projections. Invalid/unknown parameters return422. Overview includes asOf/windowStart, persisted user/verified/org/active-org/membership/active-membership/rolling720-hour-registration counts and up to ten organisation audit activities. Health returns live API/database status and package version if available; telemetry/error count is unavailable, never zero-filled. See [report definitions and limits](phase6-completion.md).

Every sensitive report read appends an immutable audit receipt; audit DTOs omit full metadata and credentials/engineering inputs. Responses remain private/no-store; denied access returns401/403, per-process rate limits429, database/report failures sanitized errors. A platform directory grant does not authorise normal tenant-resource routes without membership. No payment/model calls, admin suspension or setting changes are exposed.

## Phase 6.1 security contract

GET `/api/v1/security/mfa` returns the authenticated account's `{enabled,verifiedAt,platformAdministrator}` only. New strict POST endpoints under `/api/auth/two-factor`: enable (password, optional method totp), verify-totp (six-digit code), verify-backup-code (code), generate-backup-codes (password), disable (password). Enrolment needs a fresh password session; rotation/revocation additionally require recent server MFA proof. No trustDevice/disableSession/issuer override or secret/code-view endpoint is accepted. Tokens are removed from JSON. Admin access now requires recent MFA tied to the current session and returns mfaImplemented:true, mutationsEnabled:false. See [hardening details and limitations](phase6-security-hardening.md).

## Phase 7A billing foundation

Validated contracts are in `packages/contracts/src/schemas/billing.ts`. Authenticated GET `/plans`; tenant GET `/organisations/:organisationId/subscription`, `/seats`, `/entitlements`; owner POST `/subscription/configure` (`planVersionId`, `seatQuantity`, `expectedVersion`) and `/subscription/cancel` (`expectedVersion`). Paths share the organisation prefix. Writes require fresh identity and enabled-account MFA proof. Unknown fields return 422; capacity/version/lifecycle conflicts return 409. Paid selection only saves `pending_activation`. MFA-protected GET `/admin/subscriptions` returns paginated actual subscription records and aggregates, never money. No payment or usage-write endpoint exists. See [full lifecycle, policy and examples](phase7a-subscription-foundation.md).

## Phase 7B.1 sandbox billing clarification

**Phase 7B.2 safety override:** immediate paid seat increases are disabled. Owner/MFA-protected increase and increase-preview requests return `409 IMMEDIATE_SEAT_INCREASE_DISABLED`, regardless of `maximumChargeMinor`. New SQL increase requests are also denied; queued legacy work is retired without provider execution. The UI has no increase confirmation flow. Checkout, verified legacy financial reconciliation, scheduled decreases and cancellation retain their existing rules. See the current [safety decision and setup checklist](phase7b1-sandbox-e2e-verification.md). The older renewed-consent reason below is historical and does not authorise retrying an increase.

GET `/api/v1/organisations/:organisationId/billing` includes nullable ISO `agreement.changeAt`, the effective date of `pendingSeats`, separate from current `seats`. Before verified funding (`paidUntil=null`), `seats` is requested quantity. After funding it is last verified capacity; active/unexpired funding and server entitlements determine current access. Scheduled quantities never add to current capacity; quantity/date clear after verified renewal application.

Operations expose nullable `reasonCode`. `PRORATION_CONFIRMATION_REQUIRED` means a fresh provider quote exceeded persisted consent before mutation: preview and explicitly confirm a new request with current version/fresh MFA. `PRORATION_LIMIT_EXCEEDED` means verified collection exceeded consent: extra capacity is withheld, evidence retained and manual review required. No blind retry or provider-enforced atomic ceiling is implied. See [verification and remaining limitations](phase7b1-sandbox-e2e-verification.md).

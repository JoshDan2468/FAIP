# Professional onboarding and workspace classification

FAIP retains one Better Auth person identity per email. Verification and sign-in occur before professional onboarding. New self-registered accounts require a profile; accounts and memberships that predate migration 0020 keep their previous onboarding state. Profile fields are self-declared and do not grant roles, ownership, or verified credentials.

## Profile

`GET /api/v1/me/profile` returns the authenticated user's draft or completed profile. `PATCH /api/v1/me/profile` saves a versioned draft and also permits later edits. `POST /api/v1/me/profile/complete` requires a name, professional title, discipline, country, and intended use. Experience range, employer or affiliation, and professional membership are optional. The profile version rejects stale updates. Draft values remain in PostgreSQL across logout and refresh. Completed profiles cannot clear the required fields. The earlier `/me/registration` path remains for compatibility but cannot complete a new account without the new required profile information.

Profile updates use the restricted identity database login, a user-ID predicate from the authenticated server session, and platform audit events. The runtime login cannot update identity fields. The account's `onboarding_required` flag gates workspace creation and tenant operations in both the API and the tenant policy function. Invitation acceptance remains available before completion so an invited person can join and finish the profile afterward.

## Workspaces

`POST /api/v1/workspaces` creates `personal` or `company` workspaces through the existing organisation and membership model. Company creation requires name, country, industry, and size; website, registration number, and email domain are optional. The creator becomes owner. Personal workspaces cannot invite other members. The existing `/organisations` route remains for older clients and creates a `legacy` workspace. Historical organisations are classified `legacy` and retain their existing owners and memberships.

Company verification is a status foundation only. A new or historical company starts `not_requested`; personal workspaces are `not_applicable`. Runtime API/database roles cannot set `verified`, `pending`, or other review statuses. There is no document upload, review queue, or automatic approval. A future manually operated review process needs separate authorization, evidence handling, audit, and operational design.

`DELETE /api/v1/me/organisations/:organisationId` lets a member leave. The database rejects removal of the final owner, preserving tenant ownership. Existing owner transfer remains the path before an only owner can leave.

## Invitation continuation

The invitation URL initially carries a 256-bit token in its fragment. `POST /api/v1/invitations/pending` stores an encrypted, seven-day, HttpOnly, SameSite cookie. It is scoped to invitation API paths and marked Secure under HTTPS. The URL fragment can then be cleared. Signup, verification, sign-in, and MFA do not need the raw token in route query parameters or local storage. `GET /api/v1/invitations/pending` reports only whether a continuation exists and its organisation ID. `POST /api/v1/invitations/pending/accept` uses the cookie and the existing email-bound, single-use database acceptance function. Expired, revoked, wrong-email, and exhausted-seat invitations still fail closed. The original invitation link remains a fallback if the browser cookie is lost.

## Limits before staging

- The configured persistent local PostgreSQL logins and real SMTP delivery need independent verification. Automated tests use a disposable PostgreSQL cluster and in-memory mail capture.
- Company legal verification is not implemented. The status must remain `not_requested` until a separately reviewed workflow exists.
- Project-specific permissions are not implemented; organisation RBAC and tenant RLS control Projects and Assets.
- Subscription entitlements for engineering CRUD require an explicit product policy before adding a commercial gate.
- Production migration, operational secret rotation, email deliverability, monitoring, and deployment browser tests remain separate release gates.

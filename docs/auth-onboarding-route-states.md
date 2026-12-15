# Authentication and onboarding route states

The browser session comes from Better Auth's server cookie. Unverified and verified signed-out accounts have no authenticated route access. Verification uses an email address and a purpose-bound six-digit code.

| Route | Anonymous / unverified / verified signed out | Authenticated, profile incomplete | Authenticated, profile complete | Next action and navigation |
| --- | --- | --- | --- | --- |
| /signup | Account creation, privacy acknowledgement, sign-in link | Resume /onboarding | Open /app | Code entry after generic registration confirmation |
| /verify-email | Existing email and code, request/resend, sign-in | Resume /onboarding | Open /app | Success briefly shown, then /login; refresh permits existing code entry |
| /login | Email/password, recovery, registration, code verification | Resume /onboarding | Open /app | Pending invitation takes priority after sign-in |
| /forgot-password | Generic recovery request and back to sign-in | Available for recovery | Available for recovery | Neutral confirmation; no onboarding navigation |
| /reset-password | Token-bound new password and confirmation | Available; reset revokes sessions | Available; reset revokes sessions | Confirmation then explicit sign-in; refresh after token removal requires a new link |
| /onboarding | Redirect /login | Saved professional profile draft | Workspace choice if none exists; otherwise /app | Personal/company creation, or saved invitation review; sign-out only with session |
| /app/organisations/new | Redirect /login | Redirect /onboarding | Workspace creation | Newly created workspace |
| /accept-invitation | Seal invitation, registration/sign-in | Accept then complete profile | Accept then organisation workspace | Token removed from address bar; membership/email/seat checked by API |
| /app and workspace descendants | Redirect /login | Redirect /onboarding | Membership-scoped workspace | PostgreSQL RLS and API permissions enforce access independently |

Browser back and direct navigation rerun server route guards. Refresh resumes the PostgreSQL profile draft and the pending invitation cookie. Expired sessions redirect protected routes to sign-in. A verified signed-out user can sign in directly without registering again.

## Focused security changes

- Recovery and workspace forms prevent overlapping submissions while preserving retries.
- Identical workspace creation retries by the same owner within five minutes return the existing workspace. A transaction advisory lock serializes concurrent attempts. Other owners and distinct workspace details remain independent.
- Public entry screens resume authenticated users. Completed profiles with existing workspaces leave onboarding.
- Verification, reset and invitation emails share FAIP branding. Reset links retain the existing single-use one-hour expiry and session revocation.
- OTP verifier HMAC, ten-minute validity, five failed attempts, resend limits and replay protection retain the existing identity integration.
- Privacy copy remains pending approval. The existing acknowledgement integration is present; approved versioned policy recording remains outstanding.
- Live Mailjet receipt and the real account's password sign-in require user participation. Automated evidence uses disposable PostgreSQL and local mail capture.

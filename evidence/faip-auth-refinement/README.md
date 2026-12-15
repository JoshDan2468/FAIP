# FAIP authentication and onboarding evidence

All recorded account journeys use synthetic accounts, disposable PostgreSQL and local mail capture. Secrets are masked in screenshots and hidden in recordings. The normal application is checked separately against faip_dev.

## Browser journeys

- individual-onboarding.webm covers registration, code verification, professional draft save, refresh/resume, personal workspace creation, refresh, sign-out, protected-route rejection and returning sign-in.
- company-and-recovery.webm covers registration, company workspace creation, recovery request, opening the reset link, password update and sign-in with the new password.
- invited-member-mobile.webm covers preserving an invitation, registration, code verification, sign-in, invitation acceptance, professional onboarding and workspace access.
- existing-unverified-mobile.webm covers using an existing code after clearing registration browser state, and sign-in.
- session-expiry-mobile.webm demonstrates redirection after expiring sessions in disposable PostgreSQL.

PNG files capture significant stages of these journeys. Desktop and mobile email previews use the shared renderer and placeholder actions/codes, with no usable secrets. These previews demonstrate layout, while local capture journeys demonstrate integration.

The route-state matrix and focused security changes are documented in docs/auth-onboarding-route-states.md.

## Remaining external validation

Approved Privacy Policy content and versioned legal acknowledgement remain pending. Live Mailjet inbox receipt and the original persistent account's password sign-in require user participation. These automated recordings do not establish either outcome.
## Verification results

- API unit tests passed, 71 tests.
- PostgreSQL integration tests passed, 124 tests, including concurrent workspace retries, recovery transport failure, password reset replay/expiry, MFA, permissions and tenant isolation.
- Frontend tests passed, 86 tests.
- API/web typechecks and production builds passed.
- Lint completed with zero errors and eight pre-existing component fast-refresh warnings.
- Five WebM recordings decoded successfully with ffmpeg. Thirty PNG screenshots were generated and representative desktop/mobile/email states were visually inspected.
- Persistent application readiness returned HTTP 200 with database ok. The normal runtime and identity service use faip_dev with the existing 21 migrations.
- The existing account is active, verified, profile-complete, with one linked password credential and no active session at the final check.
- No live email was sent for this refinement. Persistent account credentials and records were inspected without modification.

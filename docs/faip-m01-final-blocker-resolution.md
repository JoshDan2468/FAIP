# M01 final blocker resolution — awaiting manual acceptance

## Implemented scope

- `apps/web/src/routes/signup.tsx`: neutral guidance for existing identities to sign in and create or join a company workspace.
- `apps/web/src/routes/app.index.tsx`: explicit Create company workspace label.
- `apps/web/src/routes/app.workspaces.$organisationId.tsx`: discoverable company creation link beside existing workspace controls. Reuses the existing company creation route and authorization.
- `apps/api/src/integrations/mail.ts`: maximum three attempts for a single mail payload, exclusively retrying ETIMEDOUT at CONN with no SMTP response. Backoff is 250ms then 500ms; total delivery deadline is 25 seconds. Each attempt owns its transport. Ambiguous submission failures, DNS failures, authentication and recipient/sender rejection are not retried. Logs contain delivery stage/category, never message content, tokens or credentials.
- `apps/api/src/tests/mail.test.ts`: controlled failures cover retry limits, identical payload reuse, permanent/ambiguous non-retry behavior and total deadline.
- `apps/api/src/tests/serve-workspace-qa.ts`: loopback frontend hostname selection permits separate localhost and 127.0.0.1 cookie scopes. Local capture remains the default; external mode is explicitly selected and recipient restricted.

No identity uniqueness, token generation, expiry, subscription, membership, tenant isolation or scientific execution rules were changed by this resolution. No new dependency or schema migration was introduced.

## Original fixture recovery

The original launcher had stopped. Following explicit owner approval, the stopped disposable cluster was backed up before recovery. Its local service credentials were rotated; no account password was changed. A new application signing secret requires fresh login and fresh pending verification/recovery requests. The recovered database contains no MFA accounts. Identity, password hashes, memberships, workspace, project and asset row digests matched before and after startup. See `evidence/faip-m01-final-blockers/recovery-integrity.json`.

Recovery helpers under that evidence directory are local operational scripts, not application features. They read private temporary credential files; secrets are not embedded in evidence. Persistent PostgreSQL was not used or modified. The company fixture is a separate database and application origin; the original fixture was not replaced.

## Verification

| Check | Actual outcome |
|---|---|
| Controlled mail and external recipient policy tests | 21 passed |
| Full API unit suite | 84 passed |
| Frontend suite | 161 passed |
| Disposable database integration suite | 138 passed; API pretest build passed |
| API and frontend typechecks | Passed |
| API lint and changed frontend file lint | Passed |
| Frontend production build | Passed |
| Full frontend lint | Existing 19 formatting errors and 8 warnings outside the changed files |
| Live company selection and registration form | Browser checked; screenshots in evidence directory; no form submitted |
| Original login and both signup origins | HTTP 200 |
| External inbox delivery and complete company/recovery journeys after recovery | Pending owner confirmation |

Detailed logs and screenshots: `evidence/faip-m01-final-blockers/`.

## Running applications and manual acceptance

| Fixture | Registration | Login |
|---|---|---|
| Original individual account | http://127.0.0.1:56688/signup | http://127.0.0.1:56688/login |
| Isolated company-first account | http://localhost:55709/signup | http://localhost:55709/login |

Keep these exact hostnames: cookies are not isolated by port alone. Both fixtures use the existing Mailjet SMTP transport restricted to the sole authorized recipient. Mailjet sender authorization was previously confirmed Active; SMTP acceptance is distinct from recipient-confirmed inbox delivery. Neither provider acceptance nor inbox delivery is newly claimed for a message not sent during this recovery.

1. Original fixture: sign in with the existing password; use Create company workspace and check switching and isolated content.
2. Company fixture: select Company, register with the authorized recipient, receive the email, verify, complete company setup and access the dashboard. Resend and confirm the latest code according to the existing policy.
3. Request password recovery through the frontend for an eligible account. Confirm inbox delivery and that its link opens the correct fixture. Reset, log in with the new password, confirm old password rejection and consumed-link rejection.
4. Report outcomes without sharing passwords, codes or reset links.

Both launchers are retained for manual testing, with an eight-hour lifetime from their respective startup. No commit, push, deployment, persistent database migration or M02 work occurred. M01 remains unaccepted until owner confirmation; external end-to-end checks are not represented as passed.

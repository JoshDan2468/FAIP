from pathlib import Path
import json,hashlib,html
r=Path.cwd();ev=r/'evidence/faip-m01-implementation';files=json.loads((ev/'changed-source.json').read_text())
checks=[
('Individual choice before details','PASS','Browser account-choice screen and registration; frontend tests.'),
('Company choice before details','PASS','Browser explicit Company selection; company URL preselection.'),
('Registration intent survives verification/login','PASS','Real individual/company signup, email-code verification and login; saved onboardingKind/persona.'),
('Automatic personal workspace','PASS','Real browser registration to dashboard, no confirmation/profile gate.'),
('Concurrent/repeated/interrupted personal provisioning','PASS','Real disposable PostgreSQL integration: five concurrent requests using a five-connection pool; lost-response/retry simulation; existing membership retained.'),
('Company required metadata and optional deferral','PASS','Real company form to dashboard; initial setup omits optional fields; existing server/database constraints unchanged.'),
('Optional professional enrichment','PASS','Real browser saved title while other enrichment empty; reload retained value; dashboard remained accessible.'),
('Returning single-workspace users','PASS','Real company and individual logout/login to direct dashboard; route tests.'),
('Last authorised workspace','PASS','Real multi-workspace account; /app resumed last visited authorised workspace. User-scoped preference tests.'),
('Invalid/revoked last-workspace fallback','PASS WITH LIMIT','Browser injected an unavailable ID and reached authorised chooser; unit tests cover removed IDs; existing integration covers removed membership/tenant denial. A real membership revocation during browser navigation was not performed.'),
('Workspace switcher and complete list','PASS WITH LIMIT','Real switcher and All workspaces links exercised; server pagination now accumulates complete authorised list. High-membership-count browser case not exercised.'),
('Invited member registration and explicit acceptance','PASS','Real invitation created through Team, mail catcher link, registration/verification/login/acceptance to Engineer company dashboard; one company membership and no personal workspace.'),
('Invalid invitation and no unrelated provisioning','PASS','Real-auth disposable integration tests sealed invalid invitations and retained zero unrelated workspaces; existing revoked/expired/wrong-email/seat rules regression suite.'),
('Password recovery','PASS','Real mail catcher reset; browser update succeeded; old password rejected; new password still required MFA. API tests cover invalid/reused reset tokens and revoked sessions.'),
('MFA','PASS','Real enrollment with generated authenticator, invalid code rejection, correct-code login to dashboard; API/frontend MFA regressions. Recovery-code replay coverage automated, not repeated in browser.'),
('Verification and registration error states','PASS','Browser password mismatch and invalid email code; correct code then succeeds. Automated expiry/resend/rate-limit/duplicate-account checks.'),
('Interrupted verification/company setup','PASS','Browser reload retained verification email; company onboarding reload resumed Company form with no type selection. Unsaved company field values are not persisted.'),
('Authorisation/tenant isolation/data preservation','PASS','Real restricted-role PostgreSQL suite; cross-tenant summary denied; engineering summary before/after repeated setup unchanged; existing identity/record/membership tests.'),
('Empty/populated summary counts for both kinds','PASS','Real PostgreSQL API tests: empty counts and two saved scenarios with 0 and 3 raw input keys; browser empty individual/company dashboards.'),
('Responsive desktop/mobile','PASS','1440x1000 and 390x844 browser screenshots inspected; document width equalled viewport width on signup/setup/dashboards.'),
('Keyboard and accessibility','PARTIAL','Native labelled fields/buttons, frontend accessibility assertions and focus behavior retained. Browser axe invocation returned zero executed/passed rules, so it is inconclusive. Full keyboard-only/screen-reader audit remains manual; no WCAG certification claimed.'),
('Scientific execution restrictions','PASS','No execution wiring or model changes; existing execution/entitlement denials pass integration regressions.'),
('Lint','PARTIAL','API lint and changed-web-file lint pass. Full web lint fails with 19 existing formatting errors in three baseline-unchanged files and 8 existing Fast Refresh warnings.'),
]
(ev/'acceptance-results.json').write_text(json.dumps([dict(criterion=a,result=b,evidence=c) for a,b,c in checks],indent=2),encoding='utf-8')
report='''# FAIP M01 - Authentication and Account Experience

Status: implemented and verified as described below; awaiting product owner manual review and acceptance. M02 has not started.

## Objective and scope

Connect account-type selection, verified authentication, minimum setup and correct workspace destination using existing Better Auth and workspace implementations. Repair only the diagnosed dashboard overview failure. No prediction execution, billing activation, advanced engineering features or dashboard redesign.

## Implemented requirements

- Individual/Company selection before identity details; selected context is visible. /register-company preselects Company. Existing invitation context displays Company/join-existing without another type question.
- Existing persona and onboarding_kind store initial setup intent at signup. Same-browser session storage remembers the pre-submit type; it is not an authorisation source. After signup, account data is authoritative. Passwords are not persisted by the application in browser storage.
- Authenticated POST /api/v1/invitations/setup uses the existing sealed invitation cookie path, validates identity and requires MFA proof when MFA is enabled. It completes minimum setup without inventing professional details or marking profile_completed_at complete.
- Personal provisioning uses the existing runtime role, withIdentity transaction, per-user advisory lock and faip_create_workspace database function. Memberships are rechecked under the same lock used for manual creation. At most one initial workspace is created across parallel setup calls and retries. Existing memberships take precedence; pending invitation or persisted existing-project intent prevents personal provisioning.
- Company setup retains required name/country/industry/size and defers optional company information to Organisation settings. Creating a workspace makes its creator its initial owner only through the existing creation function; it grants neither platform authority, legal verification nor paid activation.
- Professional enrichment is optional for dashboard access. Existing profile values/editing and optimistic version checks remain. Minimum setup and professional completion are distinct: registration.required reflects minimum setup, profileComplete reflects the existing professional completion timestamp.
- Exactly one authorised workspace opens directly. Multiple-workspace users resume a user-scoped local last-workspace hint only when it is in the server-authorised complete list; otherwise the chooser appears. All workspaces explicitly opens the chooser. Existing switcher is retained, with all authorised pages loaded.
- Existing verification, reset, invitation and MFA flows remain. Explicit reauthentication can open login without the existing authenticated-user redirect preventing password refresh. MFA submit has an in-flight guard.
- Dashboard SQL now counts jsonb_object_keys rather than calling nonexistent jsonb_object_length. Contract, data scoping and dashboard design are unchanged.

## Root cause and repair

Before implementation, disposable personal/company overviews failed. GET engineering-summary returned 500 while Projects returned 200. Captured PostgreSQL error: SQLSTATE 42883, function jsonb_object_length(jsonb) does not exist. The call was in scenario-summary SQL and failed even for empty workspaces. Replaced it with a correlated count(*)::int over jsonb_object_keys(s.model_inputs). Integration covers counts 0 and 3 without changing response contracts or tenant checks.

## Data, configuration and dependencies

No new packages, schema migrations, grants, policy changes or environment variables. No persistent database was accessed or modified. Existing migrations ran only inside test-created disposable databases, which were removed at shutdown. No bulk account reclassification, data deletion, commit, push or deployment. Browser-local last-workspace hints are user-keyed convenience values, never identity or authority. Session/verification/invitation secrets were not added to evidence. Build outputs are local generated files only.

## Exact source files

'''
for f in files: report+='- `'+f+'`\n'
report+='''
Additional deliverables: this report, acceptance-results.json, changed-source.json, baseline-hashes.json, final test/lint/build logs, screenshots/action snapshots and two browser recordings under evidence/faip-m01-implementation/. Earlier planning evidence remains in evidence/faip-m01-planning/.

Two existing exactOptionalPropertyTypes mismatches were corrected as type-only compatibility changes: optional project/asset PDF context and optional initialScenarioId now explicitly permit the undefined values their existing callers supply. An existing assessment source-link test was updated to include the already-present scenarioId; an async test now waits for the project option before selecting it. No engineering/report behavior was expanded.

## Acceptance results

| Criterion | Actual result | Evidence / limits |
| --- | --- | --- |
'''
for a,b,c in checks:report+=f'| {a} | {b} | {c} |\n'
report+='''
## Final automated commands and outcomes

| Command | Actual outcome |
| --- | --- |
| npm test --workspace=@faip/web | PASS: 161 tests, 22 files |
| npm test --workspace=@faip/api | PASS: 74 tests, 9 files |
| npm run test:integration --workspace=@faip/api | PASS: 138 tests; real disposable PostgreSQL and real Better Auth; pretest also builds API |
| npm exec --workspace=@faip/web -- tsc --noEmit | PASS |
| npm run typecheck --workspace=@faip/api | PASS |
| npm run typecheck --workspace=@faip/contracts | PASS |
| npm run lint --workspace=@faip/api | PASS |
| ESLint on changed web source/test files | PASS: exit 0; command orchestration and list captured in changed-source.json / changed-web-lint.log |
| npm run lint --workspace=@faip/web | FAIL: 19 pre-existing formatting errors; 8 existing Fast Refresh warnings |
| npm run build --workspace=@faip/web | PASS; local build only |

Full-lint error files are EngineeringOverview.tsx, EngineeringReports.tsx and app.workspaces.$organisationId.reports.tsx. SHA-256 comparison to the pre-implementation baseline confirms all three are unchanged. They were not reformatted because that would expand M01 into unrelated source changes. Existing pg parallel-query deprecation and Vite/Rolldown use-client/dependency notices remain; they did not fail tests/builds. Full-lint is not claimed green.

## Browser evidence

Real browser authentication, local file email catcher and temporary PostgreSQL were used; no mocked authentication or fabricated dashboard records. Important screenshots:

- 06-company-choice.png: final account-type choice screen.
- 02-individual-details.png through 05-individual-dashboard.png: individual registration, verification, login and auto-created dashboard.
- 07-company-details.png through 10-company-dashboard.png: company registration to required setup and dashboard.
- 12-returning-company-direct.png and 29-returning-individual-direct.png: returning account destinations.
- 13-multiple-workspace.png through 15-invalid-preference-chooser.png: switching, last hint and safe fallback.
- 16-invitation-entry.png through 19-invitation-outcome.png: real invitation registration/acceptance, with membership result in invitation-memberships.json.
- 20-mfa-enabled.png through 23-mfa-returned-dashboard.png: enabled authenticator, challenge, invalid code, successful dashboard return.
- 24-password-recovery.png through 28-reset-preserves-mfa.png: recovery, reset success, rejected old password and retained MFA.
- 30-optional-profile-saved.png and 31-optional-profile-restored.png: optional enrichment persisted.
- 11/32/33/34/35/36/37/38/39 screenshots: mobile dashboards/authentication/errors and interrupted setup.
- 40-signout-protected-redirect.png: sign-out returns to login.

individual-registration.webm: 62.0 seconds; company-registration.webm: 85.8 seconds. Both are actual 5fps browser recordings. An early individual capture shows a transient text-encoding artifact corrected during the run; final choice UI is captured in screenshot 06. Recordings include real pauses and tool-driven navigation, not a fabricated product demo. Screenshots and action snapshots record actual states; no claim that every existing application action outside M01 was exhaustively retested.

## Known limitations and outstanding issues

- Product owner acceptance is pending. Manual end-to-end experience review remains required.
- Full frontend lint remains blocked by the baseline-unchanged formatting issues above.
- Browser axe results have zero passes and zero executed applicability results; they are inconclusive, not a passing accessibility audit. Full keyboard/screen-reader acceptance remains manual.
- Last-workspace preference is local to the browser and user; it does not sync across devices. Missing/blocked storage falls back to the chooser. Actual revoked-membership browser timing and large membership-list UI were not reproduced; denial/pagination behavior has automated coverage as described.
- Company form fields not submitted to the server are not restored after reload; the Company setup path is restored, and the user can re-enter those four fields. Passwords are intentionally not restored.
- Existing historical users with no memberships and default intent have no reliable historical pre-registration selection to recover; no rows were bulk reclassified. Existing memberships always prevail. Existing invitation-kind users are asked to reopen an invitation rather than provision unrelated workspaces.
- Existing professional completion timestamp is not forged by minimum setup or optional draft saves. A partially enriched profile may continue to display Complete profile in the existing dashboard checklist; it does not block engineering access.
- No production mail delivery, production database, production build deployment, live payments, scientific validation or prediction execution was performed. Production registration still requires owner-approved privacy/legal content.
- Reauthentication route behavior is unit tested; browser MFA enrollment/login was verified, but the final reauthenticate query link was not separately rerun in a fresh browser after the last source update.

## Decisions within implementation discretion

No new business policy or architecture was chosen. Existing columns were reused for intent; the narrow setup POST is under the existing invitation-cookie path to preserve older pending cookies. The existing advisory-lock key is reused for initial provisioning/manual-creation serialization. Name is derived as <display name>'s workspace, truncated to fit the existing maximum. Last-workspace hints use localStorage keyed by user ID and are always intersected with current authorised memberships. Minimum setup is retryable if a response is lost; an incomplete optional professional profile is not marked complete. The approved privacy agreement and backend verification checks are retained.

## Product owner manual verification

1. From the repository root run `npm run dev:demo`. It creates a fresh temporary PostgreSQL cluster, API, frontend and local email catcher, prints the frontend URL and private inbox.json path, and stops automatically after 20 minutes. Keep that terminal open. Type `stop` then Enter for cleanup. No persistent database is required.
2. Open the printed URL plus `/signup`. Select Individual, enter identity details and consent, then use the six-digit code from the printed inbox.json for your test email. Login and confirm direct personal dashboard access with no profile or workspace-confirmation screen.
3. Sign out from the header menu. Select Company on signup (or use `/register-company`), register another test email, verify/login, supply the four required company fields and confirm company dashboard. Do not use real personal data; legal content is still a testing placeholder.
4 rendu. For a seeded verified disposable identity, login is `qa-owner@faip.example` / `Local-QA-password-2026!`. It follows minimum setup automatically. The seed is a real disposable identity, not a client authentication bypass.
5. Test returning login; create an additional company through `/app/organisations/new` to exercise the switcher and `/app?choose=true`. Visit one workspace, return through `/app`, and confirm last authorised selection. Use a fresh browser to confirm chooser fallback for multiple memberships.
6. In company Team, invite a new disposable email. Open its local captured invitation URL, register/verify/login with that exact email, explicitly accept and verify the Engineer role and absence of unrelated workspace creation. Existing capacity and membership rules remain enforced; record any actual blocker instead of bypassing it.
7. Use My profile to save optional information, reload, and confirm dashboard access with other fields blank. Use Account security for authenticator enrollment; keep generated recovery codes private. Sign out/login and verify invalid and valid MFA cases.
8. Use `/forgot-password` and the local captured reset URL. Confirm old password fails, new password succeeds and existing MFA remains required. Verify expired/invalid links show errors.
9. Repeat signup/setup on mobile width and with keyboard-only navigation; review labels, focus, errors, loading states, consent and the switcher. Check nonempty dashboard summaries after creating ordinary synthetic project/asset/scenario records through existing UI.

M01 stops here. No M02 work is authorised or started. Product owner manual review and explicit acceptance remain outstanding.
'''.replace('4 rendu.','4.')
(r/'docs/faip-m01-completion.md').write_text(report,encoding='utf-8')
# A simple local gallery for reviewing all screenshots and native browser videos.
parts=['<!doctype html><meta charset="utf-8"><title>FAIP M01 evidence</title><style>body{font:16px system-ui;max-width:1200px;margin:40px auto;background:#eef3f5;color:#102b3c}section{background:white;padding:24px;margin:24px 0}img{max-width:100%;height:auto}video{width:100%}a{color:#075966}</style><h1>FAIP M01 browser evidence</h1><p>Actual disposable application journeys. Product owner acceptance pending. See docs/faip-m01-completion.md for test outcomes and limits.</p>']
for name in ['individual-registration.webm','company-registration.webm']:parts.append(f'<section><h2>{name}</h2><video controls preload="metadata" src="{name}"></video></section>')
for p in sorted(ev.glob('[0-9][0-9]-*.png')):parts.append(f'<section><h2>{html.escape(p.stem)}</h2><a href="{p.name}"><img loading="lazy" src="{p.name}"></a></section>')
(ev/'index.html').write_text('\n'.join(parts),encoding='utf-8')
print('Wrote milestone report, acceptance matrix and evidence gallery')

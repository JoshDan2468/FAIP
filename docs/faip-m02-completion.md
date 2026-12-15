# M02 — Engineering dashboard and navigation

Status: implemented and verified within scoped dashboard/navigation work; awaiting product owner acceptance. The owner explicitly deferred M01 external recovery and company-first manual checks to release readiness. No further milestone started.

## Delivered

Retained the existing TanStack workspace shell and authorized overview endpoint. Replaced dark content surfaces with white panels and neutral backgrounds, navy navigation/actions, existing typography and outline icons. Added prominent New Prediction entry, actual assessment count, useful creation links, optional profile guidance, and clearer empty states. Assessments remain labelled input snapshots, not completed predictions. Existing loading/error components remain.

New Prediction opens the existing assessment preparation workflow. It now explains project, asset and saved-scenario prerequisites and links to missing prerequisite creation. Scientific execution remains gated. Existing 18-parameter scenario editor, immutable assessments, comparison, result persistence/execution infrastructure, asset explorer and input-review PDFs can be retained for subsequent engineering workflow work. Asset visualization and input-review reports are not represented as validated prediction results/reports.

Quick standalone predictions require an approved association/persistence decision: the current saved scenario and assessment relationships require project and asset context. M02 does not change that architecture or invent inputs, units, ranges or results.

## Files changed

All source paths below are under `apps/web/src/`:

| File | Reason |
|---|---|
| components/app/EngineeringOverview.tsx | Actual three-record metrics, prediction entry, optional profile note, factual empty/recent states |
| components/app/WorkspaceNavigation.tsx | Primary prediction shortcut, clear reports label, engineering permissions, readable mobile drawer title |
| components/app/engineering-shell.css | Neutral content/navy navigation, responsive dashboard styling and contrast |
| routes/app.workspaces.$organisationId.index.tsx | Consistent read/write gating of creation actions |
| components/app/AssessmentWorkspace.tsx | Prediction entry/prerequisite links, remove visible scenario UUID |
| components/app/PersistentAssessmentHistory.tsx | Remove unnecessary IDs/hash/build metadata from visible history presentation |
| components/app/EngineeringReports.tsx | Remove unnecessary internal metadata from report cards; retain factual execution state |
| components/app/Engineering.tsx | Actor display names or Workspace member fallback, filter internal identifiers from revision snapshots, remove ID copy widget |
| routes/app.workspaces.$organisationId.projects.tsx | Remove project UUID presentation |
| test/dashboard.test.tsx | Real count semantics, unknown count, entry permissions, optional profile and navigation regressions |
| test/assessment-workspace.test.tsx | Updated factual presentation assertions |
| test/engineering.test.tsx | Updated identifier/actor presentation regressions |

No backend API, authentication, billing, administration, dependency, schema or persistent database configuration change. Existing unrelated working-tree changes were retained. Operational artifacts and this report were added separately.

## Security and verification

Actual overview/workspace/current-user response field inspection found no credential, session-token or model-artifact-path fields. Routing UUIDs and membership references are identifiers, not secrets; necessary references remain in authorized API responses and URLs. Unnecessary UUID/hash presentation was removed from the inspected engineering cards. This is a scoped inspection, not a platform-wide secret audit; no credential rotation was indicated by these findings.

| Acceptance/check | Outcome |
|---|---|
| Individual empty and populated dashboards | Browser passed; populated data is two real draft projects created through frontend |
| Company dashboard | Browser passed; separate company remains empty after personal projects were created |
| Actual count semantics | Existing authorized backend counts reused; tests verify counts independent of recent-list limit; assessments not predictions |
| New Prediction entry | Browser passed, project selection works; missing asset link leads to existing workflow; execution remains unavailable |
| Navigation destinations | Ten personal links and company Team/settings loaded without error alerts |
| Mobile | 390px dashboard/drawer checked, no horizontal overflow; drawer title explicitly white on navy |
| Tenant/admin boundary | Separate signed-in identity receives404 for foreign summary/workspace,403 for admin overview |
| Frontend tests | 164 passed,22 files |
| API unit tests | 84 passed |
| Disposable DB integration | 138 passed, includes engineering/auth/authorization regression coverage; API pretest build passed |
| Frontend and API typechecks | Passed |
| Frontend production build | Passed |
| Changed frontend file lint | Passed |
| Full frontend lint | One existing formatting error in unchanged reports route, eight existing warnings; not a clean full lint result |
| Independent design evaluation | Interrupted by agent usage limit before final verdict; direct desktop/mobile browser review completed and identified contrast issue corrected |

Existing PostgreSQL query deprecation and build bundle warnings are in logs. No observed functional regressions in tested scope. A complete populated scenario/assessment/results browser journey was not claimed: this fixture has draft projects only, and scientific execution was not enabled. All enabled destinations loaded, but this does not assert that every billing/security/team mutation was manually executed.

## Evidence and manual review

`evidence/faip-m02/` contains automated logs, redacted field-only API findings, authorization/navigation checks, full-page screenshots and `dashboard-navigation.webm`.

Required screenshots: `01-individual-empty.png`, `02-individual-populated.png`, `03-company-dashboard.png`, `04-mobile-dashboard.png`, `05-new-prediction-entry.png`. Additional mobile navigation and prerequisite screenshots are included. Empty screenshot was captured before creating the two personal draft projects; company data remains separate. No SMTP messages were sent by the M02 test fixture.

Running isolated application: http://127.0.0.1:60918/login

Disposable account: `qa-owner@faip.example`, password `Local-QA-password-2026!`. This is an existing local QA fixture account, not production credentials or mocked authentication. Workspace switcher offers personal and M02 Engineering QA company workspaces. Use New Prediction, choose a saved project and follow Add a pipeline asset to inspect the actual next step. Resize to mobile and open Navigation. Registration remains available at `/signup` with local capture only. Launcher lifetime is eight hours from startup; review is local, not remotely published.

Existing M01 fixtures were left running at http://127.0.0.1:56688 and http://localhost:55709. No persistent PostgreSQL changes, commit, push or deployment occurred. Stop for owner acceptance; standalone prediction association and scientific approval remain owner/model-governance decisions.

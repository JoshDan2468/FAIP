# M04 restricted demonstration completion

Implemented and exercised the actual engineering input → immutable assessment → private Python model → persisted research-results journey. Awaiting owner acceptance; M05 not started.

## Scope and changed files

API: apps/api/src/modules/assessments/restricted-demo.ts (new explicit disposable policy); modules/assessments/execution.ts (request/worker/commit rechecks); modules/engineering/routes.ts and app.ts (discovery/execution wiring). Contracts: packages/contracts/src/schemas/assessments.ts (discovery/execution response and durable demoOnly marker). Disposable operations: apps/api/src/tests/install-restricted-demo.ts (new fixture-only named input-set/operator/workspace/expiry registry and narrow row-specific lifecycle authorization); serve-workspace-qa.ts (explicit restricted fixture, minimal worker and8hour runtime). Tests: database.integration.test.ts restricted authorization coverage.

Frontend under apps/web/src: components/app/NewPredictionEntry.tsx (authorized Load Demonstration Data); PersistentAssessmentHistory.tsx (Run Analysis, stable idempotency, bounded polling, reopen and safe failure states); AssessmentResults.tsx (new actual persisted outputs and Recharts transient); test/assessment-execution.test.tsx (new); test/quick-prediction.test.tsx.

No original Python model or artifact edits, no retraining, no new execution service, no production server enablement, no persistent migration. Existing M01–M03 changes retained.

## Authorization/invariants

Explicit launcher flag --restricted-assessment-demo creates a disposable faip_test database only. Scientific approval remains false/empty. Demo grants name input sets and bind exact18JSON numeric values, pinned model version, active verified setup-complete operator, active workspace and write membership, with expiry. Named sets support future explicitly approved additions. No arbitrary input execution, platform-admin grant or global model approval override. Request, worker and commit recheck authorization. Existing immutable snapshots/results, leases, retries(max3), idempotency, audit records and tenant constraints remain. Expired/revoked authorization cannot commit an in-flight output.

The fixture SQL installation is deliberately outside production migrations. It changes only this newly created disposable database. Ordinary production/staging execution remains disabled. Frontend controls are additional feedback, not the authorization boundary.

## Actual results and evidence

Browser: dashboard → Quick Prediction → Load Demonstration Data → review visible18values → select real QA project/asset → Save draft → assessment review → Prepare snapshot → Run Analysis → Completed → persisted results/chart. Signed out/in and reopened through Project Prediction history. Synthetic asset specifications reuse existing QA tests and are not inferred from model geometry.

Direct preserved original Python model executed separately with services/inference/tests/fixtures/input.json. All18persisted input values match. Classification1, raw severity0.2049, riskMEDIUM, hydrate flag, max subcooling and equilibrium match original. All100returned transient samples agree within1e-12 absolute tolerance; maximum time difference7.11e-15, temperature3.56e-15 from numeric JSON round trips. Scalar checks are exact. Actual execution completed in1attempt; durable metadata says demoOnly:true. Results are unvalidated research outputs, not operational recommendations or calibrated probabilities. Units/definitions/ranges remain unresolved.

Evidence: evidence/faip-m04 contains screenshots01–07, original/private/persisted JSON, actual-model-parity.json, live-rejection-reopen.json and test logs. complete-journey-condensed.mp4 removes idle duplicate frames from the actual entry recording and appends the actual execution/results recording; no successful screens were invented. Source WebM recordings retained. The first recording includes an expired session/re-login interruption; successful execution is in execution-results.webm.

## Verification

- Frontend full suite177passed; focused execution/Quick/assessment24passed.
- API unit84passed; disposable database integration139passed.
- Python27passed,1existing StarletteTestClient deprecation warning. Restored declared test dependency pypdf==5.1.0 in existing venv, no new repository dependency.
- API/frontend typechecks and frontend build passed; integration pretest API build passed.
- API lint passed; M04changed frontend files lint passed. Full frontend lint remains1existing formatting error in unchanged reports route and10warnings(including pre-existing shared-export warnings); not a clean full lint result.
- Live modified-baseline execution403; duplicate completed execution409; signed-in reopen completed:true. Integration covers cross-tenant denial, production restriction, revocation during inference, idempotent one-call execution, no scientific approval insertion and worker privilege boundaries. Existing engine tests cover controlled timeout/retry/model-mismatch failures; actual failure was not induced against the live Python demo.
- Real model execution, persisted scalar/series parity and browser success are verified separately from mocked transport failure tests.

Known limits: unrestricted customer execution remains blocked; no scientific validation was established. Scientific units and original classification/risk semantics remain unapproved. No completed-prediction dashboard count was invented. Dashboard still shows assessment counts. M05 can consume these persisted transient series alongside existing illustrative asset geometry without claiming a validated physical simulation. M06 can export the same safe result projection using existing PDF foundations; no new report-download control was added here.

## Manual demonstration

Application: http://127.0.0.1:63392/login
Local QA operator: qa-owner@faip.example / Local-QA-password-2026!
This is an explicitly authorized fixture account using actual Better Auth; no platform administrator privileges. Only its original personal workspace is authorized. Email remains local capture; no external messages sent.

Choose New Prediction → Quick Prediction → Load Demonstration Data. Inspect values, select Restricted model demonstration and FL-201 - North export flowline, save, continue, prepare and Run Analysis. Existing completed baseline is also available under Project Prediction → saved assessment history → Completed. Modified-baseline negative-test history is deliberately present and cannot run. Refresh/re-login retains results. Fixture runs for8hours from startup; private Python service remains loopback-only.

No persistent PostgreSQL modification, commit, push, deployment or M05 work occurred.

# FAIP Milestone 7C — Assessment Execution Engine

## Status and activation boundary

This milestone adds the execution service and additive PostgreSQL migration `0024_assessment_execution_engine.sql`. It does not add an HTTP prediction route, start a background worker from the API server, modify the internal baseline demonstration, or enable customer prediction execution. The service's `enabled` switch defaults to false and refuses `staging` and `production` environments.

No scientific model approval is seeded. The existing subscription service continues to return `model_validation_required` for `predictions.execute`, so a normal authenticated request is denied before queueing. A worker also defaults to denying workspace execution unless a trusted server-side entitlement recheck is provided. The current application has no production entitlement override or worker bootstrap.

The integration test inserts an explicitly test-only approval row into its disposable PostgreSQL cluster to exercise transitions. That row is marked `TEST ONLY — NOT SCIENTIFIC APPROVAL`; it is not a scientific finding and is never written to persistent `faip_dev`.

## Lifecycle

1. A trusted backend caller invokes `requestExecution` with an authenticated identity, workspace, assessment ID and request UUID. It checks the existing `predictions.execute` entitlement, requires workspace membership and `engineering.write`, and calls a narrowly granted database function. The function checks the exact pinned model version against the scientific approval table before queueing.
2. A dedicated worker login calls security-definer claim functions. PostgreSQL uses row locks with `SKIP LOCKED`, one active lease per assessment, a bounded lease, and a three-attempt ceiling. The worker login has no direct table access.
3. Before inference, the worker rechecks model approval and a server-side workspace entitlement, validates the immutable input and provenance snapshots, and recomputes the existing snapshot digest. Approval and entitlement are checked again before result persistence so a revocation during inference cannot publish a result.
4. The existing `InferenceClient` sends those exact saved inputs. Its configured URL, bearer credential, timeout and bounded response handling remain in force. The worker validates the full response and requires its returned model version to equal the assessment's pinned version.
5. Only a strict result projection is persisted: model version, classification, raw severity, risk label, hydrate flag, maximum subcooling, and the transient series/scalars. It omits operational status, insights, observations and recommendations. Severity remains an uninterpreted raw model output; no unit, probability or recommendation is inferred.
6. Completion requires the matching unexpired lease, the same snapshot digest, an active approval for that exact model version and a database-validated output shape. Stale workers cannot overwrite a reclaimed or completed assessment. Completion and failure are terminal; unavailable/time-out failures retry with bounded delay and attempts. Error details exposed in assessment history stay generic.

Requests with the same request UUID return the current assessment state. A different request UUID cannot start another execution for an assessment that already has one. A released assessment can resume with its existing request UUID after authorization becomes valid. Revoked model approvals cause queued work to return to `awaiting_scientific_authorization`; expired running work is released or safely failed by the reaper.

## Database and roles

Migration `0024_assessment_execution_engine.sql` is additive. It adds execution request/lease/retry columns and indexes to `engineering_assessments`, creates a version-pinned scientific approval table, and adds narrow transition/claim/complete/fail/release functions. It preserves existing assessment input, provenance, revision, model-version and digest fields as immutable.

`engineering_assessments` and `faip_scientific_model_approvals` retain forced row-level security. The normal `faip_runtime` principal receives only the enqueue function; it still has no assessment update/delete rights or approval-table access. `faip_assessment_policy` is a `NOLOGIN`, non-bypass function owner. `faip_assessment_worker` is a `NOLOGIN` group with function execution only and no table privileges. `faip_assessment_approver` is a separate `NOLOGIN` approval-management role; where `faip_owner` exists, the migration grants that migration role membership so an operator can record explicit governance decisions without granting the application principals that authority.

Database functions restrict lifecycle transitions and append safe audit events using the existing audit metadata allowlist. Inputs, provenance, outputs and service credentials are not copied into audit metadata.

## Result contract

The persisted result schema is strict and excludes unreviewed narrative fields. It validates 100 finite values in each transient series, allowed classification and risk-label values, booleans/numbers, and exact model-version equality. The Python response's non-projected fields are discarded. These software checks establish contract compatibility only; they do not establish scientific accuracy or approval.

## Verification

The disposable PostgreSQL integration coverage exercises migration application and repeatability, restricted worker-role access, tenant authorization, subscription denial, disabled/production gates, missing scientific approval, worker entitlement release/resume, duplicate requests, concurrent claims, exact version recording, retry, invalid response rejection, stale worker completion, result immutability, and the unchanged customer prediction denial. The existing 7A fresh-MFA/internal-demo regression test also passed as part of that suite.

All verification uses the test-created embedded PostgreSQL cluster and a controlled inference test double. No persistent database or model artifact is changed, and test output is not evidence of model validity.

Final checks:

- PostgreSQL/API integration: 134 passed.
- API unit tests: 74 passed across 9 files.
- Frontend tests: 152 passed across 20 files.
- TypeScript checks: API, contracts and web passed.
- Lint: API passed; web had 0 errors and 8 existing `react-refresh/only-export-components` warnings in unrelated UI components.
- Production builds: API and web passed. The web build emitted existing Rolldown dependency warnings about module-level `use client` directives.

## Remaining activation requirements

- Scientific/domain owners must provide and approve version-specific scientific evidence. The 18-input metadata and validation evidence remain separate approval requirements.
- Product/commercial owners must authorize prediction entitlements; the current `model_validation_required` denial remains in force.
- Before any controlled non-customer execution, add a dedicated worker deployment/bootstrap that uses the restricted worker login, performs a real entitlement recheck, has operational monitoring and shutdown controls, and is enabled only in an explicitly approved environment.
- Review and apply the additive migration through the established database release process only after backup and operator approval. This change has not been applied to persistent `faip_dev`.


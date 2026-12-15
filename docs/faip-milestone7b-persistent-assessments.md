# FAIP Milestone 7B — Persistent Engineering Assessments

**Status:** Implemented and verified against disposable PostgreSQL and synthetic browser QA data. The migration has **not** been applied to persistent `faip_dev` or production.

## Scope and safety boundary

Milestone 7B adds saved assessment preparation and workspace-scoped history for existing operating scenarios. It does not call the Python inference service, add customer prediction execution, create completed prediction records, change the Milestone 7A internal demonstration endpoint, or alter the `model_validation_required` entitlement restriction. Prediction readiness remains blocked pending scientific approval.

Migration `0023_persistent_assessments.sql` follows the repository migration sequence after `0022_operating_scenarios.sql`. The full migration sequence, including 0023, was exercised only by the disposable PostgreSQL integration and browser fixtures. Persistent `faip_dev` was not connected to or changed.

## Data model

The additive `engineering_assessments` table stores:

- Workspace, project, pipeline asset, operating scenario, source revision, and creator identifiers.
- A strict snapshot of all 18 model inputs and per-input provenance notes.
- A SHA-256 digest of the canonical ordered values and provenance.
- Pinned model identifier `legacy-v2.1-6dd24a11d145`.
- Lifecycle status, creation/completion timestamps, execution metadata, optional output snapshot, and allowlisted failure fields.
- A workspace-scoped request idempotency key.

Composite foreign keys tie the workspace, project, asset, scenario and source revision together. The existing scenario revision remains immutable; later scenario edits do not alter a prepared assessment. History indexes support workspace chronology and scenario revision lookups.

The table has ENABLE and FORCE ROW LEVEL SECURITY. Runtime roles can select and insert only; they cannot update or delete assessment records. The insert policy and database guard require an authenticated workspace owner, administrator, or engineer, require the actor to match `app.user_id`, verify that both snapshot JSON objects exactly match the referenced saved scenario revision, and permit only the initial `awaiting_scientific_authorization` state with execution/output/failure fields empty. A database audit trigger records a sanitized preparation event.

The enum reserves `draft`, `queued`, `running`, `completed`, and `failed` for future lifecycle work. No API currently transitions records into those states. The only implemented assessment creation state is `awaiting_scientific_authorization`; no prediction outcome is fabricated.

## Preparation and API behavior

The API exposes:

- `GET /api/v1/organisations/:organisationId/assessments?limit=&after=` — paged workspace history.
- `GET /api/v1/organisations/:organisationId/assessments/:assessmentId` — authorized snapshot detail.
- `POST /api/v1/organisations/:organisationId/projects/:projectId/assets/:assetId/scenarios/:scenarioId/assessments` — prepare a snapshot from a saved scenario revision.

Preparation accepts the expected scenario revision and an idempotency UUID; clients cannot submit replacement input values. The service checks workspace permissions, project/asset/scenario ownership, the current scenario revision, strict input types and all 18 provenance notes. Input values are read from the immutable saved revision. Missing values, invalid values, missing provenance, and stale revisions are rejected.

An idempotent retry returns the same record. A different key for the same scenario revision and model version also returns the existing record. Reusing a request key for a different source returns a conflict. Workspace locking, row locks and unique constraints prevent concurrent duplicate preparations. Assessment responses are marked `private, no-store`.

## History interface

The Assessment Workspace now includes persistent assessment history. Engineers with read permission can list and inspect authorized snapshots, review source revision, model version, digest, all input values and provenance, and navigate back to the source scenario. Preparation requires engineering write permission and complete values and source notes. The interface prominently communicates that scientific authorization is required and model execution remains unavailable.

## Future execution boundary

Execution is intentionally not implemented. Before adding it, the owner must approve input definitions, units, measurement bases, operating ranges, validation cases, and model use. A future internal worker/service should:

1. Reauthorize workspace access and the applicable scientific approval and entitlement at execution time.
2. Load only the immutable assessment snapshot and pinned model version.
3. Claim work transactionally with a unique execution/idempotency key or outbox and a concurrency-safe lease.
4. Validate the exact model response contract and model version before persistence.
5. Persist a single immutable completion or sanitized failure result, with timestamps and attempt metadata.
6. Make retries safe and preserve reproducibility; never accept arbitrary browser-supplied prediction inputs.

The internal baseline demonstration remains separate and unchanged. Customer prediction execution continues to be denied by the existing validation entitlement and readiness restrictions.

## Verification

Automated results:

- API unit tests: **74 passed**.
- Disposable PostgreSQL API integration suite: **132 passed**, including a direct runtime-role insert rejection when snapshot values differ from the saved scenario revision.
- Frontend tests: **152 passed**.
- API and web TypeScript checks: **passed**.
- API lint: **passed**.
- Web lint: **passed**, with 8 existing Fast Refresh warnings and no errors.
- API and web production builds: **passed**. Vite/Rolldown emitted existing dependency/directive and configuration warnings; see the test-results file in the evidence directory.

Browser verification used the disposable `serve-workspace-qa.ts` fixture and synthetic-only values/provenance. It exercised authenticated workspace setup, project/asset/scenario selection, blocked readiness, snapshot preparation, history reopen after reload, and confirmation that no model output was created. Browser console errors: **0**. At 390px, document width equaled the viewport width and exactly one main landmark was present.

Evidence:

- `evidence/faip-milestone7b-persistent-assessments/assessment-history-desktop.png`
- `evidence/faip-milestone7b-persistent-assessments/assessment-history-desktop-reopened.png`
- `evidence/faip-milestone7b-persistent-assessments/assessment-history-mobile-390px-selected.png`
- `evidence/faip-milestone7b-persistent-assessments/assessment-preparation-flow.webm`
- `evidence/faip-milestone7b-persistent-assessments/browser-verification.json`
- `evidence/faip-milestone7b-persistent-assessments/test-results.txt`

The test screenshots and recording show only synthetic QA records, clearly identified as non-operational data. They do not contain passwords, verification codes, tokens, or user engineering data.

## Remaining blockers

- Migration 0023 must be applied through the approved migration process before persistent environments can use assessment endpoints. This task deliberately did not apply it to `faip_dev`.
- Scientific approval is still required before prediction execution can be enabled.
- The lifecycle worker, queue/lease/outbox, output validation and immutable execution result persistence are future work.

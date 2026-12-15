# M04 restricted demonstration implementation plan

Owner approval: disposable development only, explicit operator/workspace, exact documented baseline18values, no scientific approval, no production enablement.

Reuse Node assessment engine and existing PostgreSQL transition functions, worker leases/retries, immutable input/output storage, private Python service and model artifacts. Add disposable-only row-specific demonstration grant checks at request/claim/commit, with expiry and membership rechecks. Never insert scientific approval or grant platform administrator privileges. Fixed documented input sets form an extensible registry; no browser-supplied approval.

Frontend: authorized baseline discovery and Load Demonstration Data; review unchanged values; existing saved assessment Run Analysis; actual queue/running/completed/failed state; persisted output cards and real transient series; saved history reopen. Backend remains authoritative if browser modified.

Relevant files: modules/assessments/execution.ts, restricted-demo.ts; engineering/routes.ts; app.ts; disposable fixture installer/launcher; contracts assessment schemas; NewPredictionEntry/PersistentAssessmentHistory/AssessmentResults frontend components and relevant tests. No original Python model edits. No persistent migrations.

Risks: authorization accidentally applying to nonbaseline rows, expiry/revocation during inference, duplicate requests, model mismatch, result polling/stale workspace updates. Tests must cover server rejection as well as UI, exact input/output parity and scientific production restrictions. User-visible severity is raw, units unresolved, outputs unvalidated for operational decisions.

M05 can project actual persisted transient outputs alongside existing illustrative asset geometry, without claiming physical simulation. M06 can reuse PDF foundations to export the same safe persisted output projection and limitations. Neither milestone is implemented here.

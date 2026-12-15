# FAIP Prediction Integration Plan

## Current boundary

FAIP has a private FastAPI inference service in `services/inference/`, a shared raw-input/response schema, an operator-configured Node HTTP client in `apps/api/src/integrations/inference.ts`, scenario readiness checks and a read-only assessment review. The Python service has `/health`, authenticated `/ready` and authenticated `/predict` endpoints. It loads the model at process startup, verifies artifact hashes and expected scaler feature order/count/classes, and sanitizes validation/numerical errors. The Node client validates requests and responses, uses a configured origin and bearer token, rejects redirects, caps response size and applies a bounded client timeout.

There is no current authenticated FAIP route that calls the client; no assessment submission/execution tables; and no completed-assessment history. The assessment workflow keeps `executionEnabled` false. Optional inference environment settings are validated as a pair but do not create a route or activate inference by themselves.

This plan is **not authorization to execute predictions**. No migration, feature flag or UI action should make execution available before the gates below are signed off.

## Approval gates

### Gate A — Contract and intended use

Obtain a named model owner and an independent flow-assurance reviewer. Approve a versioned specification for all 18 raw fields and every output:

- physical definition, measurement point, phase, sampling and measurement basis;
- canonical unit/reference conditions and explicit source-to-model conversion;
- stable asset vs operating-scenario vs assessment ownership;
- required/optional behavior, missing/uncertain measurements and provenance evidence;
- approved single-field and joint operating envelope, excluded regimes and out-of-domain policy;
- classifier target labels, regressor target units/scale, class/risk precedence, uncertainty and recommendation semantics;
- intended users and decision-support boundaries.

Resolve the documented pressure, gas-rate, diameter, salinity, H₂S, CO₂, wax, insulation, chemical-dose and age-definition conflicts. Do not transfer old form defaults or UI constraints as model facts. Preserve `insulation` as an integer until its owner-approved code mapping is documented.

### Gate B — Independent scientific verification

Supply authorized training/validation/test data lineage and independent reference cases. Define review-approved acceptance criteria before running evaluation; do not choose acceptance thresholds from current model output. Evaluate at minimum:

- reproducibility of the training and preprocessing pipeline with pinned provenance;
- a leakage-resistant holdout and, where available, external cases representative of intended sites and regimes;
- class confusion and especially high-risk false-negative behavior by regime;
- regressor error and target scale; calibration only if probability semantics are claimed;
- sensitivity, stability, uncertainty and out-of-domain rejection;
- expected/reference outputs for worked cases reviewed by an independent engineer;
- recommendation/status contradictions and safe communication of limitations.

Passing implementation parity tests is not a substitute for this gate. If the evidence is insufficient, the decision remains no-go; do not fabricate reference data or relabel synthetic outputs as validation.

### Gate C — Versioned executable release

Approve one deployable release that binds together:

- raw contract version and unit/mapping version;
- exact calculation source revision and feature order;
- exact scaler/classifier/regressor hashes and dependency environment;
- response schema and model version;
- signed release ownership, approval date, support window and retirement/rollback process.

Current `modelVersion` and artifact hashes are useful identity checks but do not bind all model code, scientific metadata and release approval. Change the runtime contract in an approved, versioned release rather than silently altering raw values or existing artifacts.

Resolve the transport edge cases documented in `docs/model-owner-validation.md`, including Python versus JavaScript integer limits and any response strictness/coercion differences. Keep cross-language negative contract tests for missing, extra, malformed, non-finite and boundary values.

### Gate D — Secure application boundary

Only after Gates A–C pass, design an authenticated server-side execution route. It must:

1. Authenticate the Better Auth session and re-check workspace membership and the required engineering permission on every request.
2. Validate that project, asset and scenario belong to the same authorized workspace and that the requested immutable scenario revision is still the selected revision.
3. Reject if any owner approval, contract version, input source, unit conversion, completeness, physical range, model version or service readiness gate is absent. Keep the default execution flag false and fail closed.
4. Construct canonical model input server-side from the approved snapshot. Never accept a browser-supplied inference URL, service credential, model version or permission claim.
5. Use private service-to-service networking with TLS (and mTLS if required by the deployment threat model), least-privilege secrets, rotation, restricted egress, rate/body limits and a controlled concurrency/queue policy. A bearer token alone is not a production network boundary.
6. Apply a documented end-to-end deadline. The current Node client uses a default 5-second timeout, configurable up to 30 seconds, with no retry; a caller timeout does not prove that Python stopped computing. Define cancellation, queue capacity, overload and ambiguous-timeout behavior before enabling writes.
7. Treat execution as idempotent by an assessment/run key. Do not blindly retry a timed-out request if completion is ambiguous. Do not return cached/stale values as a new completed run.
8. Validate output against the pinned schema and approved model version; reject unknown/mismatched versions. Do not relabel `severity` as probability or present legacy recommendations as approved action.
9. Emit privacy-safe audit events and operational metrics without raw sensitive engineering inputs or credentials. Keep a kill switch and a tested route to disable new runs and prevent misleading completion states.

The current service has no explicit queue, rate limit, Python-side execution deadline, retry policy or production resource/concurrency controls. The current client has a bounded response body and client timeout, but no retry. These are design gaps to close or explicitly accept before production execution.

## Proposed persistence (separate additive migration; not implemented)

An immutable assessment snapshot and its execution lifecycle need persistent storage. Existing scenarios and revision history are inputs to an assessment, not a completed assessment record. The schema has no assessment submission or prediction result lifecycle tables; migration `0022_operating_scenarios.sql` concerns operating scenarios only.

After the database backup/restore gate and migration 0022 operational acceptance, propose and review a **new additive migration** with the database owner. A minimal design is:

1. `engineering_assessments`: immutable tenant/workspace, project, asset, scenario ID and scenario revision; complete canonical 18-field input snapshot; provenance/source notes; input-contract and unit-mapping versions; snapshot hash; author and submission time; approval gate/result status. Composite foreign keys must enforce same-workspace ownership.
2. `prediction_runs`: one lifecycle row per idempotent execution request, linked to the immutable assessment; requested/approved model release and returned model version; execution state and timestamps; sanitized error code; validated result payload and schema version when completed; result hash and audit metadata. Prevent mutation of completed snapshots/results except through a new superseding record with explicit audit linkage.

Both tables require workspace-scoped RLS and server-side permission checks, appropriate indexes/unique idempotency constraints, append-only history protections and tests for tenant isolation, concurrency, retention and export. Store only engineering information needed for reproducibility. No migration should be applied as part of this milestone; persistent database state was not inspected here.

## Recommended implementation sequence

| Order | Deliverable                                                                                                                                               | Gate / acceptance                                                                                                                            |
| ----: | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
|     1 | Model owner supplies field, output, source-data and intended-use evidence; independent reviewer is named.                                                 | Contract is versioned; all unresolved metadata and recommendation semantics have explicit decisions.                                         |
|     2 | Create independent scientific validation dataset/protocol and report results.                                                                             | Pre-agreed acceptance criteria pass, including high-risk false-negative and out-of-domain behavior; otherwise stop or remediate/retrain.     |
|     3 | Approve and pin a release spanning code, artifacts, dependencies, input mapping and response semantics.                                                   | Repeatable hashes, provenance and release/rollback are independently reviewed.                                                               |
|     4 | Design and separately approve the additive assessment/run persistence migration; first complete the existing backup, restore and scenario-migration gate. | Disposable restore and PostgreSQL tenant/RLS tests pass; no persistent DB write occurs before approval.                                      |
|     5 | Implement the authenticated, permission-checked execution boundary behind a default-off server gate.                                                      | API, concurrency, idempotency, service outage, timeout, tenant isolation, audit and invalid-input tests pass using a disposable environment. |
|     6 | Run staging-only controlled evaluation with synthetic or owner-approved de-identified cases; keep customer execution off.                                 | Independent sign-off verifies outputs, limitations, kill switch, monitoring, rollback and no credential/data leakage.                        |
|     7 | Seek a separate explicit activation decision for any limited pilot.                                                                                       | Named operational owner, support/incident policy and monitored release are in place; widen only with evidence and approval.                  |

## Database and activation status

This milestone performed no database connection or write. The migration file `0022_operating_scenarios.sql` exists in the repository, but its live persistent-database journal state was not checked here. Prior operational reports recorded it pending; verify the actual state only in a separately authorized database task. The proposed assessment/run migration above is not present or applied.

The readiness API contract and assessment UI currently keep prediction execution disabled. Leave this unchanged. Do not start the private inference service for product use, add an execution caller, enable billing entitlement for predictions, or expose model outputs until all gates and separate authorization are complete.

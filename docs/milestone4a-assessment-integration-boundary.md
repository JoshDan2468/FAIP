# Milestone 4A: Assessment Integration Boundary

## Current state

FAIP's assessment preparation route is a read-only review over existing workspace-scoped project, pipeline asset, and operating scenario APIs. It does not create an assessment record, immutable snapshot, prediction request, or result. The page displays the scenario's persisted revision, inputs, source notes, and server-returned readiness findings.

The existing legacy model contract (`legacy-v2.1`) contains 18 required fields. Scientific unit, meaning, ownership, and operating-range approvals are incomplete. The scenario readiness API therefore reports `status: blocked` and `executionEnabled: false`; the assessment page preserves this state and does not expose an execution action. Unsupported engineering configurations are reported as **not assessed** because there are no approved configuration validation rules.

## Minimum future execution boundary

Prediction execution must remain a separate milestone. Before implementation:

1. The model owner must approve each input's definition, unit/reference basis, ownership scope, valid envelope, and conversion rules, plus the model artifact/version and output semantics.
2. A versioned server-side assessment contract must validate and normalize inputs. The browser must not call the Python service directly, and the Python inference service must not become an unauthenticated endpoint.
3. An authenticated API boundary must re-check workspace membership, engineering permissions, asset/project ownership, scenario revision, and idempotency before queuing execution.
4. The execution record must retain an immutable, provenance-complete input snapshot, exact contract and model artifact versions, actor/workspace scope, request state, and auditable result metadata. Result data must be tenant-scoped and protected by the existing authorization/RLS pattern.
5. Queueing, timeouts, retry policy, failure states, cancellation, and service health must be defined without returning fabricated or stale predictions as completed results.
6. End-to-end tests must cover invalid inputs, missing approvals, duplicate requests, concurrent scenario edits, authorization, tenant isolation, unavailable inference, and audit history.

## Persistence proposal

No assessment persistence is introduced in Milestone 4A. Before a future submission workflow, propose an additive migration for immutable assessment submissions and execution/result lifecycle records. Review the migration and RLS policies separately, verify a recoverable backup, and apply only through the approved migration process. Migration `0022_operating_scenarios.sql` is not changed or applied by this milestone.

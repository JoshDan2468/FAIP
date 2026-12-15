# FAIP Upgraded Model Integration Roadmap

## Decision

Keep the current FAIP inference service unchanged and prediction execution disabled. The supplied “upgraded” package is text-identical to the existing legacy Python source after line-ending normalization, its five model artifacts and generated report assets are byte-identical to current files, and it provides no release manifest, tests, training data or independent validation. Its only material additions are a standalone HTML dashboard and a dependency list that omits ReportLab while the API still imports it.

The smallest safe next milestone is **6B.1 — Release identity and owner confirmation**, a documentation/provenance gate with no model execution or database changes. Ask Salim to confirm whether he intended to supply a different release. Do not plan a replacement until a real code/artifact delta and its validation evidence exist.

## Milestones

### 6B.1 — Release identity and owner confirmation (recommended next)

**Deliverables**

- Salim confirms whether the attached folder is the intended upgraded release or a duplicate of the current legacy package.
- A release manifest identifies source revision, active model artifact names/hashes, dependency lock, model bundle version, build date and owner.
- A change log maps each claimed upgrade to source functions/artifacts and expected compatibility changes.
- The ReportLab dependency mismatch and competing `main.py`/`scenario.py`/`transient.py` calculations are resolved.

**Acceptance**

- Package identity can be reproduced from the approved source and artifact hashes.
- No unknown or duplicate artifact is selected by convention.
- All dependency imports used by the selected runtime are declared and pinned.
- Approval evidence is recorded; no model execution is enabled.

**Effort:** 1–3 days after Salim supplies the release notes/manifest.  
**Blocker:** Current supplied bundle has no model/artifact changes to integrate.

### 6B.2 — Scientific contract and capability approval

**Deliverables**

- Approved definitions, units/reference conditions, measurement sources and ownership for each of the 18 raw inputs.
- Approved single-field and joint operating envelope, exclusions, missing-value policy and out-of-domain behavior.
- One authoritative implementation for hydrate equilibrium, shutdown cooling, restart behavior, scenario thresholds, classifier labels, regressor scale and output semantics.
- Review of output recommendations, safe-window claims and report wording.

**Acceptance**

- A versioned contract is signed by the named model owner and independent engineering reviewer.
- Every old UI/report unit conflict is resolved explicitly; no existing default is assumed valid.
- `insulation` semantics are confirmed while it remains an integer transport field.
- No execution is enabled until Gate 6B.3 passes.

**Effort:** Owner/reviewer dependent; no reliable estimate until evidence is supplied.  
**Blocker:** Training metadata and definitions are absent from the supplied package.

### 6B.3 — Independent scientific validation

**Deliverables**

- Dataset lineage/license, target and label creation, training/validation split, full training environment and preprocessing provenance.
- Independent reference cases and agreed evaluation protocol.
- Metrics by regime, high-risk false-negative analysis, regression error, calibration if probability is claimed, uncertainty and out-of-domain behavior.
- Reproducible signed release tied to approved code and artifact hashes.

**Acceptance**

- Acceptance criteria are agreed before metrics are reviewed.
- Independent results meet the agreed criteria for a narrow named intended use.
- If evidence fails or is unavailable, the decision remains no-go; do not reinterpret software parity tests as science.

**Effort:** Unknown until data access and the scientific review owner are named.  
**Blocker:** No independent labeled dataset, metrics or model-owner approval was found.

### 6B.4 — FAIP execution boundary and persistence design (only after 6B.1–6B.3)

**Deliverables**

- Keep model calls server-side through the existing Node adapter; do not use the supplied HTML or expose the legacy FastAPI app directly.
- Add an authenticated FAIP execution route with Better Auth session verification, workspace membership/RBAC, project-asset-scenario consistency and pinned scenario revision checks.
- Construct canonical model input server-side under the approved contract and reject missing approvals, provenance, units, invalid ranges or unavailable model release.
- Propose a separate additive migration for immutable assessment snapshots and prediction-run lifecycle/results. Use workspace-scoped RLS, composite ownership constraints, idempotency keys and append-only results.
- Add staging-only controls: private networking/TLS, secret rotation, rate/body/concurrency bounds, total deadline, no blind retry after ambiguous timeout, audit/metrics without raw engineering values, and a tested kill switch.

**Acceptance**

- Existing session, workspace authorization and scenario revision checks remain authoritative.
- Request and result link to immutable input snapshot, provenance, contract/mapping version, artifact/code release and returned model version.
- Cross-tenant, stale-revision, duplicate, malformed, out-of-domain, timeout and model-unavailable cases fail closed.
- Prediction execution stays disabled by default and in production until a separate activation approval.

**Effort:** 2–4 engineer-weeks after scientific approvals and schema review.  
**Blocker:** No current assessment execution persistence exists; this requires a new additive migration, not a reset or schema sync.

### 6B.5 — Optional shutdown analysis and review export

Consider only after the analysis equations and labels are approved. Reimplement the requested capability as a separate versioned FAIP endpoint and export using existing workspace APIs and immutable snapshots. Do not copy `/shutdown-analysis` or `/report` directly. Keep the current assessment PDF clearly marked as preparation-only until approved model execution exists.

**Acceptance:** Analysis inputs/revision and algorithm version are persisted; scenario outputs have approved meaning and limits; report values, units, provenance and limitations reproduce the saved snapshot; tenant isolation and permissions are verified.

## Target architecture

```text
Authenticated FAIP browser
  -> FAIP Node API: session + workspace/RBAC + ownership + revision checks
  -> canonical versioned snapshot + idempotent execution record
  -> private Python inference service: pinned release + strict schema
  -> validated result stored against immutable assessment/run
  -> workspace-authorized review and export
```

The legacy API and supplied dashboard remain outside this flow. They have no FAIP session, tenant authorization or audit boundary. The supplied direct browser URL `http://127.0.0.1:8000` must not be wired into the product. Preserve the current adapter's server-only credential/origin behavior and strengthen release allowlisting and end-to-end execution controls before any future activation.

## No-go gates that remain

- No actual model/artifact delta or Salim-authored release manifest is supplied.
- No approved units, definitions, operating ranges, target semantics, output calibration, uncertainty policy or recommendations.
- No independent validation dataset/metrics or named scientific approval.
- Supplied legacy API lacks auth, has wildcard CORS and returns raw top-level output; its browser dashboard bypasses FAIP authorization.
- Supplied `requirements.txt` omits an imported ReportLab package and has no version pins.
- No assessment execution persistence/migration exists in FAIP; the existing scenario migration and any persistent DB state are outside this inspection.

**Recommendation:** Complete 6B.1 with Salim first. If he confirms this is the intended package, record it as a duplicate and keep the existing service. If he intended an upgrade, request the correct release artifacts and validation bundle before technical integration begins.

No prediction was executed, no joblib artifact was deserialized, no database was modified, and no code, commit, push or deployment was performed in Milestone 6B.

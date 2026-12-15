# FAIP Accelerated Delivery Roadmap

**Prepared:** 19 November 2026  
**Purpose:** Prioritize demonstrable product work while preserving tenant isolation, security and engineering credibility.

## Planning guardrails

- Do not rebuild the existing identity, MFA, onboarding, workspace shell, dashboard, project, asset, scenario, readiness, administration or billing foundations.
- Treat disposable-PostgreSQL browser evidence as evidence for that disposable environment only. The persistent development database last checked on 18 November still had migration 0022 pending; this audit did not connect to or change it.
- Keep prediction execution disabled until the model owner approves the contract, data provenance, limits, outputs and intended use.
- Do not label the landing-page 3D scene, a schematic asset view, fixtures or mock results as live measurements or validated engineering predictions.
- Estimates are engineering effort for one experienced full-time engineer, excluding external approval, account provisioning, procurement and infrastructure wait. Ranges are planning estimates, not commitments.

## Milestone sequence

### 1. Product and dashboard completion

**Objective:** Close the remaining release-polish and product-clarity work without reopening accepted Phase 1 dashboard features.

- **Deliverables:** Confirm one active workspace navigation; retire or explicitly mark the unused AppSidebar links to missing assessment/history/comparison/analytics/report routes; keep future capabilities visibly unavailable; approve privacy-policy content and versioned acknowledgement semantics; maintain responsive and accessible empty/error states.
- **Dependencies:** Product owner for launch wording and legal/privacy owner for approved text. No model or migration dependency for dashboard-only work.
- **Reusable:** Existing landing narrative/capability labels, WorkspaceNavigation, EngineeringOverview, profile/onboarding routes, dashboard tests and the Phase 1 closure evidence.
- **Estimate:** 1–2 engineer-weeks. A legal review may extend elapsed time.
- **Acceptance:** No active navigation points to nonexistent routes; available/planned/validation-required labels match actual functionality; keyboard/mobile navigation and personal/company empty/populated dashboard states pass focused browser checks; privacy acknowledgement stores only an approved version.
- **Risks/blockers:** Do not fill empty states with demo metrics. Privacy text and legal acknowledgement remain externally owned. The user-facing dashboard itself is already substantially complete.

### 2. Engineering workspace integration

**Objective:** Make already implemented asset/scenario/readiness functionality operational in the normal development environment.

- **Deliverables:** Reconcile the conflicting historical account evidence with the current cluster identity without recreating/resetting accounts; separately obtain and verify a complete backup and disposable restore; apply only migration 0022 with the repository migration runner; verify journal/schema/RLS; create dedicated authorized QA records only after the backup gate; run Project → Asset → Configuration → Scenario → Save Draft → Reopen → Readiness through the normal API and browser.
- **Dependencies:** Authorized PostgreSQL administrator backup access and a usable restore target. The migration was last confirmed pending; scenario tables were absent. This work must not reset or replace user accounts or existing engineering records.
- **Reusable:** apps/api/src/database/migrate-cli.ts, apps/api/src/database/migrate.ts, apps/api/migrations/0022_operating_scenarios.sql, engineering routes/contracts, OperatingScenarioWorkspace, and evidence/faip-phase2b-engineering-configuration.
- **Estimate:** 0.5–1 engineer-week after database access is supplied; external backup/admin wait is unbounded. This is operational acceptance, not a Phase 2B rebuild.
- **Acceptance:** Verified recoverable full backup exists; migration 0022 is journaled once; scenario tables, composite foreign keys, indexes, forced RLS and policies match the migration; API readiness passes; an authorized QA scenario can be created, edited, reopened and read as blocked; unauthorized/cross-tenant requests fail; predictions remain unavailable.
- **Risks/blockers:** Do not apply the migration until complete backup and restore verification pass. If admin access remains unavailable, leave the database unchanged and mark this milestone blocked.

### 3. Interactive 3D pipeline explorer

**Objective:** Turn the existing visual craft into the first real engineering exploration feature.

- **Deliverables:** Add a workspace asset-viewer entry point; render saved asset specification in an interactive 3D or schematic view; support orbit, zoom, reset, accessible property inspection and a 2D/specification fallback; label the visualization as schematic wherever route geometry is unknown.
- **Dependencies:** Existing workspace asset API and product design. This milestone does not require migration 0022 or prediction approval. A surveyed route/centerline, segment topology and coordinate reference are required only for geographically accurate geometry or segment selection.
- **Reusable:** Three.js, React Three Fiber, Drei OrbitControls, SceneBackdrop fallback patterns, SubseaCanvas lighting/loading patterns, AssetForm and the persisted pipeline asset specifications.
- **Estimate:** 2–4 engineer-weeks for a specification-backed schematic explorer; 4–6 weeks if approved alignment/segments and persisted spatial metadata are included.
- **Acceptance:** Viewer loads only the selected authorized workspace asset; dimensions shown agree with saved asset values; schematic geometry is clearly distinguished from surveyed geometry; there are no hardcoded readings, risk colors, model output or action recommendations; reduced-motion/mobile/WebGL failure paths remain usable; tenant and permission checks are independently tested.
- **Risks/blockers:** Existing asset length/diameter/wall-thickness/depth fields do not describe a real pipeline path. Do not make a straight schematic look like a surveyed alignment. Segment selection and cross-section outputs need an approved geometry contract.

### 4. Model validation and predictions

**Objective:** Decide whether the legacy model is fit for a narrowly defined decision-support use, then integrate it only if approved.

- **Deliverables:** Close model-owner questions on all 18 inputs and their units/scales, valid operating envelope, training data/labels and leakage, artifact lineage, output meaning, uncertainty/out-of-domain policy, recommendations and independent acceptance criteria. If approved, pin a signed/versioned model bundle, deploy the private service, add a tenant-authorized server caller and immutable request/result provenance, and retain a fail-closed execution gate.
- **Dependencies:** Named domain/model owner, training and validation evidence, independent engineering review, approved operational use and deployment/security review. Approval is an external gate and has no reliable calendar estimate.
- **Reusable:** Original Python source under apps/api/flowassurance_modelv2_1-main, services/inference schemas/API/manifest/tests, apps/api/src/integrations/inference.ts, shared inference contracts and docs/model-owner-validation.md.
- **Estimate:** Owner/independent review duration is unknown. Allow 4–8 engineer-weeks after all evidence and decisions are approved for production-shaped integration and validation; this excludes retraining or scientific remediation.
- **Acceptance:** Approved versioned contract and supported operating domain; independently reviewed metrics and failure cases meet agreed criteria; artifact hashes and training lineage are reproducible; Python/Node/API/browser contracts agree; inference is private, authenticated, tenant-authorized, bounded and auditable; no unsupported data coercion; a kill switch and out-of-domain rejection are verified.
- **Risks/blockers:** Units and definitions conflict across source/UI/report, valid ranges are not approved, and labels/metrics/training provenance are incomplete. The existing regression-parity tests prove software parity, not predictive validity. Keep predictions disabled until the gate is signed.

### 5. Assessments, reports and exports

**Objective:** Create the actual persisted engineering-assessment workflow after its input/output meaning is approved.

- **Deliverables:** Tenant-scoped assessment drafts linked to asset/scenario; versioned, immutable submitted snapshots; data-source/provenance records; assessment history and explicit comparison rules; approved result display; PDF/CSV or other specified exports that reproduce the exact snapshot and model version.
- **Dependencies:** Migration 0022 for scenarios; approved assessment lifecycle and authorization; model-owner gate for any predicted results. A clearly labeled non-predictive draft/readiness record can be designed before model approval, but it must not be called a completed assessment.
- **Reusable:** OperatingScenarioWorkspace/readiness UX, scenario contracts and revision strategy, API validation/audit patterns, project/asset detail views, report templates only after owner approval.
- **Estimate:** 3–5 engineer-weeks for a complete approved assessment/history/report slice after contracts are stable. A draft-only, non-predictive slice could be 2–3 weeks and proceed earlier.
- **Acceptance:** Assessment snapshot is immutable and tenant-isolated; permissions are enforced server-side; scenario/model/artifact/source/version provenance is visible; comparison is limited to like-for-like approved inputs; exported files match saved data and include units, limitations and validation state; reports never fabricate missing values or results.
- **Risks/blockers:** No assessment tables/routes exist in the primary app. The old nested demo frontend and generated legacy PDFs are not integrated product features. Model semantics and report claims require domain review.

### 6. Billing and subscriptions

**Objective:** Finish a real sandbox lifecycle only when provider and finance inputs are available; keep commercial activation separate.

- **Deliverables:** Genuine hosted Paddle sandbox checkout, authentic webhook verification/retry/reordering and reconciliation evidence; complete cancellation, renewal, failure/recovery and seat-decrease checks; document price/tax/seat and refund policy; retain existing immediate-seat-increase rejection.
- **Dependencies:** Authorized Paddle sandbox account, matching catalog, webhook destination/secret, isolated billing database login and finance/product decisions. Production payment requires a separate explicit approval.
- **Reusable:** Plan/subscription/entitlement schemas, sandbox adapter, webhook worker, billing UI, controlled provider tests and docs/phase7b-sandbox-completion.md / phase7b1-sandbox-e2e-verification.md.
- **Estimate:** 1–2 engineer-weeks for external sandbox verification and any small fixes after credentials/configuration; provider setup and financial review can extend elapsed time. Production commercial rollout is a separate 2–4+ week effort.
- **Acceptance:** Authentic sandbox evidence for the lifecycle; verified provider events are idempotent and tenant-bound; no test data is presented as a real charge; immediate increases remain denied; prices, tax and seat semantics are approved; production keys and live charges remain off until separately approved.
- **Risks/blockers:** No genuine provider transaction was established in repository evidence. The provider does not give the code a proven atomic preview-to-charge ceiling; do not re-enable immediate increases or claim a guaranteed maximum charge.

### 7. Production readiness

**Objective:** Prepare, independently review and authorize a secure deployment only after product and external gates pass.

- **Deliverables:** Choose and document hosting topology for web/API/private inference; environment/secret ownership and rotation; migration rollout/rollback; encrypted backup and proven restore; mail delivery and abuse controls; CI and supply-chain checks; monitoring, alerts, SLOs, incident and support runbooks; retention/residency and dependency policy; staging end-to-end acceptance.
- **Dependencies:** Production owner, hosting/database choices, security/privacy review, approved model/billing scope and validated release artifacts. No deployment is authorized by this roadmap.
- **Reusable:** API lifecycle/security middleware, Cloudflare-module web build configuration, explicit local migration tooling, local Compose, inference readiness checks, phase6 security and phase7 billing runbooks.
- **Estimate:** 3–6 engineer-weeks after topology and owners are selected, plus provider/security review and operational setup.
- **Acceptance:** Staging deployment uses separate least-privilege identities; recovery from a tested backup is demonstrated; migrations are explicit and reversible or have a documented forward-fix plan; private inference is not publicly routable; auth/MFA/rate limits/CSRF/CORS/session expiry are tested at deployed origins; alerting and incident owners are named; no feature is enabled without its approval gate.
- **Risks/blockers:** No production deployment workflow/configuration was found. The current local setup is not a production architecture; a successful local build or disposable integration suite is not a release sign-off.

## Parallel work and critical path

```mermaid
flowchart LR
  A["1. Product/dashboard closure"] --> B["2. Persistent engineering integration"]
  B --> E["5. Assessments, reports and exports"]
  C["3. 3D asset explorer"] --> E
  D["4. Model owner validation"] --> E
  D --> F["Approved prediction execution"]
  G["6. Billing sandbox E2E"] --> H["7. Production readiness"]
  E --> H
  F --> H
  B --> H
  C --> H
  A --> H
```

Recommended parallel streams:

- **Start now:** Milestone 3 can proceed using existing asset reads and specifications without migration 0022, if it stays schematic and contains no synthetic telemetry.
- **Separate operator task:** Milestone 2’s backup/restore/migration gate can proceed independently once authorized PostgreSQL backup access exists. No database write should precede a verified full restore.
- **Parallel owner work:** Milestone 4 evidence collection/approval can run alongside Milestones 2 and 3; engineering may prepare contracts, but prediction execution stays disabled.
- **Conditional parallel work:** Milestone 6 can run alongside engineering work only after sandbox account/catalog/webhook access is authorized. It is not a dependency for the 3D explorer.
- **Wait:** Full result-bearing Milestone 5 depends on both the scenario persistence gate and model/assessment approval. A non-predictive draft/readiness slice is separable.
- **Finish last:** Production readiness begins after product acceptance, required external approvals and topology decisions; it is not a substitute for them.

## Recommended next implementation milestone

**Build the Interactive 3D Pipeline Explorer MVP** against existing persisted asset specifications. It is the strongest demonstrable engineering-facing capability that can move forward without migration 0022 or model-owner approval. Keep the first version to a labeled schematic, saved dimensions/material/insulation details, camera controls, selection/accessibility and fallback behavior. Do not show the landing page’s synthetic station telemetry, risk gradient, hydrate status or recommended actions in the workspace.

In parallel, keep the persistent-database backup and migration task with the authorized database operator. That small operational gate is required before calling Phase 2B normal-environment acceptance complete, but it should not force a rebuild of its already tested code.

## Explicitly outside this roadmap

No production inference activation, live payment activation, database reset, credential change, administrator mutation, account rewrite, commit, push or deployment is authorized by this plan. No new engineering requirements or scientific definitions are invented here.

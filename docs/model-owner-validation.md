# Model contract and engineering validation gate

Review date: 1 November 2026. **Engineering assessment integration: BLOCKED, model-owner approval pending.** No customer predictions, form changes, unit conversions, retraining or model edits are authorised by this review. This document records the implementation, not a scientific validation certificate.

## Evidence and scope

Evidence inspected:

- [Source inventory](model-source-inventory.json): all 118 inventoried source files, including artifact hashes; original project at `apps/api/flowassurance_modelv2_1-main`.
- Original `app/main.py`: `InputData`, inline `simulate_shutdown_restart`, `compute_features`, `predict`, `generate_intelligence`, and report labels. This is the active baseline, not the alternate helper modules.
- Original `app/pipeline_utils.py`: alternate CLI pipeline and its example dictionary; `features.py`, `transient.py`, `scenario.py`: alternative implementations not imported by main.py.
- Original `frontend/src/routes/simulation.new.tsx`: field labels, defaults and UI constraints; `frontend/src/features/simulations/services/predictions-api.ts`: `toBackendInput` and `fromBackendResult`; `demo-prediction.ts`: explicitly illustrative heuristics.
- [Migrated pipeline](../services/inference/faip_inference/prediction.py), [Python schemas](../services/inference/faip_inference/schemas.py), [loader](../services/inference/faip_inference/loading.py), API/config and manifest; shared [TypeScript schemas](../packages/contracts/src/schemas/inference.ts) and [Node adapter](../apps/api/src/integrations/inference.ts).
- [Migration report](model-migration.md), [setup](../services/inference/README.md), [architecture](architecture.md), [API contracts](api-contracts.md), provisional `packages/contracts/src/types/predictions.ts`.
- Two original generated PDFs were text-extracted and three report PNGs visually inspected. They show predicted curves/risk labels, not paired measurements, dataset provenance or validation metrics. Their inputs/artifact identities are not recorded. Some plot thresholds differ from the active code's clamp; do not use them as fixtures for this bundle.

Repository search, excluding dependencies/builds/caches, found no training notebooks/scripts or training datasets (CSV/Parquet/XLSX). The six migrated regression cases were captured from the original code; they are software fixtures, not labelled field observations. Source comments mentioning Colab, Sloan proxies, Gulf of Mexico, or industry-grade behaviour establish author intent/labels only. They do not establish a dataset origin, reference correlation or validated operating region.

## Verified raw request contract

POST `/predict` requires every field below. Python uses strict finite floats except strict integer `insulation`; TypeScript uses finite numbers and a safe integer for `insulation`. No defaults, unit normalization or missing-value imputation occur. Integer-valued JSON numbers may populate float fields; booleans, strings, nulls, missing fields, NaN/infinity and unknown keys are rejected. A malformed/non-evaluable input is not replaced with a demo result.

**No scientifically supported operating range has been established for any input.** Existing UI limits below are implementation evidence only, never approved model bounds. Units marked “candidate” are supported by labels/code but still require owner confirmation against training data. All values pass directly into the model's feature pipeline unless the specific derived transformation below says otherwise.

| Required input | Type | Unit evidence / unresolved meaning | Old UI constraint (not scientifically validated) |
| --- | --- | --- | --- |
| T_inlet | finite number | Candidate °C, consistent UI/report labels | -50 to 250 |
| P_inlet | finite number | Bar labels; absolute versus gauge unknown | 0 to 1500 |
| Q_gas | finite number | UI MMscfd versus report m³/s; base conditions unknown | ≥0, no upper bound |
| Q_oil | finite number | Candidate bbl/day; standard versus flowing volume unknown | ≥0, no upper bound |
| Q_water | finite number | Candidate bbl/day; standard versus flowing volume unknown | ≥0, no upper bound |
| D_pipe | finite number | Active backend/report expect metres; old UI inches with explicit mapper conversion; confirm training basis and inner diameter | 0.1 to 60 in UI units |
| T_seawater | finite number | Candidate °C, consistent UI/report labels | -5 to 40 |
| gas_gravity | finite number | Specific gravity; reference gas/conditions unspecified | 0.5 to 1.5 |
| oil_API | finite number | Candidate degrees API; measurement/reference conditions unspecified | 5 to 70 |
| salinity | finite number | UI ppt versus report percent; mass basis unknown | 0 to 100 |
| H2S | finite number | UI ppm versus report percent; mass/mole/volume and gas/liquid basis unknown | 0 to 50000 |
| CO2 | finite number | UI mol% versus report percent; fraction-versus-percent scale unproven | 0 to 50 |
| wax_content | finite number | UI wt% versus report percent; fraction-versus-percent/sample basis unproven | 0 to 60 |
| asphaltene_index | finite number | Unspecified index definition, method and scale | 0 to 10 |
| insulation | integer | Backend branch is exactly 1 versus every other integer; UI percent is thresholded by old mapper | 0 to 100 in UI |
| chemical_injection | finite number | Candidate L/hour; inhibitor identity, concentration and effectiveness basis absent | 0 to 1000 |
| age_days | finite number | Candidate days; age since which event is unspecified | 0 to 30000 |
| shutdown_time | finite number | Candidate hours, matching time labels; supported shutdown/restart regime unknown | 0 to 240 |

Transport acceptance is not evidence that a value is physically meaningful. The raw schemas currently admit negative flows/pressure/time and non-binary insulation integers. The equilibrium calculation's pressure floor and temperature clamp are computational rules, not validated input limits. No new physical rejection rules are added in this milestone.

### Unit conflicts and tracing

| Topic | Evidence A | Evidence B / preprocessing | Finding and owner decision needed |
| --- | --- | --- | --- |
| Pressure reference | Old form/report: bar | Provisional FAIP interface: `inletPressureBarg`; active calculation uses `log(max(P,1))` without reference conversion | Gauge/absolute cannot be inferred. Confirm training pressure reference and approved conversion at a future boundary. |
| Gas flow | Old form: MMscfd | Original report: m³/s; mapper leaves Q_gas unchanged; CLI example 55; raw feature and `gas_velocity` use it directly | Unresolved scale and standard conditions. Neither label nor example proves training units. |
| Diameter | Old form: inches, default 12 | `toBackendInput`: `D_pipe / 39.3701`; backend: `D_pipe * 39.3701`; report metres; CLI example 0.2 | Old transport explicitly reconciles the labels. Training metre basis and inner/nominal diameter still require confirmation; raw service performs no incoming conversion. |
| Insulation | Old form: efficiency %, default 65 | `toBackendInput`: ≥50 becomes 1, otherwise 0; backend uses tau=24 for 1, otherwise 3.5; CLI 0 means bare | Explicit legacy UI mapping exists, but its 50% threshold and binary meaning have no validation evidence. Do not import this heuristic as approved physics. |
| Salinity | Old form: ppt, default 35 | Report: %; CLI 1.0; mapper leaves it unchanged; equilibrium penalty is -1.2 × raw salinity | Unresolved scale/chemical basis. No salinity conversion found. |
| H2S | Old form: ppm, default 120 | Report: %; CLI 0.03; mapper leaves it unchanged; H2S remains an ML feature | Unresolved scale/phase/composition basis. No conversion found. |
| CO2 | Old form: mol%, default 2.8 | Report: %; CLI 2.5; equilibrium bonus is 15 × raw CO2 | Percent/fraction and composition basis need confirmation; code is not a unit specification. |
| Wax | Old form: wt%, default 6.5 | Report: %, CLI 4; raw value affects slurry proxy and ML | Percent/fraction and sample method need confirmation. |
| Inhibition | Old form/report: L/h | Provisional FAIP interface: inhibitorDosePpm/inhibitorType; model uses exp(-raw injection/150) | Volumetric treatment and concentration are not mapped. Confirm chemical, active fraction, constant 150 and required operating basis. |
| Pipeline representation | Provisional contract includes waterCutPct and pipeLengthKm | Actual pipeline requires separate Q_water/Q_oil, has no length/inhibitor-type feature | Do not infer missing inputs, convert water cut to rates without evidence, or pretend extra inputs affect this model. |

The legacy mapper converts only diameter and insulation; no gas/salinity/H2S conversion was found. Current FAIP raw schemas carry unitless field names and intentionally perform no UI mapping. The provisional FAIP interfaces are not connected to inference, and current frontend assessment forms are unchanged.

## Exact preprocessing and feature order

The following is a description of existing code, not a proposed or independently validated engineering correlation. Constants and clipping must be justified by the owner rather than silently corrected.

1. Preserve all eighteen raw values. Compute `T_eq_base = 13.5 * log(max(P_inlet,1)) - 35.5`, add `22*(gas_gravity-0.55) + 15*CO2 - 1.2*salinity`, then clip the sum to [0,28]. The original P_inlet still remains unchanged in the raw ML column.
2. Set `tau=24` if insulation is exactly 1, else 3.5. Generate `time=linspace(0,shutdown_time,100)`. Calculate `temperature=T_seawater+(T_inlet-T_seawater)*exp(-time/tau)` and `subcooling_profile=max(0,T_eq-temperature)` elementwise. This active endpoint contains a shutdown cooling trace, not the older helper's separate restart-heating simulation.
3. Derive T_eq, maximum subcooling and minimum sampled temperature. The feature called T_final is the **minimum**, not necessarily the final sample for every numerically admissible input.
4. `time_below_eq=count(temperature<T_eq)*(shutdown_time/100)`; `growth_factor=time_below_eq*subcooling`; `water_fraction=Q_water/(Q_water+Q_oil+1e-6)`; `inhibition_effect=exp(-chemical_injection/150)`; `liquid_flow=Q_oil+Q_water`.
5. `D_in=D_pipe*39.3701`; `gas_velocity=Q_gas/(D_in²+1e-6)`. This is the existing named proxy, not evidence of a physical m/s velocity. `api_factor=(50-oil_API)/40`; `solid_nucleation=1+0.05*wax_content+0.1*asphaltene_index`; `slurry_viscosity_risk=water_fraction*api_factor*solid_nucleation`. No measured viscosity unit is established.
6. Construct a one-row DataFrame in the exact order below, apply the stored RobustScaler.transform, then classifier.predict and regressor.predict. Scaler metadata: centering/scaling enabled, quantile_range=(25,75), unit_variance=False. Its fitted values are reused unchanged; scaler statistics do not establish a training envelope.

```text
01 T_inlet              02 P_inlet               03 Q_gas
04 Q_oil                05 Q_water               06 D_pipe
07 T_seawater           08 gas_gravity            09 oil_API
10 salinity             11 H2S                   12 CO2
13 wax_content          14 asphaltene_index      15 insulation
16 chemical_injection   17 age_days              18 shutdown_time
19 T_eq                 20 subcooling            21 T_final
22 time_below_eq        23 growth_factor         24 water_fraction
25 inhibition_effect    26 liquid_flow           27 gas_velocity
28 slurry_viscosity_risk
```

No imputation or fallback prediction is performed. The unrelated original features.py replaces some non-finite values with zero, but it is not used by this active pipeline. Strict input validation precedes inference; numerical overflow/divide/invalid errors return sanitized 422. Finite input acceptance does not guarantee finite intermediate values or meaningful results. Underflow behaviour remains that of the current NumPy environment. A missing artifact yields 503, not fabricated output.

## Actual response contract and interpretation

Response wrapper: `{modelVersion, prediction}`. No response field establishes engineering safety or measured uncertainty.

| Field within prediction unless stated | Type / unit evidence | Verified behaviour / open interpretation |
| --- | --- | --- |
| modelVersion (wrapper) | string | `legacy-v2.1-6dd24a11d145`; digest-derived bundle ID, not scientific release certification |
| classification | integer 0/1/2 | XGBClassifier.predict; code labels classes safe/slurry, crystal formation, blockage alert. Training label definitions remain unknown. |
| severity | finite number; target unit unknown | Regressor output rounded to 4 decimals; no probability calibration or [0,1] guarantee established; service does not clamp it |
| risk_level | LOW/MEDIUM/HIGH enum | LOW if Q_water==0 or unrounded max_subcooling==0; else HIGH if class==2 or severity-before-rounding>0.55; else MEDIUM if class==1 or score>0.15; otherwise LOW |
| operational_status | string | Text chosen from raw class, not overridden risk_level; these can disagree |
| physics.max_subcooling | finite number; candidate °C temperature difference | Maximum transient subcooling rounded to 2 decimals |
| physics.hydrate_flag | boolean | Unrounded max_subcooling>0; not an observed hydrate/plug event |
| transient.time | 100 finite numbers; candidate hours | linspace from zero to submitted shutdown_time |
| transient.temperature_profile | 100 finite numbers; candidate °C | Calculated trace, not temperature measurements |
| transient.hydrate_equilibrium | finite number; candidate °C | Clipped proxy result; no authoritative equilibrium validation supplied |
| transient.max_subcooling | finite number; candidate °C difference | Unrounded maximum; can differ from rounded physics field |
| transient.min_temperature | finite number; candidate °C | Minimum sampled trace value |
| insights | string array | Deterministic rules using rounded subcooling thresholds 5 and 15 |
| observations | string array | Formatted maximum subcooling and submitted trace-end duration; labels °C/hours |
| recommendations | string array | Deterministic text selected by risk_level; unsafe to present as validated operating instructions without review |

The active endpoint does not call predict_proba. Alternate pipeline_utils.py computes class-based confidence, but that result is not served here. Legacy fromBackendResult clamps severity to [0,1], labels it as probability, invents wax/asphaltene/slug/corrosion proxy values and synthesizes operational summaries. That mapper and demo predictor are excluded from the migrated service and must not be reused as engineering validation.

## Artifact identity and provenance evidence

| Artifact | Bytes | SHA-256 |
| --- | --- | --- |
| scaler.joblib | 1575 | b6fac29dcf66b2f7507a2fa985bbbfa2f759c8b430608713c1158e8338c91df7 |
| classifier.joblib | 1790730 | bf7de648b26a7e5a7f171e376eda9b5d2037a685e3de52c8cfbb9288b957cdb9 |
| regressor.joblib | 1484092 | 8fe77d7fa4623e6761572496ffb7b13a97b0f9d10c206d63c9d87aa06b69cbb6 |

The [manifest](../services/inference/model-manifest.json) records those identities and original main.py SHA-256 `546bea5dfca63beb797a5e7cde4fafe5b9817db0a5bb51319e0fcdf970fb4802`. Copied and original artifact hashes match. Loader verifies all artifact bytes before any deserialization, checks 28 feature counts/scaler names, classes [0,1,2], and rejects scikit-learn inconsistent-version warnings. Joblib requires trusted operator-controlled files and manifest. Hash equality establishes file identity, not training provenance or scientific validity.

| Topic | Verified evidence | What remains unknown |
| --- | --- | --- |
| Dataset origin | No training dataset or collection metadata in supplied files | Source, permission/licence, fields/sites/dates/sample count and representativeness |
| Synthetic versus measured | UI demo explicitly illustrative; code includes simulated cooling/proxies | Whether any training observations/targets were synthetic, measured or mixed; generation method and validation against independent measurements |
| Target definitions | XGBClassifier objective multi:softprob, classes [0,1,2]; XGBRegressor objective reg:squarederror | Ground-truth definitions, severity units/scale, labelling procedure, noise/censoring and whether labels came from the same proxies |
| Training procedure | Fitted model/scaler objects exist; comments mention Colab | Training notebook, preprocessing fit population, sampling, splits/grouping, leakage controls, tuning, seeds and reproducibility |
| Validation and metrics | No evaluation metrics/split results; booster attribute dictionaries inspected are empty | Held-out/external validation, false-negative rates, regression errors, calibration, confidence/uncertainty and acceptance criteria |
| Supported conditions | UI limits and example values; comments reference Gulf of Mexico | Approved pressure/temperature/fluid/composition/flow ranges, joint envelope, steady/transient regimes, inhibitor types and exclusions |
| Environment | Scaler records scikit-learn 1.6.1; current local lock and Python 3.12.6 recorded | Complete training versions, source revision, artifact author/date and signed release lineage |
| Validation fixtures | Six migration cases match original outputs and preprocessing | They have no independent labels and establish no predictive accuracy, safety margin or deployment fitness |

Missing evidence is marked unknown, not inferred to be synthetic or real. No retraining, unit reinterpretation, artifact conversion or scientific formula changes were made.

## Technical boundary validation and remaining gaps

The private service requires an independent bearer token for readiness/prediction, has no CORS middleware or interactive docs, and is documented to bind loopback locally. Liveness is intentionally unauthenticated and minimal. Node supplies a fixed operator URL/token, rejects redirects, caps responses at 128 KiB, times out through response reads (default 5 seconds, configurable 1–30000 ms), validates input/output and sanitizes failures. It forwards no browser session/tenant credentials. Missing/invalid service auth gives 401; schema/numerical rejection 422; unavailable models 503. Node maps these to typed safe errors; there is no retry or demo fallback.

No public Node inference route or frontend call to the prepared adapter exists. GET and POST probes at `/predict`, `/api/v1/predict`, `/api/v1/inference/predict` return 404 from the current Node app. No deployment is inspected or configured by this gate: absence of CORS is not network isolation, and a configured bearer token is not encrypted transport. Private routing/firewalls/TLS and operating controls need their own deployment review.

The Node deadline bounds its HTTP wait; it does not establish a hard CPU/job deadline or terminate an already-running Python prediction. Service concurrency, resource limits, overload handling, request-size limits and observability are not verified production controls here. The operator-configured URL is syntactically restricted to an HTTP(S) origin, not independently proven to resolve to a private network.

Compatibility findings:

1. All eighteen field names/order match Python, TypeScript and raw feature order. Seventy-four missing/null/boolean/string/unknown/fractional-int cases reject consistently. All six emitted output fixtures validate in both languages, and the existing real Node-to-Uvicorn test succeeds.
2. **Known transport gap, preserved:** Python accepts arbitrary-size insulation integers; Node's Zod integer requires JavaScript-safe values. For interoperable callers use integers between -9007199254740991 and 9007199254740991. This is a transport limit, not a scientifically permitted range. Direct Python accepts 9007199254740992 while Node rejects it; tests record the mismatch without changing schemas. Python rejects a directly decoded float 1.0 for insulation, while Node's JSON serializer writes numeric 1 as integer syntax and the interoperable wire succeeds. A future protocol revision should explicitly harmonise these rules.
3. Python response models allow/coerce some shapes more broadly than the stricter Node output schema (unknown fields, lengths and metadata format). Actual output from this bundle conforms. Do not declare the schemas universally equivalent; keep versioned negative contract tests when changing either side.
4. Node checks modelVersion syntax, not equality to an approved bundle allowlist. Readiness verifies artifact hashes against the service manifest, not model-owner approval. Before an assessment endpoint is implemented, pin the approved bundle/contract and record input-unit specification, preprocessing revision and actual returned version for provenance. The current artifact-only ID does not attest to calculation-code changes.
5. Error mapping is technical, not scientific eligibility: 200/ready does not mean validated engineering use, and finite raw values do not establish an in-domain input. Unknown units/envelope and contradictory recommendation/status semantics remain blocking.

## Questions for the original model developer

Priority P0 blocks even a proposed assessment mapping:

1. For every input row above, supply the **training column unit and basis**, one worked raw training row, and expected intermediate/output values. Resolve gas flow, salinity, H2S, pressure absolute/gauge, CO2/wax scales and standard conditions explicitly. Are existing report labels or UI labels incorrect?
2. Confirm whether diameter was trained in metres and represents inner/nominal diameter. Is the old inch conversion approved? Was insulation trained as 0/1, continuous efficiency or another code? What evidence supports the UI's 50% threshold?
3. Define each class label and the regressor target, including units, scale, ground-truth measurement, class boundaries and labels for “formation” versus “blockage”. Is severity calibrated probability, an index or another quantity? Supply evidence rather than UI wording.
4. Provide approved single-field ranges **and joint operating conditions/exclusions**. Specify handling of absent/uncertain measurements, zero flow/water, negative/zero shutdown, non-binary insulation, out-of-domain inputs and extrapolation. Which use cases must be rejected rather than predicted?
5. Identify dataset origin/licence, synthetic/measured proportions and generation/collection/label procedures. Were target labels generated from the same equilibrium/subcooling proxies used as features? Explain leakage checks and external validation.
6. Provide the training notebook/source revision, exact dependencies, fit/split procedure, held-out test definitions, metrics by operating regime, false-negative performance, regression error/uncertainty and agreed engineering acceptance criteria.
7. Justify the equilibrium proxy constants/clamp, cooling time constants, sampling convention, chemical-inhibition constant, velocity/slurry proxies and risk thresholds 0.15/0.55. Supply correlation references or validation evidence. Confirm the active main.py implementation is authoritative over incompatible helper modules and old report plots.
8. Approve or replace (in a separately reviewed change) the immediate-treatment/safe-restart recommendations. Resolve class-based operational_status versus overridden risk_level and hydrate_flag semantics. Which outputs are informational, advisory or prohibited for operational decisions?

Priority P1 blocks any later production activation:

9. Identify artifact author, training/release date, ownership, source commit, dependency lock and approved bundle hashes. Define a signed/versioned release and retirement process covering both calculations and artifacts.
10. Supply independent domain review, uncertainty/out-of-domain policy, reference-case coverage, monitoring/drift/incident criteria and limits on automated decisions. Who has authority to approve use and withdraw a release?
11. Approve future mapping from FAIP inputs (water cut, rates, chemical type/dose, lengths) without inventing unsupported features. What additional measurements are essential, and which UI claims must be removed?

## Owner approval checklist — all pending

- [ ] Owner identity, authority, review date and supporting evidence recorded.
- [ ] All eighteen training units/scales/reference conditions confirmed; conflict table resolved individually.
- [ ] Worked raw examples and all intermediate transformations/28-column order confirmed against authoritative training code.
- [ ] Output target definitions/units, rounding, class/risk overrides and uncertainty interpretation approved.
- [ ] Individual/joint operating limits, exclusions, missing data and out-of-domain policy documented and independently reviewed.
- [ ] Dataset lineage/licence, synthetic/measured status, label creation and leakage controls supplied.
- [ ] Reproducible training environment and independent test/validation metrics meet explicitly agreed engineering criteria.
- [ ] Current artifact hashes, authoritative calculation revision and complete model contract/release ID approved together.
- [ ] Recommendation wording/status contradictions and intended decision-support limitations resolved.
- [ ] Transport integer/schema differences addressed in an approved contract revision; future Node caller pins the approved bundle.
- [ ] Separate approval granted for designing/implementing a tenant-scoped assessment integration; no customer activation implied by signing this review.

Owner/reviewer: **not provided**. Evidence links: **pending**. Approved units/contract revision: **pending**. Approved calculation revision/bundle: **pending**. Decision/date: **not approved**. This checklist is a review record template, not a claim that any box has been satisfied.

## Checks executed for this gate

Python: **25 tests passed** (including seven new cross-language contract checks), six original-output/preprocessing comparisons, original-source hashes/AST equality, artifact loading/integrity, API validation/auth and real Node-to-Uvicorn call. `pip check` passed. One existing Starlette/HTTPX TestClient deprecation warning remains.

TypeScript: **40 API unit tests passed** (including new non-finite field coverage, response-stream timeout and public-route absence checks). API and contracts typechecks passed. API lint passed with zero errors/warnings; tracked whitespace checks passed. This gate does not claim that the previous 119-test full-suite count was rerun; unrelated frontend/database suites and builds are historical migration evidence and were not needed for documentation/test-only changes. No temporary inference listener remained after testing.

Only this documentation, supporting doc links and test files were changed for the validation gate. Original/migrated calculations, model artifacts, runtime schemas/adapter, frontend forms, authentication, subscriptions and tenant security remain unchanged. No public predictions, commit, push or live integration occurred.

## Integration decision

**Stop at validation.** Software parity and common transport behaviour are verified. Engineering integration is blocked by unresolved units/scales, unknown target semantics, absent training/validation provenance, unapproved operating limits and recommendation safety. Technical work still required before a later approved integration includes explicit contract harmonisation, approved code/artifact identity pinning, deployment controls and tenant/provenance design. Model-owner evidence and a separate approval are required before proceeding; this milestone activates nothing.

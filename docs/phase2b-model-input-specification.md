# FAIP Phase 2B — Legacy Hydrate Model Input Specification

## Scope and confidence

This specification records the raw request contract of the active FAIP hydrate model. It does not certify the scientific meaning, units, operating envelope, or predictive fitness of any value.

Primary sources:

- Original active model: `apps/api/flowassurance_modelv2_1-main/app/main.py`, `InputData`.
- Migrated strict request schema: `services/inference/faip_inference/schemas.py`.
- Shared transport contract: `packages/contracts/src/schemas/inference.ts`.
- Field-label and preprocessing audit: `docs/model-owner-validation.md`.

The original Python `InputData` model requires all 18 fields: seventeen are declared as `float` and `insulation` as `int`. The migrated strict inference schema additionally rejects non-finite float values; the original Pydantic declaration does not itself declare that finite-value restriction. Draft scenarios may omit values while being prepared, but that does not change the model request contract. No automatic unit conversion or defaulting is performed. `insulation` remains an integer in the draft API as well.

**No scientifically approved valid range has been established for any field.** Legacy UI ranges are implementation history only and are not validation limits. Candidate units below are clues from labels or code; none has been approved against training data by a domain owner. Existing code does not establish whether a value is an asset property, operating condition, or assessment-specific measurement; the provisional ownership column is a workflow placement only.

## Required input inventory

| Exact model field | Python model type / required; migrated transport validation | Engineering meaning established by the source | Provisional value ownership | Unit evidence (unconfirmed) | Valid range | Source and unresolved questions |
| --- | --- | --- | --- | --- | --- | --- |
| `T_inlet` | Python `float` / required; finite by migrated schema | Inlet temperature by field name; measurement point, phase and basis are unspecified. | Scenario candidate | °C appears in legacy labels. | None approved. | Original `InputData`; confirm point, phase, unit, source and training envelope. |
| `P_inlet` | Python `float` / required; finite by migrated schema | Inlet pressure by field name; absolute/gauge reference unspecified. | Scenario candidate | bar appears in labels; reference and training basis unresolved. | None approved. | Original `InputData` and active calculation; confirm reference, unit and envelope. |
| `Q_gas` | Python `float` / required; finite by migrated schema | Gas flow input; reference conditions and rate basis unspecified. | Scenario candidate | Legacy UI uses MMscfd; model report labels m³/s; no confirmed conversion. | None approved. | Original `InputData` and mapping audit; resolve unit and standard conditions. |
| `Q_oil` | Python `float` / required; finite by migrated schema | Oil flow input; standard/flowing volume basis unspecified. | Scenario candidate | bbl/day is a legacy candidate. | None approved. | Original `InputData`; confirm unit, volume basis and envelope. |
| `Q_water` | Python `float` / required; finite by migrated schema | Water flow input; standard/flowing volume basis unspecified. | Scenario candidate | bbl/day is a legacy candidate. | None approved. | Original `InputData`; confirm unit, volume basis and envelope. |
| `D_pipe` | Python `float` / required; finite by migrated schema | Pipeline diameter input; inner, outer or nominal basis unspecified. | Asset candidate; no mapping | Active report uses metres; old UI used inches with a conversion. Training basis is unconfirmed. | None approved. | Original `InputData` and active conversion; confirm diameter definition/unit and mapping to current asset geometry. |
| `T_seawater` | Python `float` / required; finite by migrated schema | Seawater temperature; measurement depth and source unspecified. | Scenario candidate | °C appears in legacy labels. | None approved. | Original `InputData`; confirm depth/source, unit and envelope. |
| `gas_gravity` | Python `float` / required; finite by migrated schema | Gas gravity input; reference gas and conditions unspecified. | Assessment candidate; ownership unresolved | Specific gravity is suggested by legacy labels; reference basis unconfirmed. | None approved. | Original `InputData`; confirm reference, conditions and asset/scenario ownership. |
| `oil_API` | Python `float` / required; finite by migrated schema | Oil API gravity input; measurement conditions unspecified. | Assessment candidate; ownership unresolved | Degrees API appear in legacy labels. | None approved. | Original `InputData`; confirm method, conditions and ownership scope. |
| `salinity` | Python `float` / required; finite by migrated schema | Salinity input; chemical basis and scale unspecified. | Assessment candidate; ownership unresolved | Legacy UI says ppt; model report says percent; no conversion is implemented. | None approved. | Original `InputData` and active calculation; confirm basis, scale, source and ownership. |
| `H2S` | Python `float` / required; finite by migrated schema | H₂S composition input; phase/composition basis unspecified. | Assessment candidate; ownership unresolved | Legacy UI says ppm; model report says percent; no conversion is implemented. | None approved. | Original `InputData`; confirm scale, gas/liquid basis and conditions. |
| `CO2` | Python `float` / required; finite by migrated schema | CO₂ composition input; fraction/percent basis unspecified. | Assessment candidate; ownership unresolved | Legacy UI says mol%; model report says percent; training scale unconfirmed. | None approved. | Original `InputData` and active calculation; confirm scale, composition basis and conditions. |
| `wax_content` | Python `float` / required; finite by migrated schema | Wax content input; sample and percentage basis unspecified. | Assessment candidate; ownership unresolved | Legacy UI says wt%; model report says percent; training scale unconfirmed. | None approved. | Original `InputData`; confirm method, basis and ownership scope. |
| `asphaltene_index` | Python `float` / required; finite by migrated schema | A raw “index” field; calculation, method and scale are not defined. | Assessment candidate; ownership unresolved | No unit or index scale established. | None approved. | Original `InputData`; define the index and determine its source and ownership. |
| `insulation` | Python `int` / required; strict integer | Exact code behavior: integer `1` selects a 24-hour time constant; every other integer selects 3.5 hours. This is not a validated classification. | Asset candidate; no mapping | No unit established. Legacy UI percent/threshold conversion is unapproved. | None approved; accepting other integers is transport behavior only. | Original `InputData` and active branch; confirm code meaning and permitted values. No percent conversion is applied. |
| `chemical_injection` | Python `float` / required; finite by migrated schema | Chemical injection input; chemical, active concentration and effectiveness basis unspecified. | Scenario candidate | L/hour appears in legacy labels; not confirmed against training data. | None approved. | Original `InputData` and active calculation; confirm chemical, concentration, basis and model constant. |
| `age_days` | Python `float` / required; finite by migrated schema | Age in days by field name; the reference event is unspecified. | Assessment candidate; ownership unresolved | Days suggested by the field name. | None approved. | Original `InputData`; define what event starts the age and whether it is asset-level or assessment-specific. |
| `shutdown_time` | Python `float` / required; finite by migrated schema | Shutdown duration input; supported operating regime unspecified. | Scenario candidate | Hours appear in legacy labels and time handling. | None approved. | Original `InputData` and active transient code; confirm unit and treatment of zero/negative values and restart regimes. |

## Assessment-preparation policy

- Values are entered into a workspace-scoped operating-scenario draft. A populated field is reported as user-entered draft data; an optional source note can record the user's stated basis. The application does not label that note or value as independently verified.
- Empty inputs remain missing; no sample readings or model defaults are inserted.
- The request type is checked against the strict transport schema. Non-finite numeric values, strings, booleans, nulls, and non-integer `insulation` are rejected.
- Unit/definition and range approval are still unresolved for all 18 fields. Therefore readiness remains **blocked** even when all values are present and transport-compatible.
- Prediction execution is not enabled from the scenario or readiness interface. No inference request or model output is produced by this phase.

## Questions requiring domain-owner approval

1. Confirm the model training data provenance, labels, unit conventions and valid single-field and joint operating envelopes.
2. Resolve absolute/gauge pressure, gas standard conditions, oil/water volume basis, diameter definition, salinity/H₂S/CO₂/wax scale and chemical dose basis.
3. Define `insulation` codes and approve any mapping from existing asset metadata.
4. Define `asphaltene_index` and the event referenced by `age_days`.
5. Decide which composition and age values are stable asset properties versus scenario or assessment inputs.
6. Specify excluded regimes, out-of-domain handling, uncertainty treatment and required measurements before any prediction workflow is considered.

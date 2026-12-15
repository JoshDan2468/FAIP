# Milestone 5A — Future voice-entry integration boundary

Voice-assisted entry is not implemented in FAIP. This document records a safe integration boundary for future design and review; it does not authorize microphone capture or model inference.

## Fixed field allowlist

Any future transcription adapter must map proposals only to the existing `modelInputSpecification` allowlist, preserving its exact field names and order:

`T_inlet`, `P_inlet`, `Q_gas`, `Q_oil`, `Q_water`, `D_pipe`, `T_seawater`, `gas_gravity`, `oil_API`, `salinity`, `H2S`, `CO2`, `wax_content`, `asphaltene_index`, `insulation`, `chemical_injection`, `age_days`, `shutdown_time`.

The original request contract requires every field. Seventeen values are finite numbers; `insulation` is an integer. Drafts may omit fields. No categorical options or scientifically approved defaults, ranges or units are currently defined.

## Proposed interaction boundary

1. Capture speech only after a user explicitly starts a future voice-entry action and grants microphone permission.
2. Treat transcription output as a temporary proposal. Do not write it directly into the saved scenario or current draft state.
3. Map a proposed value only when the transcript unambiguously identifies an allowlisted field. Unknown fields and ambiguous speech remain unresolved text for the user; never create new model fields.
4. Since units and reference bases are unresolved, do not infer, normalize or convert spoken units. If the user states a unit, display it in the proposal for confirmation and keep the numeric value unconverted. Ask for clarification when the spoken number or field is ambiguous.
5. Show a review list with each recognized field, original draft value, proposed value, stated source note, and any validation issue. Require explicit per-field confirmation or rejection before applying a proposal to the editable draft.
6. After confirmation, pass the proposed raw string through the existing finite-number / integer validation. Invalid proposals remain visible and cannot be saved until corrected.
7. Saving remains the existing authenticated workspace-scoped create/update flow. Edits to an existing scenario must retain `expectedVersion` concurrency checks; a copied scenario must be created as a separate draft through the existing create API.
8. Never let an unconfirmed transcript overwrite existing inputs. Do not infer provenance: a voice-derived source note must be explicitly reviewed and confirmed by the user.

## Privacy and engineering controls

- The voice feature must never invoke the Python prediction service or generate engineering conclusions.
- Do not persist raw audio or transcripts by default. Any proposed retention requires a separate privacy and security review.
- Keep workspace permissions and server-side scenario validation unchanged.
- Label voice-derived entries as user-confirmed inputs only after confirmation; do not describe them as verified measurements.
- Keep scientific readiness blocked while approved units, definitions and valid ranges remain unresolved.

## Current status

Milestone 5A adds no speech-recognition package, microphone control, audio upload, transcript storage or voice-to-field automation. A future implementation requires product/privacy approval and domain-owner confirmation of the field definitions and unit behavior before any conversion logic is considered.

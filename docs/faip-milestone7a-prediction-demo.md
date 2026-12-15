# FAIP Milestone 7A: Internal Prediction Demonstration

## Scope

Milestone 7A adds a restricted demonstration of the existing private Salim model. It does not alter the model artifacts, the 18-input feature schema, feature preprocessing, prediction calculations or model version. It does not add customer scenario execution or assessment persistence.

## Access and execution boundary

- `INFERENCE_DEMO_ENABLED` defaults to `false`; environment validation rejects it in production, and `createApp` also gates the route when `NODE_ENV` is production.
- The only enabled write request under platform administration is `POST /api/v1/admin/model-operations/demo`. Existing admin mutation paths remain denied.
- Every request is behind the active platform administrator grant and the existing five-minute fresh sign-in and MFA requirement. The demo has a separate limit of three runs per operator per minute.
- The request body must be the empty JSON object. The service URL, service token, input fixture and model version are controlled by the server. No browser input can select a customer scenario or change the inference destination.
- The 18-field baseline is the original model example used in `services/inference/tests/fixtures/input.json`. Its canonical JSON SHA-256 is `3376a07a8c52e570c8e925477609acb8531e8a316e48e8a4283e0a0cb0a60044`. The server verifies this checksum at startup.
- The Node adapter retains its bounded timeout, response-size limit, strict contract validation and sanitized transport errors. The demo additionally rejects a model version other than `legacy-v2.1-6dd24a11d145`.
- The response is a strict projection. It omits upstream `operational_status`, insights, observations and recommendations. It contains actual returned transient arrays, but not the legacy service's separate shutdown-analysis output.

## Interface and report

The protected Platform Control Room's Model Operations page shows the exact baseline values and digest before execution. It displays the actual model response, execution timestamp, model bundle, classification, raw severity, risk label, hydrate flag and subcooling values. Severity is not described as a percentage or probability. Units are called unresolved/unapproved. The actual returned transient arrays feed the chart and PDF plot. The page states that this is an internal, scientifically unvalidated demonstration and that the outputs are not for operational use.

The downloadable PDF contains the exact inputs, selected actual outputs, model identity, timestamp, fixture hash and a plot of the returned transient arrays. It contains no operational recommendation. The older legacy `/report` route now passes its computed transient structure into the intelligence helper, no longer inserts the helper's unapproved recommendations into the report, labels model units unapproved and uses ASCII field names in place of unsupported chemical subscripts. The legacy report's ReportLab requirement is pinned to 5.1.0; PDF text is covered by a regression test.

## Preserved customer restrictions

`executionEnabled: false` in engineering readiness and the subscription service's `model_validation_required` denial for `predictions.execute` are unchanged. The internal demo is not exposed as a general prediction endpoint, is not available in production, and does not create or authenticate a user session.

## Verification evidence

Automated API integration tests use the repository's disposable embedded PostgreSQL cluster. The successful endpoint test uses the existing baseline prediction capture and verifies its exact 18-field input, output projection, fresh MFA, active admin grant, rate limit, disabled flag, invalid model version, service outage handling and absence of recommendations. The Python regression calls the actual legacy report endpoint with the existing model artifacts and parses the generated PDF text.

Browser screenshots, the browser recording and rendered PDF pages are saved under [`evidence/faip-milestone7a-prediction-demo/`](../evidence/faip-milestone7a-prediction-demo/). The browser run uses a disposable embedded PostgreSQL database, synthetic platform-operator account and loopback-only private model service. No persistent `faip_dev` connection or database migration is used.

Final verification on 2026-11-21:

- API unit tests: 74 passed; API PostgreSQL integration tests: 131 passed.
- Frontend tests: 150 passed; inference service tests: 27 passed.
- API and frontend typechecks, lint, and production builds passed.
- Chromium completed the fresh-MFA baseline run at desktop 1440×1000 and mobile 390×844. The response rendered classification, risk label, raw severity, hydrate flag, maximum subcooling and all 100 returned transient samples; there were no page errors or mobile horizontal overflow.
- The generated two-page PDF and every rendered page were visually inspected. It contains exact baseline inputs, actual returned outputs and transient data, with the unvalidated-use notice.
- Non-blocking warnings: eight existing React Fast Refresh lint warnings; Vite/Rolldown dependency notices about module-level `use client` directives; one Starlette `TestClient` deprecation warning; and Poppler display-font notices for Symbol/ArialUnicode during PDF rendering. No glyphs were missing in the inspected PDF pages.

## Scientific status and limitations

The prior regression capture for this exact baseline is a software-parity check only. It is not independent scientific validation, accuracy evidence or certification. Input units, operating envelopes, severity meaning, risk thresholds and recommendations still require model-owner and domain approval. This demonstration must not be used for customer engineering decisions.

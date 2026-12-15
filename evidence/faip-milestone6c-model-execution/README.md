# Milestone 6C model execution evidence

This run exercised the repository's existing, hash-verified FAIP copy of Salim's model. It did not execute or alter the separately supplied package, modify model equations, use PostgreSQL, or open a public prediction route.

## Isolated runtime

- Python 3.12.6 in a disposable virtual environment under the system temporary directory.
- Dependencies from `services/inference/requirements-lock.txt`; `pip check` passed.
- FastAPI 0.136.3, Uvicorn 0.49.0, Pydantic 2.14.2, NumPy 2.4.6, pandas 3.0.3, scikit-learn 1.6.1, XGBoost 3.2.0, joblib 1.5.3, ReportLab 5.1.0, HTTPX 0.28.1.
- Original Python app and verified artifacts were copied to a disposable temporary directory. The original API was exercised with in-process HTTP/ASGI requests. The FAIP private service was also run on loopback only for a real Node adapter call; its temporary token is not saved here.
- Model source and artifact digests matched `services/inference/model-manifest.json` before loading.

## Input and prediction

The exact 18-field request is [`request.json`](run-20261120T214747Z/request.json). It is the baseline example in `apps/api/flowassurance_modelv2_1-main/app/pipeline_utils.py` (line 105) and matches the existing inference test fixture. This is a genuine software example, not an independently validated engineering case.

The original `POST /predict` returned HTTP 200. The key output was classification `1`, severity `0.2049`, risk label `MEDIUM`, and maximum subcooling `24.0`; the complete output, including 100-point transient arrays and recommendations, is in [`legacy-prediction-response.json`](run-20261120T214747Z/legacy-prediction-response.json). The authenticated private service returned HTTP 200 with model version `legacy-v2.1-6dd24a11d145`, and its nested prediction matched the original API and the existing regression capture. That match verifies software parity only, not prediction accuracy.

`POST /shutdown-analysis` returned HTTP 200 with 12 heuristic checkpoints. Its output is [`shutdown-analysis-response.json`](run-20261120T214747Z/shutdown-analysis-response.json); these checkpoints and operating-window labels are not scientifically validated.

## Report endpoint result

The unchanged original `POST /report` failed with HTTP 500 and `PDF Generation Engine Crash: 'transient'`. In `main.py`, the report path calls `generate_intelligence` without passing `transient`, while that helper reads `result['transient']['time']`. The exact response is [`legacy-report-error.json`](run-20261120T214747Z/legacy-report-error.json).

A separate disposable source copy was used to verify the smallest candidate correction: pass the already-computed `transient` object into that helper call. The corrected copy returned HTTP 200 and a 3,342-byte PDF. The repository source was not changed. [`report-fix-validation.json`](run-20261120T214747Z/report-fix-validation.json) records the comparison; [`legacy-report-after-isolated-fix.pdf`](run-20261120T214747Z/legacy-report-after-isolated-fix.pdf) and [`report-page-1.png`](run-20261120T214747Z/report-page-1.png) are test artifacts from that temporary copy.

The PDF is one page and visually readable overall. Poppler reported missing display fonts `Symbol` and `ArialUnicode`; the H₂S and CO₂ subscripts render as gaps. The PDF also contains unapproved engineering labels/recommendations and is not suitable for customer use. Use an embedded font covering these glyphs and add approved scientific disclaimers before any report release.

## FAIP integration boundary

The private Python service passed liveness, authenticated readiness and prediction. The Node `createInferenceClient` was called from a Node process over real loopback HTTP and returned an output matching the original API; see [`node-adapter-check.json`](run-20261120T214747Z/node-adapter-check.json) and [`node-adapter-response.json`](run-20261120T214747Z/node-adapter-response.json). The public FAIP API still has no inference caller: its regression test confirms `/predict`, `/api/v1/predict`, and `/api/v1/inference/predict` return 404. The assessment readiness code keeps `executionEnabled: false`, and `predictions.execute` entitlement is always denied with `model_validation_required`.

The focused Node API route suite passed: 1 test file, 10 tests. A Starlette/HTTPX TestClient deprecation warning was emitted by the pinned test stack; it did not affect endpoint results.

## Interpretation

This demonstrates successful model software execution for the documented baseline sample. It does not demonstrate scientific accuracy, calibrated risk, acceptable operating envelopes, or approval of the generated recommendations. Do not expose these results as customer predictions until the input metadata, independent validation, output interpretation and immutable assessment controls are approved.
## Verification test results

- Isolated Python inference suite: **25 passed**, with one Starlette/HTTPX TestClient deprecation warning.
- Focused Node API route suite (`apps/api/src/tests/app.test.ts`): **10 passed**; prediction routes remain absent.
- `pip check`: no broken requirements.

The final run is `run-20261120T214747Z`. The earlier `run-20261120T214714Z` directory is a setup diagnostic, not a model result: the original app's startup emoji could not be written to a Windows CP1252 redirected stream, producing `UnicodeEncodeError`. No request completed in that attempt. The harness used a UTF-8 sink on the successful run. `run-20261120T214656Z` is an empty directory from the initial source-example lookup.
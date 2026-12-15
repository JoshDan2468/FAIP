# FAIP Predictive Model Inference Service (Python)

## Overview

Engineering assessment integration remains blocked pending the [model-owner validation gate](../../docs/model-owner-validation.md). It records all inputs/outputs, unit evidence, unresolved scientific questions and known Python/Node transport differences. Service readiness and regression parity are not approval for engineering decisions.

The supplied legacy `/predict` pipeline is now copied into this standalone private service. The preserved original is `apps/api/flowassurance_modelv2_1-main`. See [discovery, units, regression results and migration details](../../docs/model-migration.md). The old provisional contract has been replaced by the raw model contract described below.

## Implemented service

`faip_inference/api.py` provides the FastAPI factory, lifespan and authentication; `loading.py` verifies artifact hashes and loads once per process; `prediction.py` contains extracted active calculations; `schemas.py` defines the eighteen raw inputs and actual response; `config.py` reads operator environment settings. `models/` holds three byte-identical local copies excluded from Git. `model-manifest.json` records their hashes and bundle version. Tests and baseline fixtures are under `tests/`.

Use Python 3.12 from this directory:

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements-lock.txt
.venv/Scripts/python.exe -m pytest
.venv/Scripts/python.exe -m pip check
```

Set an independently generated random `INFERENCE_SERVICE_TOKEN` of at least 32 characters in process environment, then run `.venv/Scripts/python.exe -m uvicorn faip_inference.api:app --host 127.0.0.1 --port 8001 --no-access-log`. `.env.example` documents settings; dotenv is not loaded automatically. Optional INFERENCE_MODEL_DIR names an operator-controlled artifact directory. A clean checkout must provision the three artifacts from the preserved source or private storage and match the manifest. Missing secrets fail startup; missing/corrupt artifacts fail readiness with 503.

`requirements-lock.txt` captures the complete tested development environment; `requirements.txt` lists direct runtime dependencies, and `requirements-dev.txt` adds regression tooling. The lock is local compatibility evidence, not the original training environment. The tested Starlette/HTTPX combination emits one TestClient deprecation warning; tests still pass.

GET `/health` returns minimal liveness. GET `/ready` and POST `/predict` require bearer service authentication. Prediction takes exactly the eighteen raw legacy fields (see `tests/fixtures/input.json`) and returns `{modelVersion,prediction}`. Inputs are finite JSON numbers; insulation is an integer. Unknown fields, strings, missing fields and non-finite values fail 422. No unit conversions or undocumented operating bounds are applied. Numerical failures are sanitized. No CORS, interactive docs, report/scenario APIs, old authentication or payment code is imported.

The nested prediction retains classification 0/1/2, rounded severity (a regression score, not calibrated probability), risk_level, operational_status, physics, a 100-point transient trace, insights, observations and recommendations. Legacy overrides can make class and risk_level differ. No confidence, blockage time or additional risk models are invented. Artifact-derived modelVersion is provenance, not scientific validation. Legacy recommendation text is retained output, not endorsed operational guidance.

Tests compare six inputs to the actual original endpoint and independently captured baseline JSON, intermediate calculations and source ASTs; they verify original hashes, model integrity and API failures. Original import uses temporary storage and disables bytecode. Baseline recapture is explicit: `.venv/Scripts/python.exe tests/capture_legacy.py`. Ordinary tests never update fixtures. ReportLab is dev-only for importing the original, not required by production inference.

The prepared Node client is `apps/api/src/integrations/inference.ts`, with shared validation, fixed configured origin, bearer authentication, redirect denial, bounded response, total timeout and sanitized errors. INFERENCE_INTERNAL_URL, INFERENCE_SERVICE_TOKEN and INFERENCE_TIMEOUT_MS are server-only settings. No browser/public prediction route is enabled. A future assessment route must check identity/tenant/permission and persist provenance; map units only after owner confirmation.

Keep loopback binding for local work. Deployment requires private networking/firewalls and TLS or a trusted encrypted mesh; bearer authentication does not provide mutual TLS. No deployment is configured. Joblib deserialization can execute code: use only reviewed operator-provisioned files and a protected manifest, never uploads. Artifacts remain Git-ignored; distribution should use private versioned storage, least-privilege access, encryption and hash checks, with read-only mounts and no public static assets.

Training data, notebooks, full environment and validated operating limits are missing. Scaler metadata records scikit-learn 1.6.1; other pinned versions describe local compatibility, not recovered training versions. Backend/UI units conflict. Software parity is not scientific accuracy or production validation. See [scikit-learn persistence](https://scikit-learn.org/stable/model_persistence.html) and [FastAPI lifespan](https://fastapi.tiangolo.com/advanced/events/).

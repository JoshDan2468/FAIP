# FAIP Predictive Model Inference Service (Python)

## Overview

This service houses the integration seam for the flow assurance predictive model developed by the model owner.

## Architecture Boundary

- **Hosting**: Python (FastAPI / Uvicorn container or microservice).
- **Communication**: Called exclusively by the Node.js API (`apps/api`) via internal network HTTP with mutual service token authentication.
- **Responsibility**:
  - Model asset loading and initialization.
  - Scientific calculation (multiphase hydrate equilibrium envelopes, subcooling calculations).
  - Feature validation and inference execution.
  - Latency profiling and model version tagging.

## Model Owner Integration Checklist

The model owner needs to provide:

1. Serialized model artifacts (`.pkl`, `.onnx`, `.pt`, or pipeline bundle).
2. Exact training feature list and expected units (e.g. pressure in barg or psia, temp in °C or °F).
3. Valid input operational envelope limits.
4. Output definitions (discrete probability vs. classification vs. time-to-blockage).
5. Python dependency requirements (`requirements.txt` or `pyproject.toml`).

## Provisional API Contract

### POST `/predict`

**Request Headers**:

- `Authorization: Bearer <INTERNAL_SERVICE_KEY>`
- `Content-Type: application/json`

**Request Body**:

```json
{
  "assetId": "PA-001",
  "inletPressureBarg": 84.5,
  "inletTemperatureC": 18.2,
  "ambientTemperatureC": 4.2,
  "waterCutPct": 12.0,
  "gasFlowRateMMSCFD": 45.0,
  "oilFlowRateBOPD": 12000.0,
  "inhibitorType": "Methanol",
  "inhibitorDosePpm": 500,
  "shutdownDurationHours": 18.0,
  "pipeDiameterIn": 24,
  "pipeLengthKm": 38
}
```

**Response Body**:

```json
{
  "riskScore": 71,
  "riskClassification": "High",
  "hydrateEquilibriumTempC": 14.8,
  "subcoolingMarginC": 2.1,
  "timeToHydrateFormationHours": 8.5,
  "confidenceScore": 0.94,
  "modelVersion": "1.0.0-provisional",
  "executionTimeMs": 42,
  "isDemonstration": false
}
```

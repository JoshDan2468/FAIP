# FAIP API Contracts & Integration Boundaries

## 1. Boundary Architecture

```
[ Browser / Frontend ]
         │
         ▼  (HTTPS / JWT Session)
[ Node.js API Gateway (apps/api) ]
         │
         ├──► [ PostgreSQL Database ]
         │
         ▼  (Internal mTLS / Shared Service Token)
[ Python Prediction Service (services/inference) ]
```

## 2. Shared Types (`@faip/contracts`)

The canonical data contracts are exported from `packages/contracts`:

- `PipelineAsset`: Asset geometry, operating parameters, and baseline hydrate margin.
- `AssessmentRecord`: Versioned assessment output, risk score, classification, and notes.
- `AssessmentInput`: Engineering input parameters for steady-state or transient analysis.
- `PredictionRequest`: Normalized input passed to the predictive model service.
- `PredictionResponse`: Model prediction score, hydrate equilibrium temperature, subcooling margin, and confidence score.
- `FaipUser` & `Organisation`: Multi-tenancy and authorization context.

## 3. Node.js -> Python Internal Protocol

- Method: `POST`
- Path: `/predict`
- Authorization: Bearer token verification (`INTERNAL_SERVICE_KEY`)
- Payload validation: Validated against `PredictionRequest` schema before dispatch.
- Error handling: Graceful degradation with domain-specific errors when operating conditions fall outside the valid calibration envelope.

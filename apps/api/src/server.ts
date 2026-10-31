/**
 * FAIP Node.js Backend Foundation
 *
 * Architecture Foundation:
 * - Framework Recommendation: Express with modular TypeScript architecture or NestJS.
 *   Given the requirement for clean tenant isolation, schema validation (Zod/contracts),
 *   and lightweight internal RPC to the Python inference container, Express + TypeScript
 *   offers minimal ceremony and transparent middleware boundaries.
 *
 * Core Service Domains:
 * 1. Authentication & Session Management (JWT / HttpOnly cookies)
 * 2. Organisation & Multi-Tenancy Isolation
 * 3. User & Role-Based Access Control (RBAC)
 * 4. Pipeline Asset Repository
 * 5. Flow Assurance Assessments
 * 6. Predictive Model Inference Proxy (calls services/inference over HTTP)
 * 7. Technical Report Generation
 * 8. Subscription & Seat Management
 * 9. Platform Administration & Audit Logs
 */

import type { PredictionRequest, PredictionResponse } from "@faip/contracts";

export interface ApiConfig {
  port: number;
  databaseUrl: string;
  frontendOrigin: string;
  inferenceServiceUrl: string;
}

export function loadApiConfig(): ApiConfig {
  return {
    port: Number(process.env.PORT || 4000),
    databaseUrl: process.env.DATABASE_URL || "",
    frontendOrigin: process.env.FRONTEND_ORIGIN || "http://localhost:5173",
    inferenceServiceUrl: process.env.INFERENCE_SERVICE_URL || "http://localhost:8000",
  };
}

export async function proxyInferencePrediction(
  request: PredictionRequest,
  config: ApiConfig,
): Promise<PredictionResponse> {
  const response = await fetch(`${config.inferenceServiceUrl}/predict`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.INTERNAL_SERVICE_KEY || "dev-internal-key"}`,
    },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    throw new Error(`Inference service error: ${response.statusText}`);
  }

  return (await response.json()) as PredictionResponse;
}


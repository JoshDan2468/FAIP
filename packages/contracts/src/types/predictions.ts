import type { RiskLevel } from "./assets";

/**
 * Provisional input contract for the Python predictive model inference service.
 * Node.js will authenticate and forward validated assessment inputs to Python.
 */
export interface PredictionRequest {
  assessmentId?: string;
  assetId: string;
  inletPressureBarg: number;
  inletTemperatureC: number;
  ambientTemperatureC: number;
  waterCutPct: number;
  gasFlowRateMMSCFD: number;
  oilFlowRateBOPD: number;
  inhibitorType?: string;
  inhibitorDosePpm?: number;
  shutdownDurationHours?: number;
  pipeDiameterIn?: number;
  pipeLengthKm?: number;
}

/**
 * Provisional response contract returned by the Python predictive model inference service.
 */
export interface PredictionResponse {
  riskScore: number; // 0 - 100
  riskClassification: RiskLevel;
  hydrateEquilibriumTempC: number;
  subcoolingMarginC: number;
  timeToHydrateFormationHours: number | null;
  confidenceScore: number; // 0.0 - 1.0
  modelVersion: string;
  executionTimeMs: number;
  isDemonstration: boolean;
  warnings?: string[];
}


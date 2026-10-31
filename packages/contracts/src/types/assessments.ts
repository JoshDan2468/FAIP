import type { RiskLevel } from "./assets";

export interface AssessmentRecord {
  id: string;
  assetId: string;
  assetName: string;
  createdAt: string;
  scenario: string;
  score: number;
  classification: RiskLevel;
  engineer: string;
  note: string;
}

export interface ActivityItem {
  id: string;
  time: string;
  actor: string;
  action: string;
  detail: string;
}

export interface AssessmentInput {
  assetId: string;
  scenarioName: string;
  scenarioType:
    "steady-state" | "planned-shutdown" | "emergency-shutdown" | "restart" | "depressurisation";
  inletPressureBarg: number;
  inletTemperatureC: number;
  ambientTemperatureC: number;
  waterCutPct: number;
  gasFlowRateMMSCFD: number;
  oilFlowRateBOPD: number;
  inhibitorType?: "Methanol" | "MEG" | "LDHI" | "None";
  inhibitorDosePpm?: number;
  shutdownDurationHours?: number;
}

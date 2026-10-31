export type RiskLevel = "Low" | "Medium" | "High" | "Critical";

export type AssetStatus = "Operational" | "Monitored" | "Shutdown planned" | "Decommissioned";

export interface PipelineAsset {
  id: string;
  name: string;
  field: string;
  region: string;
  diameterIn: number;
  lengthKm: number;
  service: string;
  waterDepthM: number;
  seabedTempC: number;
  insulation: string;
  /** Current margin to the hydrate formation curve in °C */
  hydrateMarginC: number;
  status: AssetStatus;
  riskLevel: RiskLevel;
  lastAssessmentDate: string;
  lastAssessmentScore: number;
}


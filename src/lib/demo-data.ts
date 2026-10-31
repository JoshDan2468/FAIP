/**
 * Demonstration data for the FAIP engineering workspace.
 *
 * The project brief specifies a frontend-first prototype with fictional
 * assets, assessments and reports clearly labelled as demonstration data.
 * A real backend replaces this module later.
 */

export type RiskLevel = "Low" | "Medium" | "High";

export type AssetStatus = "Operational" | "Monitored" | "Shutdown planned";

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
  /** Current margin to the hydrate formation curve, °C. */
  hydrateMarginC: number;
  status: AssetStatus;
  riskLevel: RiskLevel;
  lastAssessmentDate: string;
  lastAssessmentScore: number;
}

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

export const DEMO_ASSETS: PipelineAsset[] = [
  {
    id: "PA-001",
    name: "Agbami East Trunkline",
    field: "Agbami East (demo)",
    region: "Gulf of Guinea",
    diameterIn: 24,
    lengthKm: 38,
    service: "Gas + condensate",
    waterDepthM: 1280,
    seabedTempC: 4.2,
    insulation: "Half-inch PIP",
    hydrateMarginC: 6.4,
    status: "Operational",
    riskLevel: "Low",
    lastAssessmentDate: "2026-10-19",
    lastAssessmentScore: 22,
  },
  {
    id: "PA-002",
    name: "Niger Delta West Export Line",
    field: "Delta West (demo)",
    region: "Gulf of Guinea",
    diameterIn: 18,
    lengthKm: 62,
    service: "Wet gas",
    waterDepthM: 820,
    seabedTempC: 6.8,
    insulation: "Bare pipe",
    hydrateMarginC: 2.1,
    status: "Monitored",
    riskLevel: "High",
    lastAssessmentDate: "2026-10-24",
    lastAssessmentScore: 71,
  },
  {
    id: "PA-003",
    name: "Bonny Deep Gas Gatherer",
    field: "Bonny Deep (demo)",
    region: "Gulf of Guinea",
    diameterIn: 20,
    lengthKm: 27,
    service: "Dry gas",
    waterDepthM: 1050,
    seabedTempC: 5.1,
    insulation: "3-layer PP",
    hydrateMarginC: 4.8,
    status: "Operational",
    riskLevel: "Medium",
    lastAssessmentDate: "2026-10-11",
    lastAssessmentScore: 44,
  },
  {
    id: "PA-004",
    name: "Escavos South Flowline",
    field: "Escavos South (demo)",
    region: "Niger Delta Shelf",
    diameterIn: 12,
    lengthKm: 14,
    service: "Oil + gas cap",
    waterDepthM: 310,
    seabedTempC: 9.4,
    insulation: "Concrete weight coat",
    hydrateMarginC: 7.9,
    status: "Operational",
    riskLevel: "Low",
    lastAssessmentDate: "2026-09-30",
    lastAssessmentScore: 18,
  },
  {
    id: "PA-005",
    name: "Forcados Yorka Riser",
    field: "Forcados Yorka (demo)",
    region: "Niger Delta Shelf",
    diameterIn: 16,
    lengthKm: 9,
    service: "Oil + associated gas",
    waterDepthM: 240,
    seabedTempC: 10.2,
    insulation: "Bare pipe",
    hydrateMarginC: 3.3,
    status: "Shutdown planned",
    riskLevel: "Medium",
    lastAssessmentDate: "2026-10-26",
    lastAssessmentScore: 57,
  },
  {
    id: "PA-006",
    name: "Altantic Deep Tieback",
    field: "Altantic Deep (demo)",
    region: "Gulf of Guinea",
    diameterIn: 22,
    lengthKm: 44,
    service: "Gas + condensate",
    waterDepthM: 1420,
    seabedTempC: 3.6,
    insulation: "One-inch PIP",
    hydrateMarginC: 5.5,
    status: "Operational",
    riskLevel: "Low",
    lastAssessmentDate: "2026-10-08",
    lastAssessmentScore: 29,
  },
];

export const DEMO_ASSESSMENTS: AssessmentRecord[] = [
  {
    id: "AS-1041",
    assetId: "PA-002",
    assetName: "Niger Delta West Export Line",
    createdAt: "2026-10-26T09:14:00Z",
    scenario: "Emergency shutdown, 18 h cool-down",
    score: 71,
    classification: "High",
    engineer: "Ada Okafor",
    note: "Margin collapses below the curve after hour 9; methanol injection recommended.",
  },
  {
    id: "AS-1040",
    assetId: "PA-005",
    assetName: "Forcados Yorka Riser",
    createdAt: "2026-10-26T08:02:00Z",
    scenario: "Planned shutdown, 24 h cool-down",
    score: 57,
    classification: "Medium",
    engineer: "Ada Okafor",
    note: "Riser top stagnation section is the limiting segment.",
  },
  {
    id: "AS-1039",
    assetId: "PA-002",
    assetName: "Niger Delta West Export Line",
    createdAt: "2026-10-24T15:40:00Z",
    scenario: "Restart after 12 h shut-in",
    score: 66,
    classification: "High",
    engineer: "Daniel Demo",
    note: "Racheting condensate inventory pushes subcooling into the hydrate region.",
  },
  {
    id: "AS-1038",
    assetId: "PA-003",
    assetName: "Bonny Deep Gas Gatherer",
    createdAt: "2026-10-19T11:20:00Z",
    scenario: "Normal operations, seasonal seabed envelope",
    score: 44,
    classification: "Medium",
    engineer: "Ada Okafor",
    note: "Long-term trend stable; re-check after Christmas turn-around.",
  },
  {
    id: "AS-1037",
    assetId: "PA-001",
    assetName: "Agbami East Trunkline",
    createdAt: "2026-10-19T10:05:00Z",
    scenario: "Normal operations, 1,280 m RHO envelope",
    score: 22,
    classification: "Low",
    engineer: "Daniel Demo",
    note: "Insulated system holds > 6 °C margin across the profile.",
  },
  {
    id: "AS-1036",
    assetId: "PA-006",
    assetName: "Altantic Deep Tieback",
    createdAt: "2026-10-08T13:33:00Z",
    scenario: "Restart after 24 h shut-in",
    score: 29,
    classification: "Low",
    engineer: "Ada Okafor",
    note: "Gas lift assist keeps the blowdown segment above the curve.",
  },
];

export const DEMO_ACTIVITY: ActivityItem[] = [
  {
    id: "AC-01",
    time: "2026-10-26T09:14:00Z",
    actor: "Ada Okafor",
    action: "completed an assessment",
    detail: "AS-1041 · Emergency shutdown, 18 h cool-down · Niger Delta West Export Line",
  },
  {
    id: "AC-02",
    time: "2026-10-26T08:02:00Z",
    actor: "Ada Okafor",
    action: "completed an assessment",
    detail: "AS-1040 · Planned shutdown, 24 h cool-down · Forcados Yorka Riser",
  },
  {
    id: "AC-03",
    time: "2026-10-24T15:40:00Z",
    actor: "Daniel Demo",
    action: "generated a technical report",
    detail: "TR-2026-118 · Restart study · Niger Delta West Export Line",
  },
  {
    id: "AC-04",
    time: "2026-10-19T11:20:00Z",
    actor: "Ada Okafor",
    action: "completed an assessment",
    detail: "AS-1038 · Seasonal envelope · Bonny Deep Gas Gatherer",
  },
  {
    id: "AC-05",
    time: "2026-10-11T09:00:00Z",
    actor: "Daniel Demo",
    action: "invited a collaborator",
    detail: "engineer2@faip.example · Engineer seat",
  },
];

export function riskLevelFromScore(score: number): RiskLevel {
  if (score >= 65) return "High";
  if (score >= 40) return "Medium";
  return "Low";
}

/** Hand-rolled SVG risk distribution, SSR-safe by design. */
export function riskSummary(assets: PipelineAsset[]) {
  const summary: Record<RiskLevel, number> = { Low: 0, Medium: 0, High: 0 };
  for (const asset of assets) summary[asset.riskLevel] += 1;
  return summary;
}

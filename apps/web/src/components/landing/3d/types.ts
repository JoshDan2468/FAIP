export type SceneMode = "story" | "inspect" | "digital-twin";

export type HydrateRiskStatus = "safe" | "advisory" | "critical";

export interface TelemetryPoint {
  id: string;
  kp: string;
  name: string;
  subseaLocation: string;
  position: [number, number, number];
  cameraTarget: [number, number, number];
  cameraPosition: [number, number, number];
  depthM: number;
  seabedTempC: number;
  fluidTempC: number;
  fluidPressureBarg: number;
  hydrateDissociationTempC: number;
  hydrateMarginC: number;
  flowRegime: string;
  cathodicPotentialMv: number;
  waterCutPercent: number;
  gasOilRatioSm3: number;
  status: HydrateRiskStatus;
  statusLabel: string;
  description: string;
  recommendedAction: string;
}

export const TELEMETRY_STATIONS: TelemetryPoint[] = [
  {
    id: "station-kp12",
    kp: "KP 12.4",
    name: "Subsea Tie-In Spool",
    subseaLocation: "Wellhead Cluster Bravo Junction",
    position: [-14, 0.4, 6],
    cameraTarget: [-14, 0.8, 6],
    cameraPosition: [-10, 3.2, 11],
    depthM: 1180,
    seabedTempC: 4.6,
    fluidTempC: 34.2,
    fluidPressureBarg: 168.4,
    hydrateDissociationTempC: 17.1,
    hydrateMarginC: 17.1,
    flowRegime: "Stratified Wavy",
    cathodicPotentialMv: -1045,
    waterCutPercent: 12.4,
    gasOilRatioSm3: 420,
    status: "safe",
    statusLabel: "Optimal Margin (+17.1°C)",
    description:
      "High inlet enthalpy maintains fluid temperature well outside the hydrate equilibrium envelope. No chemical inhibitor required under normal steady-state flow.",
    recommendedAction: "Maintain baseline monitoring. Standard cathodic survey schedule.",
  },
  {
    id: "station-kp18",
    kp: "KP 18.2",
    name: "Bathymetric Canyon Depression",
    subseaLocation: "Continental Slope Trench Crossing",
    position: [0, -0.6, 0],
    cameraTarget: [0, 0, 0],
    cameraPosition: [3.5, 2.8, 4.8],
    depthM: 1340,
    seabedTempC: 3.9,
    fluidTempC: 14.8,
    fluidPressureBarg: 142.1,
    hydrateDissociationTempC: 11.4,
    hydrateMarginC: 3.4,
    flowRegime: "Intermittent Slug Flow",
    cathodicPotentialMv: -1025,
    waterCutPercent: 18.5,
    gasOilRatioSm3: 395,
    status: "advisory",
    statusLabel: "Advisory Watch (+3.4°C Margin)",
    description:
      "Ambient heat loss accelerates in the canyon depression. In the event of an unplanned shutdown, cool-down margin to hydrate equilibrium is under 3.5 hours.",
    recommendedAction: "Pre-arm MEG injection valves. Monitor temperature drawdown curve.",
  },
  {
    id: "station-kp24",
    kp: "KP 24.6",
    name: "PLEM Ingress & Riser Base",
    subseaLocation: "Platform Export Manifold Loop",
    position: [14, 0.2, -6],
    cameraTarget: [14, 0.6, -6],
    cameraPosition: [17, 3.0, -1.8],
    depthM: 1450,
    seabedTempC: 3.4,
    fluidTempC: 9.6,
    fluidPressureBarg: 126.8,
    hydrateDissociationTempC: 10.4,
    hydrateMarginC: -0.8,
    flowRegime: "Severe Slugging & Emulsion",
    cathodicPotentialMv: -1060,
    waterCutPercent: 26.2,
    gasOilRatioSm3: 360,
    status: "critical",
    statusLabel: "Hydrate Formation Risk (-0.8°C Margin)",
    description:
      "Fluid temperature has dropped below the calculated hydrate dissociation boundary (Structure II gas hydrate). Immediate risk of hydrate crystallization and agglomeration.",
    recommendedAction:
      "Initiate emergency MEG dosing (38 wt% in aqueous phase) and depressurization protocol.",
  },
];

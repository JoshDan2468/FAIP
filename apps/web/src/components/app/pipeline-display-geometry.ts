import type { EngineeringAsset } from "@faip/contracts";

export type SavedPipelineDimensions = {
  lengthM: number;
  outerDiameterMm: number;
  wallThicknessMm?: number;
};

export function hasDisplayDimensions(asset: EngineeringAsset): boolean {
  const specifications = asset.specifications as Partial<EngineeringAsset["specifications"]> | null;
  return Boolean(
    specifications &&
    Number.isFinite(specifications.lengthM) &&
    (specifications.lengthM ?? 0) > 0 &&
    Number.isFinite(specifications.outerDiameterMm) &&
    (specifications.outerDiameterMm ?? 0) > 0,
  );
}

export type PipelineDisplayGeometry = {
  length: number;
  outerRadius: number;
  innerRadius: number;
  source: "saved-dimensions" | "generic-schematic";
};

const FALLBACK: PipelineDisplayGeometry = {
  length: 7.2,
  outerRadius: 0.46,
  innerRadius: 0.39,
  source: "generic-schematic",
};

function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value));
}

/**
 * Compresses confirmed dimensions into a viewport-friendly schematic. This is a
 * display transform only, not a physical geometry or engineering scale.
 */
export function toPipelineDisplayGeometry(
  dimensions: SavedPipelineDimensions | null | undefined,
): PipelineDisplayGeometry {
  if (
    !dimensions ||
    !Number.isFinite(dimensions.lengthM) ||
    dimensions.lengthM <= 0 ||
    !Number.isFinite(dimensions.outerDiameterMm) ||
    dimensions.outerDiameterMm <= 0
  ) {
    return FALLBACK;
  }

  const length = clamp(5.5 + Math.log2(dimensions.lengthM / 1000) * 0.45, 4.5, 8);
  const outerRadius = clamp(0.42 + Math.log2(dimensions.outerDiameterMm / 300) * 0.06, 0.31, 0.58);
  const wallRatio =
    typeof dimensions.wallThicknessMm === "number" &&
    Number.isFinite(dimensions.wallThicknessMm) &&
    dimensions.wallThicknessMm > 0
      ? (2 * dimensions.wallThicknessMm) / dimensions.outerDiameterMm
      : undefined;
  const innerRadius =
    wallRatio === undefined ? outerRadius * 0.86 : outerRadius * clamp(1 - wallRatio, 0.15, 0.98);

  return { length, outerRadius, innerRadius, source: "saved-dimensions" };
}

/** Display construction only: no pipeline topology or physical segmentation is inferred. */
export function pipelineModeSections(
  geometry: PipelineDisplayGeometry,
  mode: "external" | "cutaway" | "cross-section" | "hydrate",
) {
  if (mode === "cross-section") return [{ length: geometry.outerRadius * 0.62, x: 0, open: false }];
  if (mode === "cutaway" || mode === "hydrate")
    return [
      { length: geometry.length * 0.68, x: 0, open: true },
      { length: geometry.length * 0.16, x: -geometry.length * 0.42, open: false },
      { length: geometry.length * 0.16, x: geometry.length * 0.42, open: false },
    ];
  return [{ length: geometry.length, x: 0, open: false }];
}

/** Authored sample layers for presentation, never asset layer measurements. Steel dimensions stay separate. */
export function illustrativeAssemblyLayers(geometry: PipelineDisplayGeometry) {
  const r = geometry.outerRadius;
  return [
    {
      name: "insulation" as const,
      innerRadius: r + 0.004,
      outerRadius: r * 1.25,
      lengthRatio: 0.96,
    },
    {
      name: "armour" as const,
      innerRadius: r * 1.25 + 0.002,
      outerRadius: r * 1.34,
      lengthRatio: 0.94,
    },
    {
      name: "jacket" as const,
      innerRadius: r * 1.34 + 0.002,
      outerRadius: r * 1.4,
      lengthRatio: 0.92,
    },
  ];
}

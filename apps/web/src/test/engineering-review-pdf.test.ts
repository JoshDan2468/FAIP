import { describe, expect, it } from "vitest";
import {
  modelInputSpecification,
  type EngineeringAsset,
  type EngineeringProject,
  type OperatingScenario,
  type ScenarioModelInputs,
} from "@faip/contracts";
import {
  buildEngineeringReviewDocument,
  compareScenarioInputs,
  createEngineeringReviewPdf,
  ENGINEERING_REVIEW_LIMITATION_STATEMENT,
} from "@/lib/engineering-review-pdf";

const workspace = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Synthetic QA workspace",
};
const projectId = "00000000-0000-4000-8000-000000000002";
const assetId = "00000000-0000-4000-8000-000000000003";
const scenarioAId = "00000000-0000-4000-8000-000000000004";
const scenarioBId = "00000000-0000-4000-8000-000000000005";
const userId = "00000000-0000-4000-8000-000000000006";
const timestamp = "2026-11-19T10:00:00.000Z";

const project: EngineeringProject = {
  id: projectId,
  organisationId: workspace.id,
  name: "Synthetic QA project",
  description: "",
  status: "active",
  version: 1,
  createdAt: timestamp,
  updatedAt: timestamp,
  createdByUserId: userId,
  updatedByUserId: userId,
  deletedAt: null,
};

const asset: EngineeringAsset = {
  id: assetId,
  organisationId: workspace.id,
  projectId,
  identifier: "QA-PIPE-01",
  name: "Synthetic QA pipeline",
  description: "",
  assetType: "flowline",
  status: "active",
  material: "Synthetic QA only",
  insulation: "",
  specifications: {
    lengthM: 1200,
    outerDiameterMm: 508,
    wallThicknessMm: 19,
    designPressureBarg: 120,
    designTemperatureC: 70,
    waterDepthM: 900,
  },
  version: 1,
  createdAt: timestamp,
  updatedAt: timestamp,
  createdByUserId: userId,
  updatedByUserId: userId,
  deletedAt: null,
};

function makeScenario(
  id: string,
  name: string,
  version: number,
  modelInputs: ScenarioModelInputs,
  inputSources: Partial<Record<keyof ScenarioModelInputs, string>>,
): OperatingScenario {
  return {
    id,
    organisationId: workspace.id,
    assetId,
    name,
    description: "Synthetic QA fixture; not operational engineering data.",
    status: "draft",
    version,
    createdAt: timestamp,
    updatedAt: timestamp,
    createdByUserId: userId,
    updatedByUserId: userId,
    modelInputs,
    inputSources,
    readiness: {
      contractVersion: "legacy-v2.1",
      executionEnabled: false,
      status: "blocked",
      requiredInputCount: 18,
      providedInputCount: Object.keys(modelInputs).length,
      missingFields: modelInputSpecification
        .filter((field) => !(field.name in modelInputs))
        .map((field) => field.name),
      invalidFields: [],
      unresolvedUnitOrDefinitionFields: modelInputSpecification.map((field) => field.name),
      unapprovedRangeFields: modelInputSpecification.map((field) => field.name),
      sourceNotesMissing: modelInputSpecification
        .filter((field) => !(field.name in inputSources))
        .map((field) => field.name),
      explanation: "Scientific units, definitions and ranges remain unapproved.",
    },
  };
}

const scenarioA = makeScenario(
  scenarioAId,
  "Synthetic QA operating case A",
  2,
  { T_inlet: 12.5, insulation: 1 },
  { T_inlet: "Synthetic QA source A", insulation: "Synthetic QA source A" },
);
const scenarioB = makeScenario(
  scenarioBId,
  "Synthetic QA operating case B",
  5,
  { T_inlet: 15, insulation: 1, P_inlet: 80 },
  {
    T_inlet: "Synthetic QA source B",
    insulation: "Synthetic QA source B",
    P_inlet: "Synthetic QA pressure note",
  },
);

describe("engineering review PDF data and generation", () => {
  it("compares changes, unchanged values and missing values without scientific interpretation", () => {
    const fields = compareScenarioInputs(scenarioA, scenarioB);
    expect(fields).toHaveLength(18);
    expect(fields.find((field) => field.name === "T_inlet")).toMatchObject({
      left: 12.5,
      right: 15,
      status: "changed",
      leftSource: "Synthetic QA source A",
      rightSource: "Synthetic QA source B",
    });
    expect(fields.find((field) => field.name === "insulation")?.status).toBe("unchanged");
    expect(fields.find((field) => field.name === "Q_gas")?.status).toBe("missing-both");
    expect(fields.find((field) => field.name === "P_inlet")?.status).toBe("missing-left");
  });

  it("rejects comparisons across different assets, workspaces, and identical scenario ids", () => {
    expect(() => compareScenarioInputs(scenarioA, { ...scenarioB, id: scenarioA.id })).toThrow(
      "same workspace and asset",
    );
    expect(() =>
      compareScenarioInputs(scenarioA, {
        ...scenarioB,
        assetId: "00000000-0000-4000-8000-000000000099",
      }),
    ).toThrow("same workspace and asset");
    expect(() =>
      compareScenarioInputs(scenarioA, {
        ...scenarioB,
        organisationId: "00000000-0000-4000-8000-000000000099",
      }),
    ).toThrow("same workspace and asset");
  });

  it("builds a single-scenario document from the selected records and exact approved asset units", () => {
    const generatedAt = new Date("2026-11-20T09:30:00.000Z");
    const document = buildEngineeringReviewDocument(
      { workspace, project, asset, scenario: scenarioA },
      generatedAt,
    );
    expect(document.generatedAt).toBe(generatedAt.toISOString());
    expect(document.workspace).toEqual(workspace);
    expect(document.project.id).toBe(project.id);
    expect(document.asset.specifications.lengthM).toBe(1200);
    expect(document.scenario.version).toBe(2);
    expect(document.inputs).toHaveLength(18);
    expect(document.inputs.find((row) => row.name === "T_inlet")).toMatchObject({
      value: 12.5,
      source: "Synthetic QA source A",
    });
    expect(document.inputs.find((row) => row.name === "P_inlet")?.value).toBeUndefined();
    expect(document.limitation).toBe(ENGINEERING_REVIEW_LIMITATION_STATEMENT);
  });

  it("rejects document records outside the selected workspace or asset", () => {
    expect(() =>
      buildEngineeringReviewDocument({
        workspace,
        project,
        asset,
        scenario: { ...scenarioA, assetId: "00000000-0000-4000-8000-000000000099" },
      }),
    ).toThrow("selected workspace and asset");
    expect(() =>
      buildEngineeringReviewDocument({
        workspace,
        project,
        asset,
        scenario: scenarioA,
        comparison: scenarioA,
      }),
    ).toThrow("selected workspace and asset");
  });

  it("creates a searchable review PDF with the limitation, saved data and comparison state", async () => {
    const bytes = await createEngineeringReviewPdf(
      { workspace, project, asset, scenario: scenarioA, comparison: scenarioB },
      new Date("2026-11-20T09:30:00.000Z"),
    );
    expect(new TextDecoder("latin1").decode(bytes).startsWith("%PDF-")).toBe(true);
    const pdf = new TextDecoder("latin1").decode(bytes);
    expect(pdf).toContain(
      "Engineering review only. This document does not contain validated hydrate prediction results.",
    );
    expect(pdf).toContain("Synthetic QA workspace");
    expect(pdf).toContain("QA-PIPE-01");
    expect(pdf).toContain("Design temperature");
    expect(pdf).toContain("Unit unresolved");
    expect(pdf).toContain("Synthetic QA pressure note");
    expect(pdf).toContain("missing left");
    expect(pdf).toContain("Scientific units, definitions and ranges remain unapproved.");
    const pageCount = pdf.match(/\/Type\s*\/Page\b/g)?.length ?? 0;
    expect(pageCount).toBeGreaterThan(2);
    for (let page = 1; page <= pageCount; page += 1) {
      expect(pdf).toContain(`Page ${page} of ${pageCount}`);
    }
    expect(pdf).not.toContain("Page 2 of 2");
    expect(pdf).toContain("Change");
  });
});

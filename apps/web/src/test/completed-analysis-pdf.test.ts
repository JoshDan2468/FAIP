import { describe, expect, it } from "vitest";
import {
  assessmentSchema,
  modelInputSpecification,
  type EngineeringAsset,
  type EngineeringProject,
} from "@faip/contracts";
import {
  completedAnalysisReportData,
  completedAnalysisFilename,
  createCompletedAnalysisPdf,
  type CompletedAnalysisPdfInput,
} from "@/lib/completed-analysis-pdf";

const org = "00000000-0000-4000-8000-000000000001";
const projectId = "00000000-0000-4000-8000-000000000002";
const assetId = "00000000-0000-4000-8000-000000000003";
const stamp = "2026-11-29T01:09:00.000Z";
const assessment = assessmentSchema.parse({
  id: "00000000-0000-4000-8000-000000000004",
  organisationId: org,
  projectId,
  assetId,
  scenarioId: "00000000-0000-4000-8000-000000000005",
  sourceScenarioRevision: 3,
  inputSnapshot: Object.fromEntries(
    modelInputSpecification.map(({ name }, i) => [name, name === "insulation" ? 1 : i + 0.123456]),
  ),
  inputProvenanceSnapshot: Object.fromEntries(
    modelInputSpecification.map(({ name }) => [name, "Synthetic test measurement"]),
  ),
  inputSnapshotSha256: "a".repeat(64),
  modelVersion: "legacy-v2.1-6dd24a11d145",
  status: "completed",
  createdAt: stamp,
  completedAt: stamp,
  executionMetadata: null,
  failureCode: null,
  failureMessage: null,
  modelOutputSnapshot: {
    modelVersion: "legacy-v2.1-6dd24a11d145",
    classification: 1,
    severity: 0.204912345,
    riskLabel: "MEDIUM",
    hydrateFlag: true,
    maxSubcooling: 24.123456789,
    transient: {
      time: Array.from({ length: 100 }, (_, i) => i / 2),
      temperatureProfile: Array.from({ length: 100 }, (_, i) => 40 - i / 3),
      hydrateEquilibrium: 28.1234,
      maxSubcooling: 24.123456789,
      minTemperature: 7,
    },
  },
});
const project = {
  id: projectId,
  organisationId: org,
  name: "Synthetic engineering project",
  deletedAt: null,
} as EngineeringProject;
const asset = {
  id: assetId,
  organisationId: org,
  projectId,
  name: "North export flowline",
  identifier: "FL-201",
  version: 7,
  updatedAt: stamp,
  deletedAt: null,
  material: "API 5L X65",
  insulation: "Not independently verified",
  specifications: {
    lengthM: 10000,
    outerDiameterMm: 323.9,
    wallThicknessMm: 20,
    waterDepthM: 1200,
    designPressureBarg: 250,
    designTemperatureC: 90,
  },
} as EngineeringAsset;
const input: CompletedAnalysisPdfInput = { assessment, project, asset };
const pdfText = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

describe("completed engineering report", () => {
  it("projects all18 exact immutable inputs and actual outputs without conversion or mutation", () => {
    const before = JSON.stringify(input);
    const report = completedAnalysisReportData(input);
    expect(report.parameters).toHaveLength(18);
    expect(report.parameters.map((p) => p.name)).toEqual(
      modelInputSpecification.map((f) => f.name),
    );
    for (const p of report.parameters) {
      expect(p.value).toBe(assessment.inputSnapshot[p.name]);
      expect(p.unit).toBe("Unconfirmed");
    }
    expect(report.output).toEqual(assessment.modelOutputSnapshot);
    expect(report.output.severity).toBe(0.204912345);
    expect(JSON.stringify(input)).toBe(before);
  });
  it("creates a six-page actual PDF with exact values, scientific caveats and safe missing-image fallbacks", async () => {
    const bytes = await createCompletedAnalysisPdf(
      { ...input, visualizations: { external: "data:image/png;base64,broken" } },
      new Date(stamp),
    );
    const raw = pdfText(bytes);
    expect(raw.startsWith("%PDF-")).toBe(true);
    expect(raw.match(/\/Type \/Page\b/g)).toHaveLength(6);
    expect(raw).toContain("Hydrate Risk");
    expect(raw).toContain("Analysis Report");
    expect(raw).toContain("0.204912345");
    expect(raw).toContain("24.123456789");
    for (const p of completedAnalysisReportData(input).parameters) {
      expect(raw).toContain(p.name);
      expect(raw).toContain(String(p.value));
    }
    expect(raw).toContain("Transient analysis");
    expect(raw).toContain("Returned temperature");
    expect(raw).toContain("Hydrate equilibrium");
    expect(raw).toContain("28.1234");
    expect(raw).toContain("Visualization capture unavailable");
    expect(raw).toContain("Longitudinal cutaway");
    expect(raw).toContain("Transverse cross-section");
    expect(raw).toContain("Scientific and visualization limitations");
    expect(raw).toContain("probability");
    expect(raw).toContain("confidence");
    expect(raw).toContain("not frozen");
    expect(raw).not.toContain(assessment.id);
    expect(raw).not.toContain(assessment.inputSnapshotSha256);
    expect(raw).not.toContain("6dd24a11d145");
    expect(raw).not.toContain("MMscfd");
  });
  it("retains core report when current project and asset are unavailable", async () => {
    const raw = pdfText(
      await createCompletedAnalysisPdf({ assessment, project: null, asset: null }, new Date(stamp)),
    );
    expect(raw).toContain("Project unavailable");
    expect(raw).toContain("Current asset properties are unavailable");
    expect(raw).toContain("0.204912345");
    expect(raw.match(/\/Type \/Page\b/g)).toHaveLength(6);
  });
  it.each(["asset", "project"] as const)(
    "rejects a foreign %s association before creating a PDF",
    async (kind) => {
      const malformed = {
        ...input,
        [kind]: { ...input[kind], organisationId: "00000000-0000-4000-8000-000000000099" },
      };
      await expect(createCompletedAnalysisPdf(malformed)).rejects.toThrow(/does not belong/);
    },
  );
  it("rejects incomplete, inconsistent and nonfinite saved assessments", async () => {
    await expect(
      createCompletedAnalysisPdf({ ...input, assessment: { ...assessment, status: "running" } }),
    ).rejects.toThrow();
    await expect(
      createCompletedAnalysisPdf({
        ...input,
        assessment: { ...assessment, modelOutputSnapshot: null },
      }),
    ).rejects.toThrow();
    await expect(
      createCompletedAnalysisPdf({
        ...input,
        assessment: { ...assessment, modelVersion: "legacy-v2.1-aaaaaaaaaaaa" },
      }),
    ).rejects.toThrow(/consistent/);
    await expect(
      createCompletedAnalysisPdf({
        ...input,
        assessment: {
          ...assessment,
          inputSnapshot: { ...assessment.inputSnapshot, T_inlet: Infinity },
        },
      }),
    ).rejects.toThrow();
  });
  it("wraps long names and filenames safely without using internal record ids", async () => {
    const long = {
      ...input,
      project: { ...project, name: "Long engineering project name ".repeat(7) },
      asset: { ...asset, name: "Long named pipeline asset ".repeat(7) },
    };
    const raw = pdfText(await createCompletedAnalysisPdf(long, new Date(stamp)));
    expect(raw.match(/\/Type \/Page\b/g)).toHaveLength(6);
    const filename = completedAnalysisFilename(long);
    expect(filename).toMatch(/^faip-hydrate-risk-[a-z0-9-]+-2026-11-29-r3\.pdf$/);
    expect(filename).not.toContain(assessment.id);
    expect(filename).not.toContain("/");
  });
});

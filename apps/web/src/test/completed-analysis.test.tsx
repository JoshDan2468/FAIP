import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import {
  assessmentSchema,
  modelInputSpecification,
  type EngineeringAsset,
  type EngineeringProject,
} from "@faip/contracts";
import { readCompletedAnalysis } from "@/lib/assessment-results";
import { CompletedAnalysisPage } from "@/components/app/CompletedAnalysisPage";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({ validator: () => ({ handler: () => ({}) }) }),
}));
vi.mock("@tanstack/react-start/server", () => ({
  getRequestHeader: vi.fn(),
  setResponseHeader: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    params: _params,
    search: _search,
    ...props
  }: {
    children: ReactNode;
    to: string;
    params: unknown;
    search: unknown;
  }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/app/AnalysisPipelinePanel", () => ({
  AnalysisPipelinePanel: () => <div data-testid="interactive-pipeline">Interactive geometry</div>,
}));
afterEach(cleanup);
const org = "00000000-0000-4000-8000-000000000001",
  id = "00000000-0000-4000-8000-000000000002";
const assetId = "00000000-0000-4000-8000-000000000003",
  projectId = "00000000-0000-4000-8000-000000000004";
const stamp = "2026-11-28T08:09:00.000Z";
const assessment = assessmentSchema.parse({
  id,
  organisationId: org,
  projectId,
  assetId,
  scenarioId: org,
  sourceScenarioRevision: 1,
  inputSnapshot: Object.fromEntries(
    modelInputSpecification.map(({ name }) => [name, name === "insulation" ? 1 : 25.125]),
  ),
  inputProvenanceSnapshot: Object.fromEntries(
    modelInputSpecification.map(({ name }) => [name, "Synthetic software QA source"]),
  ),
  inputSnapshotSha256: "a".repeat(64),
  modelVersion: "legacy-v2.1-6dd24a11d145",
  status: "completed",
  createdAt: stamp,
  completedAt: stamp,
  executionMetadata: {
    attemptCount: 1,
    queuedAt: stamp,
    startedAt: stamp,
    finishedAt: stamp,
    demoOnly: true,
  },
  failureCode: null,
  failureMessage: null,
  modelOutputSnapshot: {
    modelVersion: "legacy-v2.1-6dd24a11d145",
    classification: 1,
    severity: 0.204912345,
    riskLabel: "MEDIUM",
    hydrateFlag: true,
    maxSubcooling: 8.42345,
    transient: {
      time: Array.from({ length: 100 }, (_, i) => i),
      temperatureProfile: Array.from({ length: 100 }, (_, i) => 40 - i / 10),
      hydrateEquilibrium: 28,
      maxSubcooling: 8.42345,
      minTemperature: 30.1,
    },
  },
});
const project: EngineeringProject = {
  id: projectId,
  organisationId: org,
  name: "QA demonstration",
  description: "Synthetic",
  status: "active",
  version: 1,
  createdAt: stamp,
  updatedAt: stamp,
  createdByUserId: org,
  updatedByUserId: org,
  deletedAt: null,
};
const asset: EngineeringAsset = {
  id: assetId,
  organisationId: org,
  projectId,
  name: "North export flowline",
  identifier: "FL-201",
  description: "Synthetic",
  status: "active",
  assetType: "flowline",
  material: "Carbon steel",
  insulation: "Recorded description",
  specifications: {
    lengthM: 1000,
    outerDiameterMm: 323.9,
    wallThicknessMm: 12.7,
    designPressureBarg: 250,
    designTemperatureC: 120,
    waterDepthM: 100,
  },
  version: 1,
  createdAt: stamp,
  updatedAt: stamp,
  createdByUserId: org,
  updatedByUserId: org,
  deletedAt: null,
};

describe("dedicated completed analysis", () => {
  it("shows actual results, interactive geometry, charts and operating conditions together", () => {
    const { container } = render(
      <CompletedAnalysisPage assessment={assessment} asset={asset} project={project} />,
    );
    expect(screen.getByRole("heading", { name: "Hydrate Risk Analysis" })).toBeInTheDocument();
    expect(screen.getByText("0.204912345")).toBeInTheDocument();
    expect(screen.getByText("8.42345")).toBeInTheDocument();
    expect(screen.getByTestId("interactive-pipeline")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Actual persisted model temperature profile/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Submitted operating conditions" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export Report" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Share/ })).not.toBeInTheDocument();
    expect(container.textContent).not.toContain(id);
    expect(container.textContent).not.toContain(assessment.inputSnapshotSha256);
    expect(container.textContent).not.toContain(assessment.modelVersion);
    expect(container.textContent).not.toContain("°C");
    expect(screen.getByText(/not a percentage, probability or confidence/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Review all 18 submitted parameters and sources"));
    expect(screen.getByText("Shutdown duration")).toBeInTheDocument();
  });
  it("preserves immutable results when the current asset is unavailable", () => {
    render(<CompletedAnalysisPage assessment={assessment} asset={null} project={null} />);
    expect(screen.getByText("0.204912345")).toBeInTheDocument();
    expect(screen.getByText(/current asset is unavailable/)).toBeInTheDocument();
  });
  it("rejects noncompleted or cross-tenant assessment responses before fetching associations", async () => {
    const read = vi.fn().mockResolvedValue({ ...assessment, organisationId: projectId });
    await expect(
      readCompletedAnalysis({ organisationId: org, assessmentId: id }, read),
    ).rejects.toThrow("Completed analysis unavailable");
    expect(read).toHaveBeenCalledTimes(1);
    read.mockResolvedValue({ ...assessment, status: "queued" });
    await expect(
      readCompletedAnalysis({ organisationId: org, assessmentId: id }, read),
    ).rejects.toThrow("Completed analysis unavailable");
  });
  it("rejects mismatched asset associations and permits missing current records", async () => {
    const read = vi.fn(async (path: string) =>
      path.includes("assessments")
        ? assessment
        : path.includes("projects")
          ? project
          : { ...asset, projectId: org },
    );
    await expect(
      readCompletedAnalysis({ organisationId: org, assessmentId: id }, read),
    ).rejects.toThrow("Associated engineering records unavailable");
    const unavailable = vi.fn(async (path: string) =>
      path.includes("assessments") ? assessment : null,
    );
    const result = await readCompletedAnalysis(
      { organisationId: org, assessmentId: id },
      unavailable,
    );
    expect(result.assessment.modelOutputSnapshot?.severity).toBe(0.204912345);
    expect(result.asset).toBeNull();
  });
});

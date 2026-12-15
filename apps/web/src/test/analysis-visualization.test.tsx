import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  modelInputSpecification,
  type EngineeringAsset,
  type PersistentAssessment,
} from "@faip/contracts";
import { AssessmentResults } from "@/components/app/AssessmentResults";
import { AnalysisPipelinePanel } from "@/components/app/AnalysisPipelinePanel";
import { workspaceRequest } from "@/lib/workspace-client";
vi.mock("@/lib/workspace-client", () => ({ workspaceRequest: vi.fn() }));
vi.mock("@/components/app/pipeline-webgl", () => ({ supportsWebGL: () => false }));
const org = "00000000-0000-4000-8000-000000000001",
  projectId = "00000000-0000-4000-8000-000000000002",
  assetId = "00000000-0000-4000-8000-000000000003";
const snapshot = {
  id: "00000000-0000-4000-8000-000000000004",
  organisationId: org,
  projectId,
  assetId,
  status: "completed",
  completedAt: "2026-11-26T00:00:00.000Z",
  inputSnapshot: Object.fromEntries(
    modelInputSpecification.map((field) => [field.name, field.name === "D_pipe" ? 999 : 2]),
  ),
  inputProvenanceSnapshot: Object.fromEntries(
    modelInputSpecification.map((field) => [field.name, "Saved source note"]),
  ),
  modelOutputSnapshot: {
    modelVersion: "legacy-v2.1-6dd24a11d145",
    classification: 2,
    severity: 0.314,
    riskLabel: "HIGH",
    hydrateFlag: true,
    maxSubcooling: 7,
    transient: {
      time: Array.from({ length: 100 }, (_, i) => i / 2),
      temperatureProfile: Array.from({ length: 100 }, (_, i) => 20 - i / 20),
      hydrateEquilibrium: 12,
      maxSubcooling: 7,
      minTemperature: 15.05,
    },
  },
} as unknown as PersistentAssessment;
const asset = {
  id: assetId,
  organisationId: org,
  projectId,
  identifier: "FL-201",
  name: "Associated flowline",
  version: 3,
  updatedAt: "2026-11-26T00:02:00.000Z",
  deletedAt: null,
  material: "Saved material",
  insulation: "Saved insulation",
  specifications: {
    lengthM: 12000,
    outerDiameterMm: 323.9,
    wallThicknessMm: 20,
    designPressureBarg: 250,
    designTemperatureC: 90,
    waterDepthM: 1200,
  },
} as EngineeringAsset;
const request = vi.mocked(workspaceRequest);
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function tab(name: string) {
  fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0, ctrlKey: false });
}
describe("completed analysis visualization", () => {
  it("switches actual saved views without another execution or association selection", async () => {
    request.mockResolvedValue(asset as never);
    render(<AssessmentResults assessment={snapshot} />);
    expect(screen.getByText("0.314")).toBeInTheDocument();
    tab("Technical charts");
    expect(
      screen.getByRole("img", { name: /Actual persisted model temperature profile/ }),
    ).toBeInTheDocument();
    tab("Submitted inputs");
    expect(screen.getByText("999")).toBeInTheDocument();
    expect(screen.getAllByText("Source: Saved source note")).toHaveLength(18);
    tab("3D pipeline");
    expect(
      await screen.findByRole("region", { name: "Pipeline visualization" }),
    ).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith(
      `/organisations/${org}/assets/${assetId}`,
      expect.anything(),
    );
    expect(request.mock.calls.every((call) => call[2] !== "POST")).toBe(true);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hydrate illustration" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Illustration stage" })).not.toBeInTheDocument();
    expect(screen.getByText("323.9 mm")).toBeInTheDocument();
    expect(screen.getByText(/were not frozen with the assessment/)).toBeInTheDocument();
    tab("Model limitations");
    expect(screen.getByText(/model does not provide pipeline routes/)).toBeInTheDocument();
  });
  it("reuses external/cutaway reset and accessible expanded controls without spatial results", async () => {
    request.mockResolvedValue(asset as never);
    render(<AnalysisPipelinePanel assessment={snapshot} />);
    await screen.findByRole("region", { name: "Pipeline visualization" });
    expect(screen.getByRole("button", { name: "Cutaway view" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen
        .getByRole("complementary", { name: "Layer structure legend", hidden: true })
        .closest("details"),
    ).not.toHaveAttribute("open");
    fireEvent.click(screen.getByRole("button", { name: "Cross-section" }));
    expect(screen.getByRole("button", { name: "Cross-section" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Pan" }));
    expect(screen.getByRole("button", { name: "Pan" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "Section 4" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reset camera" }));
    fireEvent.click(screen.getByRole("button", { name: "Fullscreen" }));
    expect(
      screen.getByRole("dialog", { name: /Associated flowline.*pipeline inspection/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Schematic pipeline cross-section/ }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("fails closed for missing or unauthorized assets without discarding saved results", async () => {
    request.mockRejectedValue(new Error("Denied"));
    render(<AssessmentResults assessment={snapshot} />);
    tab("3D pipeline");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "unavailable or access is no longer authorized",
    );
    expect(
      screen.queryByRole("region", { name: "Pipeline visualization" }),
    ).not.toBeInTheDocument();
    tab("Overview");
    expect(screen.getByText("HIGH")).toBeInTheDocument();
    expect(screen.getByText("0.314")).toBeInTheDocument();
  });
  it.each(["organisationId", "projectId", "id"] as const)(
    "rejects an associated asset whose %s does not match",
    async (key) => {
      request.mockResolvedValue({
        ...asset,
        [key]: "00000000-0000-4000-8000-000000000099",
      } as never);
      render(<AnalysisPipelinePanel assessment={snapshot} />);
      expect(await screen.findByRole("alert")).toBeInTheDocument();
      expect(screen.queryByText("Saved material")).not.toBeInTheDocument();
    },
  );
  it("ignores a stale asset response after the analysis association changes", async () => {
    let resolveFirst: (value: unknown) => void = () => {};
    request.mockImplementationOnce(
      () =>
        new Promise<unknown>((resolve) => {
          resolveFirst = resolve;
        }) as never,
    );
    const { rerender } = render(<AnalysisPipelinePanel assessment={snapshot} />);
    request.mockRejectedValueOnce(new Error("Denied"));
    rerender(
      <AnalysisPipelinePanel
        assessment={{ ...snapshot, assetId: "00000000-0000-4000-8000-000000000099" }}
      />,
    );
    await screen.findByRole("alert");
    resolveFirst(asset);
    await waitFor(() => expect(screen.queryByText("Saved material")).not.toBeInTheDocument());
  });
});

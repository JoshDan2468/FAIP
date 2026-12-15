import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { EngineeringReportExport } from "@/components/app/EngineeringReportExport";
import { getCompletedAnalysis } from "@/lib/assessment-results";
import { captureAnalysisVisualizations } from "@/lib/report-visualization-capture";
import { createCompletedAnalysisPdf } from "@/lib/completed-analysis-pdf";
import type { CompletedAnalysis } from "@/lib/assessment-results";

vi.mock("@/lib/assessment-results", () => ({ getCompletedAnalysis: vi.fn() }));
vi.mock("@/lib/report-visualization-capture", () => ({ captureAnalysisVisualizations: vi.fn() }));
vi.mock("@/lib/completed-analysis-pdf", () => ({
  createCompletedAnalysisPdf: vi.fn(),
  completedAnalysisFilename: () => "faip-north-export-flowline-2026-11-29.pdf",
}));
const read = vi.mocked(getCompletedAnalysis);
const capture = vi.mocked(captureAnalysisVisualizations);
const pdf = vi.mocked(createCompletedAnalysisPdf);
const input = {
  assessment: { id: "analysis", organisationId: "workspace" },
  project: null,
  asset: null,
} as CompletedAnalysis;
let click: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  read.mockResolvedValue(input);
  capture.mockResolvedValue({});
  pdf.mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
  vi.stubGlobal(
    "URL",
    Object.assign(class extends URL {}, {
      createObjectURL: vi.fn(() => "blob:qa-report"),
      revokeObjectURL: vi.fn(),
    }),
  );
  click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});
function show() {
  render(<EngineeringReportExport organisationId="workspace" assessmentId="analysis" />);
  return screen.getByRole("button", { name: "Export Report" });
}

describe("completed engineering report export", () => {
  it("rechecks authorization and disables duplicate exports while waiting, then starts a named PDF download", async () => {
    let resolve!: (value: CompletedAnalysis) => void;
    read.mockImplementationOnce(
      () =>
        new Promise<CompletedAnalysis>((done) => {
          resolve = done;
        }),
    );
    const button = show();
    fireEvent.click(button);
    fireEvent.click(button);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith({
      data: { organisationId: "workspace", assessmentId: "analysis" },
    });
    expect(button).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Preparing saved results");
    expect(capture).not.toHaveBeenCalled();
    resolve(input);
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(pdf).toHaveBeenCalledWith({ ...input, visualizations: {} });
    expect(click.mock.instances[0]).toHaveProperty(
      "download",
      "faip-north-export-flowline-2026-11-29.pdf",
    );
    expect(screen.getByRole("status")).toHaveTextContent("Report download started");
    expect(button).toBeEnabled();
  });
  it("does not capture or create a PDF after access is rejected and permits a retry", async () => {
    read.mockRejectedValueOnce(new Error("Access denied: internal diagnostic must remain private"));
    const button = show();
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("Check your workspace access");
    expect(screen.getByRole("alert")).not.toHaveTextContent("internal diagnostic");
    expect(capture).not.toHaveBeenCalled();
    expect(pdf).not.toHaveBeenCalled();
    expect(button).toBeEnabled();
    fireEvent.click(button);
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
  });
  it("exports persisted core data when optional visualization capture fails", async () => {
    capture.mockRejectedValueOnce(new Error("WebGL unavailable"));
    fireEvent.click(show());
    await waitFor(() => expect(pdf).toHaveBeenCalledWith({ ...input, visualizations: {} }));
    expect(await screen.findByRole("status")).toHaveTextContent("Report download started");
  });
  it("reports generation failure without claiming a successful download", async () => {
    pdf.mockRejectedValueOnce(new Error("PDF renderer failed"));
    const button = show();
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(click).not.toHaveBeenCalled();
    expect(button).toBeEnabled();
  });
  it("does not download after the export UI unmounts during its authorized read", async () => {
    let resolve!: (value: CompletedAnalysis) => void;
    read.mockImplementationOnce(
      () =>
        new Promise<CompletedAnalysis>((done) => {
          resolve = done;
        }),
    );
    const view = render(
      <EngineeringReportExport organisationId="workspace" assessmentId="analysis" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Export Report" }));
    view.unmount();
    resolve(input);
    await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
    expect(pdf).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });
});

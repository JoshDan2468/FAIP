import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  modelInputSpecification,
  type PersistentAssessment,
  type Workspace,
} from "@faip/contracts";
import { PersistentAssessmentHistory } from "@/components/app/PersistentAssessmentHistory";
import { AssessmentResults } from "@/components/app/AssessmentResults";
import { workspaceRequest } from "@/lib/workspace-client";
const navigateToResults = vi.hoisted(() => vi.fn());
vi.mock("@/lib/analysis-navigation", () => ({ openCompletedAnalysis: navigateToResults }));
vi.mock("@/lib/workspace-client", () => ({
  workspaceRequest: vi.fn(),
  WorkspaceError: class extends Error {},
}));
const org = "00000000-0000-4000-8000-000000000001",
  id = "00000000-0000-4000-8000-000000000002";
const inputs = Object.fromEntries(
  modelInputSpecification.map((field) => [field.name, field.name === "insulation" ? 1 : 2]),
);
const sources = Object.fromEntries(
  modelInputSpecification.map((field) => [
    field.name,
    "Explicit software test fixture; not scientific data",
  ]),
);
const snapshot = {
  id,
  organisationId: org,
  projectId: org,
  assetId: org,
  scenarioId: org,
  sourceScenarioRevision: 1,
  inputSnapshot: inputs,
  inputProvenanceSnapshot: sources,
  inputSnapshotSha256: "a".repeat(64),
  modelVersion: "legacy-v2.1-6dd24a11d145",
  status: "awaiting_scientific_authorization",
  createdAt: "2026-11-26T00:00:00.000Z",
  completedAt: null,
  executionMetadata: null,
  modelOutputSnapshot: null,
  failureCode: null,
  failureMessage: null,
} as PersistentAssessment;
const workspace = {
  organisation: { id: org },
  membership: { role: "owner" },
  permissions: ["engineering.read", "engineering.write"],
} as Workspace;
const request = vi.mocked(workspaceRequest);
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function mount() {
  return render(
    <PersistentAssessmentHistory
      organisationId={org}
      workspace={workspace}
      project={undefined}
      asset={undefined}
      scenario={null}
    />,
  );
}
function mockRecords(record = snapshot, available = true) {
  request.mockImplementation(async (path) =>
    path.endsWith("assessment-demo")
      ? ({
          available,
          limitation: "Internal only",
          ...(available ? { inputs, sources } : {}),
        } as never)
      : path.includes("?limit")
        ? ({ items: [record], nextCursor: null } as never)
        : (record as never),
  );
}
describe("restricted assessment execution", () => {
  it("automatically opens dedicated results only after explicitly starting an execution", async () => {
    let submitted = false;
    request.mockImplementation(async (path, _schema, method) => {
      if (method === "POST") {
        submitted = true;
        return { assessmentId: id, status: "queued", queued: true } as never;
      }
      if (path.endsWith("assessment-demo"))
        return { available: true, limitation: "Internal only", inputs, sources } as never;
      if (path.includes("?limit")) return { items: [snapshot], nextCursor: null } as never;
      return {
        ...snapshot,
        ...(submitted
          ? {
              status: "completed",
              completedAt: "2026-11-26T00:01:00.000Z",
              modelOutputSnapshot: { modelVersion: snapshot.modelVersion },
            }
          : {}),
      } as never;
    });
    mount();
    expect(navigateToResults).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Run Analysis" }));
    await waitFor(() => expect(navigateToResults).toHaveBeenCalledWith(org, id));
    expect(navigateToResults).toHaveBeenCalledTimes(1);
  });
  it("provides genuine results links without redirecting when completed history is opened", async () => {
    mockRecords({ ...snapshot, status: "completed" });
    mount();
    expect(await screen.findByRole("link", { name: "View results" })).toHaveAttribute(
      "href",
      `/app/workspaces/${org}/results/${id}`,
    );
    expect(navigateToResults).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("heading", { name: "Research-model results" }),
    ).not.toBeInTheDocument();
  });
  it("requires explicit discovery authorization and exact immutable baseline", async () => {
    mockRecords({ ...snapshot, inputSnapshot: { ...snapshot.inputSnapshot, T_inlet: 999 } });
    mount();
    expect(await screen.findByText(/snapshot differs from the authorized/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Run Analysis" })).not.toBeInTheDocument();
  });
  it("keeps execution unavailable when discovery is not authorized", async () => {
    mockRecords(snapshot, false);
    mount();
    expect(
      await screen.findByText(/execution is not authorized for this account/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Run Analysis" })).not.toBeInTheDocument();
  });
  it("retains a stable execution key after an ambiguous request failure", async () => {
    mockRecords();
    mount();
    const run = await screen.findByRole("button", { name: "Run Analysis" });
    request.mockRejectedValueOnce(new Error("network"));
    fireEvent.click(run);
    expect(await screen.findByText(/could not be started or confirmed/)).toBeInTheDocument();
    request.mockRejectedValueOnce(new Error("network"));
    fireEvent.click(screen.getByRole("button", { name: "Run Analysis" }));
    await waitFor(() =>
      expect(request.mock.calls.filter((call) => call[2] === "POST")).toHaveLength(2),
    );
    const calls = request.mock.calls.filter((call) => call[2] === "POST");
    expect(calls[0]?.[3]).toEqual(calls[1]?.[3]);
    expect(screen.getByText("Inlet temperature")).toBeInTheDocument();
  });
  it("reopens queued records with actual pending status and never claims a completed result", async () => {
    mockRecords({ ...snapshot, status: "queued" });
    mount();
    expect(await screen.findByText("Queued for model execution.")).toBeInTheDocument();
    expect(screen.getByText("Checking actual execution status...")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Research-model results" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Run Analysis" })).not.toBeInTheDocument();
  });
  it("shows terminal failure without a reexecute shortcut or losing snapshot", async () => {
    mockRecords({
      ...snapshot,
      status: "failed",
      failureCode: "MODEL_TIMEOUT",
      failureMessage: "The assessment could not be completed.",
    });
    mount();
    expect(await screen.findByText(/analysis could not be completed/)).toBeInTheDocument();
    expect(screen.getByText("Inlet temperature")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Run Analysis" })).not.toBeInTheDocument();
    expect(screen.queryByText("MODEL_TIMEOUT")).not.toBeInTheDocument();
  });
  it("does not expose execution to a reader even when discovery data is present", async () => {
    mockRecords();
    render(
      <PersistentAssessmentHistory
        organisationId={org}
        workspace={{
          ...workspace,
          membership: { ...workspace.membership, role: "viewer" },
          permissions: ["engineering.read"],
        }}
        project={undefined}
        asset={undefined}
        scenario={null}
      />,
    );
    await screen.findByText("Inlet temperature");
    expect(screen.queryByRole("button", { name: "Run Analysis" })).not.toBeInTheDocument();
  });
  it("polls the backend lifecycle and stops at the actual failed state", async () => {
    let reads = 0;
    request.mockImplementation(async (path) =>
      path.endsWith("assessment-demo")
        ? ({ available: true, limitation: "Internal only", inputs, sources } as never)
        : path.includes("?limit")
          ? ({ items: [{ ...snapshot, status: "running" }], nextCursor: null } as never)
          : ({
              ...snapshot,
              status: reads++ === 0 ? "running" : "failed",
              failureCode: reads > 1 ? "MODEL_TIMEOUT" : null,
              failureMessage: reads > 1 ? "The assessment could not be completed." : null,
            } as never),
    );
    mount();
    expect(
      await screen.findByText("Processing the immutable engineering snapshot."),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/analysis could not be completed/, {}, { timeout: 2500 }),
    ).toBeInTheDocument();
    expect(reads).toBe(2);
    expect(screen.queryByText("Checking actual execution status...")).not.toBeInTheDocument();
  });
  it("renders actual persisted raw outputs and scientific limitations", () => {
    const record = {
      ...snapshot,
      status: "completed",
      completedAt: "2026-11-26T00:01:00.000Z",
      modelOutputSnapshot: {
        modelVersion: snapshot.modelVersion,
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
    } as PersistentAssessment;
    render(<AssessmentResults assessment={record} />);
    expect(screen.getByText("0.314")).toBeInTheDocument();
    expect(screen.getByText("HIGH")).toBeInTheDocument();
    expect(screen.getByText(/not a percentage, probability or confidence/)).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Technical charts" }), {
      button: 0,
      ctrlKey: false,
    });
    expect(
      screen.getByRole("img", { name: /Actual persisted model temperature profile/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText(record.modelVersion)).not.toBeInTheDocument();
    expect(screen.queryByText(id)).not.toBeInTheDocument();
  });
});

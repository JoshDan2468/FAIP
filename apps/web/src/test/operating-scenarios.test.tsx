import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import {
  modelInputSpecification,
  type EngineeringAsset,
  type OperatingScenario,
  type OperatingScenarioSummary,
} from "@faip/contracts";
import { OperatingScenarioWorkspace } from "@/components/app/OperatingScenarioWorkspace";
import { workspaceRequest } from "@/lib/workspace-client";

vi.mock("@/lib/workspace-client", () => ({
  workspaceRequest: vi.fn(),
  WorkspaceError: class extends Error {},
}));

const orgId = "00000000-0000-4000-8000-000000000001";
const assetId = "00000000-0000-4000-8000-000000000002";
const scenarioId = "00000000-0000-4000-8000-000000000003";
const userId = "00000000-0000-4000-8000-000000000004";
const stamp = "2026-11-18T10:00:00.000Z";
const asset: EngineeringAsset = {
  id: assetId,
  organisationId: orgId,
  projectId: "00000000-0000-4000-8000-000000000005",
  identifier: "FL-201",
  name: "North export flowline",
  description: "Synthetic QA asset",
  assetType: "flowline",
  status: "draft",
  material: "API 5L X65",
  insulation: "Foam system",
  specifications: {
    lengthM: 10000,
    outerDiameterMm: 323.9,
    wallThicknessMm: 20,
    designPressureBarg: 250,
    designTemperatureC: 90,
    waterDepthM: 1200,
  },
  version: 1,
  createdAt: stamp,
  updatedAt: stamp,
  createdByUserId: userId,
  updatedByUserId: userId,
  deletedAt: null,
};

function createReadiness(
  modelInputs: Record<string, number>,
  inputSources: Record<string, string> = {},
): OperatingScenario["readiness"] {
  const populated = new Set(Object.keys(modelInputs));
  return {
    contractVersion: "legacy-v2.1" as const,
    executionEnabled: false as const,
    status: "blocked" as const,
    requiredInputCount: 18 as const,
    providedInputCount: populated.size,
    missingFields: modelInputSpecification
      .filter((field) => !populated.has(field.name))
      .map((field) => field.name),
    invalidFields: [],
    unresolvedUnitOrDefinitionFields: modelInputSpecification.map((field) => field.name),
    unapprovedRangeFields: modelInputSpecification.map((field) => field.name),
    sourceNotesMissing: modelInputSpecification
      .filter((field) => populated.has(field.name) && !inputSources[field.name])
      .map((field) => field.name),
    explanation: "Preparation only. Model-owner approval is outstanding.",
  };
}

function createScenario(overrides: Partial<OperatingScenario> = {}): OperatingScenario {
  const modelInputs = { T_inlet: 12.5, insulation: 1 };
  const inputSources = { T_inlet: "Synthetic design basis" };
  return {
    id: scenarioId,
    organisationId: orgId,
    assetId,
    name: "Shutdown envelope",
    description: "Synthetic draft scenario",
    status: "draft",
    version: 1,
    createdAt: stamp,
    updatedAt: stamp,
    createdByUserId: userId,
    updatedByUserId: userId,
    modelInputs,
    inputSources,
    readiness: createReadiness(modelInputs, inputSources),
    ...overrides,
  };
}

const summary: OperatingScenarioSummary = {
  id: scenarioId,
  organisationId: orgId,
  assetId,
  name: "Shutdown envelope",
  description: "Synthetic draft scenario",
  status: "draft",
  version: 1,
  createdAt: stamp,
  updatedAt: stamp,
  createdByUserId: userId,
  updatedByUserId: userId,
  providedInputCount: 2,
};

const requestMock = vi.mocked(workspaceRequest);

function renderWorkspace(canWrite = true) {
  return render(
    <OperatingScenarioWorkspace organisationId={orgId} asset={asset} canWrite={canWrite} />,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("asset-scoped operating scenario preparation", () => {
  it("keeps the entered draft and hides internal details when saving fails", async () => {
    requestMock.mockImplementation(async (path, _schema, method) => {
      if (path.endsWith("/scenarios?limit=100")) return { items: [], nextCursor: null } as never;
      if (method === "POST") throw new Error("internal diagnostic detail");
      throw new Error("Unexpected request");
    });
    renderWorkspace();
    await screen.findByText("No operating scenario drafts yet");
    fireEvent.click(screen.getByRole("button", { name: /Start a draft/ }));
    fireEvent.change(screen.getByLabelText("Scenario name"), { target: { value: "Unsent draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to save this operating scenario",
    );
    expect(screen.getByLabelText("Scenario name")).toHaveValue("Unsent draft");
    expect(screen.queryByText("internal diagnostic detail")).not.toBeInTheDocument();
  });
  it("confirms before discarding unsaved scenario changes", async () => {
    requestMock.mockResolvedValue({ items: [], nextCursor: null } as never);
    renderWorkspace();
    await screen.findByText("No operating scenario drafts yet");
    fireEvent.click(screen.getByRole("button", { name: /Start a draft/ }));
    fireEvent.change(screen.getByLabelText("Scenario name"), {
      target: { value: "Unsaved draft" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const dialog = screen.getByRole("dialog", { name: "Discard unsaved changes?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByLabelText("Scenario name")).toHaveValue("Unsaved draft");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Discard changes" }),
    );
    expect(screen.queryByLabelText("Scenario name")).not.toBeInTheDocument();
  });
  it("distinguishes a confirmed draft save from a subsequent revision refresh failure", async () => {
    requestMock.mockImplementation(async (path, _schema, method) => {
      if (path.endsWith("/scenarios?limit=100")) return { items: [], nextCursor: null } as never;
      if (method === "POST") return createScenario() as never;
      if (path.endsWith("/revisions?limit=20")) throw new Error("internal detail");
      throw new Error("Unexpected request");
    });
    renderWorkspace();
    await screen.findByText("No operating scenario drafts yet");
    fireEvent.click(screen.getByRole("button", { name: /Start a draft/ }));
    fireEvent.change(screen.getByLabelText("Scenario name"), { target: { value: "New draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(
      await screen.findByText(
        /Draft saved as revision 1, but the list or revision history could not refresh/,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("internal detail")).not.toBeInTheDocument();
  });
  it("creates a typed draft, records its source note, and keeps assessment readiness blocked", async () => {
    const saved = createScenario();
    requestMock.mockImplementation(async (path, _schema, method, body) => {
      if (path.endsWith("/scenarios?limit=100")) return { items: [], nextCursor: null } as never;
      if (method === "POST") {
        expect(path).toBe(`/organisations/${orgId}/assets/${assetId}/scenarios`);
        expect(body).toMatchObject({
          name: "Shutdown envelope",
          modelInputs: { T_inlet: 12.5 },
          inputSources: { T_inlet: "Synthetic design basis" },
        });
        return saved as never;
      }
      if (path.endsWith("/revisions?limit=20")) return { items: [], nextCursor: null } as never;
      throw new Error(`Unexpected request ${method ?? "GET"} ${path}`);
    });

    renderWorkspace();
    await screen.findByText("No operating scenario drafts yet");
    fireEvent.click(screen.getByRole("button", { name: /Start a draft/ }));
    fireEvent.change(screen.getByLabelText("Scenario name"), {
      target: { value: "Shutdown envelope" },
    });
    fireEvent.change(screen.getByTestId("model-input-T_inlet"), { target: { value: "12.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Source notes" }));
    fireEvent.change(screen.getByLabelText("Source note · Inlet temperature"), {
      target: { value: "Synthetic design basis" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByText(/°C/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Assessment readiness" }));
    expect(
      screen.getByRole("heading", { name: "Assessment readiness: blocked" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Missing required fields")).toBeInTheDocument();
    expect(screen.getAllByText(/P_inlet/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Prediction execution is disabled/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Draft inputs" }));
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await screen.findByText("Draft saved as revision 1.");
    expect(screen.getByText("Synthetic design basis")).toBeInTheDocument();
    expect(requestMock).toHaveBeenCalledWith(
      `/organisations/${orgId}/assets/${assetId}/scenarios`,
      expect.anything(),
      "POST",
      expect.objectContaining({ name: "Shutdown envelope" }),
    );
    expect(screen.queryByRole("button", { name: /Run|Predict/i })).not.toBeInTheDocument();
  });

  it("preserves the integer requirement for insulation and reports invalid local input", async () => {
    requestMock.mockResolvedValue({ items: [], nextCursor: null } as never);
    renderWorkspace();
    await screen.findByText("No operating scenario drafts yet");
    fireEvent.click(screen.getByRole("button", { name: /Start a draft/ }));
    fireEvent.change(screen.getByLabelText("Scenario name"), { target: { value: "Draft" } });
    fireEvent.click(screen.getByText("Deposits & mitigation"));
    const insulationInput = screen.getByTestId("model-input-insulation");
    expect(insulationInput).toHaveAttribute("inputmode", "numeric");
    fireEvent.change(insulationInput, { target: { value: "1.5" } });
    expect(
      await screen.findByText("Enter a whole number for Insulation code."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Assessment readiness" }));
    expect(screen.getByText("insulation")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Draft inputs" }));
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(requestMock).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      "POST",
      expect.anything(),
    );
  });

  it("resumes a saved draft for a read-only member without exposing edit controls", async () => {
    requestMock.mockImplementation(async (path) => {
      if (path.endsWith("/scenarios?limit=100"))
        return { items: [summary], nextCursor: null } as never;
      if (path.endsWith("/revisions?limit=20")) {
        return {
          items: [
            {
              id: "00000000-0000-4000-8000-000000000006",
              organisationId: orgId,
              scenarioId,
              version: 1,
              action: "created",
              snapshot: createScenario(),
              changedAt: stamp,
              changedByUserId: userId,
            },
          ],
          nextCursor: null,
        } as never;
      }
      if (path.endsWith(`/scenarios/${scenarioId}`)) return createScenario() as never;
      throw new Error(`Unexpected request ${path}`);
    });

    renderWorkspace(false);
    expect(await screen.findByText("Shutdown envelope")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Resume draft" }));
    await screen.findByRole("heading", { name: "Shutdown envelope" });
    fireEvent.click(screen.getByRole("button", { name: "Assessment readiness" }));
    expect(screen.getByText("Assessment readiness: blocked")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New scenario draft" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit draft" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save draft" })).not.toBeInTheDocument();
  });

  it("keeps model units visibly unresolved and lists all required inputs in readiness", async () => {
    requestMock.mockImplementation(async (path) => {
      if (path.endsWith("/scenarios?limit=100"))
        return { items: [summary], nextCursor: null } as never;
      if (path.endsWith("/revisions?limit=20")) return { items: [], nextCursor: null } as never;
      return createScenario({
        modelInputs: {},
        inputSources: {},
        readiness: createReadiness({}, {}),
      }) as never;
    });
    renderWorkspace(false);
    fireEvent.click(await screen.findByRole("button", { name: "Resume draft" }));
    await screen.findByRole("heading", { name: "Shutdown envelope" });
    fireEvent.click(screen.getByRole("button", { name: "Assessment readiness" }));
    expect(screen.getByText(/Unresolved units or definitions \(18\)/)).toBeInTheDocument();
    expect(screen.getByText(/Unapproved scientific ranges \(18\)/)).toBeInTheDocument();
    const missing = screen.getByText("Missing required fields").parentElement;
    expect(
      within(missing!).getByText(new RegExp(modelInputSpecification[0].name)),
    ).toBeInTheDocument();
  });

  it("keeps all inputs compact and manages source notes in one grouped dialog", async () => {
    requestMock.mockResolvedValue({ items: [], nextCursor: null } as never);
    renderWorkspace();
    await screen.findByText("No operating scenario drafts yet");
    fireEvent.click(screen.getByRole("button", { name: /Start a draft/ }));
    fireEvent.click(screen.getByRole("button", { name: "View all inputs" }));

    const allInputs = screen.getByRole("group", { name: /All 18 model inputs/ });
    expect(within(allInputs).queryByRole("combobox")).not.toBeInTheDocument();
    expect(within(allInputs).getAllByRole("textbox")).toHaveLength(18);
    for (const field of modelInputSpecification) {
      const input = within(allInputs).getByTestId(`model-input-${field.name}`);
      expect(input).toHaveAttribute(
        "inputmode",
        field.expectedType === "integer" ? "numeric" : "decimal",
      );
      expect(within(allInputs).queryByText(field.name)).not.toBeInTheDocument();
    }
    expect(within(allInputs).queryByText("Input completeness")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Source notes" }));
    const sourceDialog = screen.getByRole("dialog", { name: "Source notes" });
    expect(within(sourceDialog).getAllByLabelText(/^Source note ·/)).toHaveLength(18);
    expect(
      screen.getByText(/approved units and scientific ranges are not defined/i),
    ).toBeInTheDocument();
  });

  it("keeps pasted text visible but rejects invalid values before save", async () => {
    requestMock.mockResolvedValue({ items: [], nextCursor: null } as never);
    renderWorkspace();
    await screen.findByText("No operating scenario drafts yet");
    fireEvent.click(screen.getByRole("button", { name: /Start a draft/ }));
    fireEvent.change(screen.getByLabelText("Scenario name"), {
      target: { value: "Pasted values" },
    });
    fireEvent.click(screen.getByRole("button", { name: "View all inputs" }));

    const inletInput = screen.getByTestId("model-input-T_inlet");
    const paste = createEvent.paste(inletInput, {
      clipboardData: { getData: () => "12.5 barg" },
      bubbles: true,
      cancelable: true,
    });
    fireEvent(inletInput, paste);
    expect(paste.defaultPrevented).toBe(false);
    fireEvent.change(inletInput, { target: { value: "12.5 barg" } });
    expect(inletInput).toHaveValue("12.5 barg");
    expect(
      await screen.findByText("Enter a finite number for Inlet temperature."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(requestMock).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      "POST",
      expect.anything(),
    );
  });

  it("creates a new draft from a saved scenario without changing its revision or provenance", async () => {
    const source = createScenario({
      version: 4,
      description: "S".repeat(2000),
      modelInputs: { T_inlet: 15.25, insulation: 2 },
      inputSources: { T_inlet: "Synthetic lab record 22", insulation: "Synthetic equipment note" },
    });
    const copiedId = "00000000-0000-4000-8000-000000000007";
    const copied = createScenario({
      id: copiedId,
      name: "Shutdown envelope (copy)",
      version: 1,
      description: `${source.description}\n\nCopied from ${source.name} · revision ${source.version} · scenario ${source.id}.`,
      modelInputs: source.modelInputs,
      inputSources: source.inputSources,
    });
    requestMock.mockImplementation(async (path, _schema, method, body) => {
      if (path.endsWith("/scenarios?limit=100"))
        return { items: [summary], nextCursor: null } as never;
      if (method === "POST") {
        expect(path).toBe(`/organisations/${orgId}/assets/${assetId}/scenarios`);
        expect(body).toMatchObject({
          name: "Shutdown envelope (copy)",
          modelInputs: { T_inlet: 15.25, insulation: 2 },
          inputSources: {
            T_inlet: "Synthetic lab record 22",
            insulation: "Synthetic equipment note",
          },
          description: expect.stringContaining("revision 4"),
        });
        return copied as never;
      }
      if (path.endsWith("/revisions?limit=20")) return { items: [], nextCursor: null } as never;
      if (path.endsWith(`/scenarios/${scenarioId}`)) return source as never;
      throw new Error(`Unexpected request ${method ?? "GET"} ${path}`);
    });

    renderWorkspace();
    fireEvent.click(await screen.findByRole("button", { name: "Resume draft" }));
    await screen.findByRole("heading", { name: "Shutdown envelope" });
    fireEvent.click(screen.getByRole("button", { name: "Create from this scenario" }));
    await screen.findByRole("heading", { name: "Create operating scenario" });
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "P" &&
          Boolean(
            element.textContent?.includes("New draft copied from Shutdown envelope, revision 4"),
          ),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/original description was shortened/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View all inputs" }));
    expect(screen.getByTestId("model-input-T_inlet")).toHaveValue("15.25");
    fireEvent.click(screen.getByRole("button", { name: "Source notes" }));
    expect(screen.getByLabelText("Source note · Inlet temperature")).toHaveValue(
      "Synthetic lab record 22",
    );
    expect(screen.getByLabelText("Source note · Insulation code")).toHaveValue(
      "Synthetic equipment note",
    );
    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await screen.findByText("Draft saved as revision 1.");
    expect(requestMock).toHaveBeenCalledWith(
      `/organisations/${orgId}/assets/${assetId}/scenarios`,
      expect.anything(),
      "POST",
      expect.objectContaining({ name: "Shutdown envelope (copy)" }),
    );
    expect(requestMock.mock.calls.some((call) => call[2] === "PATCH")).toBe(false);
    expect(source.version).toBe(4);
    expect(source.modelInputs).toEqual({ T_inlet: 15.25, insulation: 2 });
  });
});

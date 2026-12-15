import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  assessmentListSchema,
  assessmentPreparationResponseSchema,
  assessmentSchema,
  modelInputSpecification,
  type EngineeringAsset,
  type EngineeringProject,
  type OperatingScenario,
  type OperatingScenarioSummary,
  type Workspace,
} from "@faip/contracts";
import { AssessmentWorkspace } from "@/components/app/AssessmentWorkspace";
import { compareScenarioInputs } from "@/lib/engineering-review-pdf";
import { WorkspaceError, workspaceRequest } from "@/lib/workspace-client";

vi.mock("@/lib/workspace-client", () => ({
  WorkspaceError: class WorkspaceError extends Error {},
  workspaceRequest: vi.fn(),
}));

const orgId = "00000000-0000-4000-8000-000000000001";
const projectId = "00000000-0000-4000-8000-000000000002";
const assetId = "00000000-0000-4000-8000-000000000003";
const scenarioId = "00000000-0000-4000-8000-000000000004";
const secondScenarioId = "00000000-0000-4000-8000-000000000006";
const userId = "00000000-0000-4000-8000-000000000005";
const stamp = "2026-11-18T10:00:00.000Z";
const project: EngineeringProject = {
  id: projectId,
  organisationId: orgId,
  name: "North export project",
  description: "Synthetic QA project",
  status: "active",
  version: 2,
  createdAt: stamp,
  updatedAt: stamp,
  createdByUserId: userId,
  updatedByUserId: userId,
  deletedAt: null,
};
const asset: EngineeringAsset = {
  id: assetId,
  organisationId: orgId,
  projectId,
  identifier: "FL-201",
  name: "North export flowline",
  description: "Synthetic QA asset",
  assetType: "flowline",
  status: "draft",
  material: "API 5L X65",
  insulation: "",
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

function makeScenario(): OperatingScenario {
  const modelInputs = { T_inlet: 12.5, insulation: 1 };
  const inputSources = { T_inlet: "Synthetic QA design basis" };
  return {
    id: scenarioId,
    organisationId: orgId,
    assetId,
    name: "Shutdown envelope",
    description: "Synthetic QA draft only",
    status: "draft",
    version: 3,
    createdAt: stamp,
    updatedAt: stamp,
    createdByUserId: userId,
    updatedByUserId: userId,
    modelInputs,
    inputSources,
    readiness: {
      contractVersion: "legacy-v2.1",
      executionEnabled: false,
      status: "blocked",
      requiredInputCount: 18,
      providedInputCount: 2,
      missingFields: modelInputSpecification
        .filter((field) => !(field.name in modelInputs))
        .map((field) => field.name),
      invalidFields: [],
      unresolvedUnitOrDefinitionFields: modelInputSpecification.map((field) => field.name),
      unapprovedRangeFields: modelInputSpecification.map((field) => field.name),
      sourceNotesMissing: modelInputSpecification
        .filter((field) => !(field.name in inputSources))
        .map((field) => field.name),
      explanation: "Scientific input approvals are outstanding; execution is unavailable.",
    },
  };
}

const summary: OperatingScenarioSummary = {
  id: scenarioId,
  organisationId: orgId,
  assetId,
  name: "Shutdown envelope",
  description: "Synthetic QA draft only",
  status: "draft",
  version: 3,
  createdAt: stamp,
  updatedAt: stamp,
  createdByUserId: userId,
  updatedByUserId: userId,
  providedInputCount: 2,
};
const secondSummary: OperatingScenarioSummary = {
  ...summary,
  id: secondScenarioId,
  name: "Restart envelope",
  version: 4,
};

function makeSecondScenario(): OperatingScenario {
  const first = makeScenario();
  const modelInputs = { T_inlet: 15, insulation: 1 };
  return {
    ...first,
    id: secondScenarioId,
    name: "Restart envelope",
    version: 4,
    modelInputs,
    inputSources: {
      T_inlet: "Synthetic QA restart note",
      insulation: "Synthetic QA configuration",
    },
    readiness: {
      ...first.readiness,
      providedInputCount: 2,
      missingFields: modelInputSpecification
        .filter((field) => !(field.name in modelInputs))
        .map((field) => field.name),
      sourceNotesMissing: modelInputSpecification
        .filter((field) => !(field.name in { T_inlet: "", insulation: "" }))
        .map((field) => field.name),
    },
  };
}
const workspace = {
  organisation: { id: orgId, name: "QA engineering workspace", workspaceKind: "personal" },
  membership: { role: "owner" },
  permissions: ["engineering.read"],
} as unknown as Workspace;
const requestMock = vi.mocked(workspaceRequest);
const emptyAssessmentList = { items: [], nextCursor: null };

function renderAssessment(currentWorkspace = workspace) {
  return render(
    <AssessmentWorkspace organisationId={orgId} workspace={currentWorkspace} workspaces={[]} />,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("assessment preparation workspace", () => {
  it("selects authorised records and reviews saved inputs, revision, and blocked readiness", async () => {
    requestMock.mockImplementation(async (path) => {
      if (path.endsWith("/assessments?limit=50")) return emptyAssessmentList as never;
      if (path.endsWith("/projects?limit=100"))
        return { items: [project], nextCursor: null } as never;
      if (path.includes("/assets/") && path.endsWith(`/scenarios/${scenarioId}`))
        return makeScenario() as never;
      if (path.endsWith(`/assets/${assetId}/scenarios?limit=100`))
        return { items: [summary], nextCursor: null } as never;
      if (path.includes("/assets?limit=100")) return { items: [asset], nextCursor: null } as never;
      throw new Error(`Unexpected request: ${path}`);
    });

    renderAssessment();
    const projectSelect = await screen.findByLabelText("Project");
    await screen.findByRole("option", { name: "North export project" });
    fireEvent.change(projectSelect, { target: { value: projectId } });
    await screen.findByRole("option", { name: /FL-201 · North export flowline/ });
    fireEvent.change(screen.getByLabelText("Pipeline asset"), { target: { value: assetId } });
    await screen.findByRole("option", { name: /Shutdown envelope · Revision 3/ });
    fireEvent.change(screen.getByLabelText("Operating scenario"), {
      target: { value: scenarioId },
    });

    expect(await screen.findByRole("heading", { name: "Shutdown envelope" })).toBeInTheDocument();
    expect(screen.getByText(/Revision 3 · updated/)).toBeInTheDocument();
    expect(screen.getByText("Assessment readiness — blocked")).toBeInTheDocument();
    expect(screen.getByText("Engineering configuration").parentElement).toHaveTextContent(
      "Not assessed",
    );
    expect(screen.getAllByText("T_inlet", { selector: "code" }).length).toBeGreaterThan(0);
    expect(screen.getByText("12.5")).toBeInTheDocument();
    expect(screen.getByText("Synthetic QA design basis")).toBeInTheDocument();
    expect(screen.getAllByText("Unit unresolved")).toHaveLength(18);
    expect(screen.getByText(/Model execution unavailable/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Run|Predict/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Prepare assessment snapshot" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Asset configuration" })).toHaveAttribute(
      "href",
      `/app/workspaces/${orgId}/assets?id=${assetId}&projectId=${projectId}&section=configuration`,
    );
  });

  it("offers a real project entry only to engineering writers when prerequisites are missing", async () => {
    requestMock.mockResolvedValue({ items: [], nextCursor: null } as never);
    const { rerender } = renderAssessment({
      ...workspace,
      permissions: ["engineering.read", "engineering.write"],
    });
    expect(await screen.findByRole("link", { name: "Create a project" })).toHaveAttribute(
      "href",
      `/app/workspaces/${orgId}/projects`,
    );
    rerender(<AssessmentWorkspace organisationId={orgId} workspace={workspace} workspaces={[]} />);
    expect(screen.queryByRole("link", { name: "Create a project" })).not.toBeInTheDocument();
  });

  it("does not request or expose engineering records without read permission", async () => {
    renderAssessment({ ...workspace, permissions: [] });
    expect(screen.getByRole("alert")).toHaveTextContent("Engineering read access required");
    expect(requestMock).not.toHaveBeenCalled();
  });

  it("does not allow a viewer to prepare assessment snapshots", async () => {
    requestMock.mockImplementation(async (path) =>
      path.endsWith("/assessments?limit=50")
        ? (emptyAssessmentList as never)
        : ({ items: [project], nextCursor: null } as never),
    );
    const viewerWorkspace = {
      ...workspace,
      membership: { role: "viewer" },
      permissions: ["engineering.read"],
    } as unknown as Workspace;
    renderAssessment(viewerWorkspace);
    expect(
      await screen.findByRole("button", { name: "Prepare assessment snapshot" }),
    ).toBeDisabled();
    expect(screen.getByText(/Engineering write permission is required/)).toBeInTheDocument();
  });

  it("filters records returned from outside the current workspace", async () => {
    const otherProject = {
      ...project,
      id: "00000000-0000-4000-8000-000000000099",
      organisationId: "00000000-0000-4000-8000-000000000098",
      name: "Secret other tenant project",
    };
    requestMock.mockImplementation(async (path) =>
      path.endsWith("/assessments?limit=50")
        ? (emptyAssessmentList as never)
        : ({ items: [otherProject], nextCursor: null } as never),
    );
    renderAssessment();
    expect(await screen.findByText("No projects in this workspace")).toBeInTheDocument();
    expect(screen.queryByText("Secret other tenant project")).not.toBeInTheDocument();
  });

  it("shows a safe API failure and retries the project list", async () => {
    let projectCalls = 0;
    requestMock.mockImplementation(async (path) => {
      if (path.endsWith("/assessments?limit=50")) return emptyAssessmentList as never;
      if (path.endsWith("/projects?limit=100")) {
        projectCalls += 1;
        if (projectCalls === 1) throw new WorkspaceError("Unable to connect. Please try again.");
        return { items: [project], nextCursor: null } as never;
      }
      return { items: [], nextCursor: null } as never;
    });
    renderAssessment();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to connect. Please try again.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry projects" }));
    expect(await screen.findByRole("option", { name: "North export project" })).toBeInTheDocument();
  });

  it("keeps selectors in a single-column-first responsive layout", () => {
    requestMock.mockResolvedValue({ items: [], nextCursor: null } as never);
    renderAssessment();
    const projectSelect = screen.getByLabelText("Project");
    expect(projectSelect.closest(".lg\\:grid-cols-4")).not.toBeNull();
    expect(screen.queryByText("Run prediction")).not.toBeInTheDocument();
  });

  it("compares two scenarios from the selected asset and marks changed, unchanged, and missing fields", async () => {
    requestMock.mockImplementation(async (path) => {
      if (path.endsWith("/assessments?limit=50")) return emptyAssessmentList as never;
      if (path.endsWith("/projects?limit=100"))
        return { items: [project], nextCursor: null } as never;
      if (path.endsWith(`/assets/${assetId}/scenarios?limit=100`))
        return { items: [summary, secondSummary], nextCursor: null } as never;
      if (path.endsWith(`/scenarios/${scenarioId}`)) return makeScenario() as never;
      if (path.endsWith(`/scenarios/${secondScenarioId}`)) return makeSecondScenario() as never;
      if (path.includes("/assets?limit=100")) return { items: [asset], nextCursor: null } as never;
      throw new Error(`Unexpected request: ${path}`);
    });

    renderAssessment();
    fireEvent.change(await screen.findByLabelText("Project"), { target: { value: projectId } });
    await screen.findByRole("option", { name: /FL-201 · North export flowline/ });
    fireEvent.change(screen.getByLabelText("Pipeline asset"), { target: { value: assetId } });
    await screen.findByRole("option", { name: /Restart envelope · Revision 4/ });
    fireEvent.change(screen.getByLabelText("Operating scenario"), {
      target: { value: scenarioId },
    });

    expect(await screen.findByRole("heading", { name: "Shutdown envelope" })).toBeInTheDocument();
    fireEvent.change(
      await screen.findByLabelText("Compare with another scenario from this asset"),
      { target: { value: secondScenarioId } },
    );

    expect(await screen.findByRole("heading", { name: "Restart envelope" })).toBeInTheDocument();
    expect(screen.getAllByText("draft · Revision 3").length).toBeGreaterThan(0);
    expect(screen.getAllByText("draft · Revision 4").length).toBeGreaterThan(0);
    expect(screen.getByText("Changed", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Unchanged", { selector: "span" })).toBeInTheDocument();
    expect(screen.getAllByText("Missing in both", { selector: "span" }).length).toBeGreaterThan(0);
    expect(screen.getByText("Synthetic QA restart note")).toBeInTheDocument();
    expect(screen.getAllByText("Unit unresolved").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Engineering configuration").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Download comparison PDF" })).toBeInTheDocument();

    const values = compareScenarioInputs(makeScenario(), makeSecondScenario());
    expect(values).toHaveLength(18);
    expect(values.find((field) => field.name === "T_inlet")?.status).toBe("changed");
    expect(values.find((field) => field.name === "insulation")?.status).toBe("unchanged");
    expect(values.find((field) => field.name === "P_inlet")?.status).toBe("missing-both");
  });

  it("shows an informative comparison state when the selected asset has one scenario", async () => {
    requestMock.mockImplementation(async (path) => {
      if (path.endsWith("/assessments?limit=50")) return emptyAssessmentList as never;
      if (path.endsWith("/projects?limit=100"))
        return { items: [project], nextCursor: null } as never;
      if (path.endsWith(`/assets/${assetId}/scenarios?limit=100`))
        return { items: [summary], nextCursor: null } as never;
      if (path.endsWith(`/scenarios/${scenarioId}`)) return makeScenario() as never;
      if (path.includes("/assets?limit=100")) return { items: [asset], nextCursor: null } as never;
      throw new Error(`Unexpected request: ${path}`);
    });

    renderAssessment();
    fireEvent.change(await screen.findByLabelText("Project"), { target: { value: projectId } });
    await screen.findByRole("option", { name: /FL-201 · North export flowline/ });
    fireEvent.change(screen.getByLabelText("Pipeline asset"), { target: { value: assetId } });
    await screen.findByRole("option", { name: /Shutdown envelope · Revision 3/ });
    fireEvent.change(screen.getByLabelText("Operating scenario"), {
      target: { value: scenarioId },
    });

    expect(await screen.findByText("A second scenario is needed")).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Compare with another scenario from this asset"),
    ).not.toBeInTheDocument();
  });

  it("filters scenario summaries from a different asset before comparison", async () => {
    requestMock.mockImplementation(async (path) => {
      if (path.endsWith("/assessments?limit=50")) return emptyAssessmentList as never;
      if (path.endsWith("/projects?limit=100"))
        return { items: [project], nextCursor: null } as never;
      if (path.endsWith(`/assets/${assetId}/scenarios?limit=100`))
        return {
          items: [summary, { ...secondSummary, assetId: "00000000-0000-4000-8000-000000000099" }],
          nextCursor: null,
        } as never;
      if (path.endsWith(`/scenarios/${scenarioId}`)) return makeScenario() as never;
      if (path.includes("/assets?limit=100")) return { items: [asset], nextCursor: null } as never;
      throw new Error(`Unexpected request: ${path}`);
    });

    renderAssessment();
    fireEvent.change(await screen.findByLabelText("Project"), { target: { value: projectId } });
    await screen.findByRole("option", { name: /FL-201 · North export flowline/ });
    fireEvent.change(screen.getByLabelText("Pipeline asset"), { target: { value: assetId } });
    await screen.findByRole("option", { name: /Shutdown envelope · Revision 3/ });
    fireEvent.change(screen.getByLabelText("Operating scenario"), {
      target: { value: scenarioId },
    });

    expect(await screen.findByText("A second scenario is needed")).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Restart envelope/ })).not.toBeInTheDocument();
  });

  it("prepares and reopens a revision-pinned assessment snapshot without exposing prediction execution", async () => {
    const completeInputs = Object.fromEntries(
      modelInputSpecification.map((field, index) => [
        field.name,
        field.name === "insulation" ? 1 : index + 1,
      ]),
    );
    const completeSources = Object.fromEntries(
      modelInputSpecification.map((field) => [field.name, `Synthetic source for ${field.name}`]),
    );
    const completeScenario: OperatingScenario = {
      ...makeScenario(),
      version: 5,
      modelInputs: completeInputs,
      inputSources: completeSources,
      readiness: {
        ...makeScenario().readiness,
        providedInputCount: 18,
        missingFields: [],
        invalidFields: [],
        sourceNotesMissing: [],
      },
    };
    const savedAssessment = assessmentSchema.parse({
      id: "00000000-0000-4000-8000-000000000007",
      organisationId: orgId,
      projectId,
      assetId,
      scenarioId,
      sourceScenarioRevision: 5,
      inputSnapshot: completeInputs,
      inputProvenanceSnapshot: completeSources,
      inputSnapshotSha256: "a".repeat(64),
      modelVersion: "legacy-v2.1-6dd24a11d145",
      status: "awaiting_scientific_authorization",
      createdAt: stamp,
      completedAt: null,
      executionMetadata: null,
      modelOutputSnapshot: null,
      failureCode: null,
      failureMessage: null,
    });
    let saved = false;
    requestMock.mockImplementation(async (path, _schema, method, body) => {
      if (path.endsWith("/assessments?limit=50")) {
        return assessmentListSchema.parse({
          items: saved
            ? [
                {
                  id: savedAssessment.id,
                  organisationId: orgId,
                  projectId,
                  assetId,
                  scenarioId,
                  sourceScenarioRevision: 5,
                  inputSnapshotSha256: savedAssessment.inputSnapshotSha256,
                  modelVersion: savedAssessment.modelVersion,
                  status: savedAssessment.status,
                  createdAt: savedAssessment.createdAt,
                  completedAt: null,
                },
              ]
            : [],
          nextCursor: null,
        }) as never;
      }
      if (path.endsWith("/projects?limit=100"))
        return { items: [project], nextCursor: null } as never;
      if (path.endsWith(`/assets/${assetId}/scenarios?limit=100`))
        return { items: [summary], nextCursor: null } as never;
      if (path.endsWith(`/scenarios/${scenarioId}`)) return completeScenario as never;
      if (path.includes("/assets?limit=100")) return { items: [asset], nextCursor: null } as never;
      if (path.endsWith(`/scenarios/${scenarioId}/assessments`) && method === "POST") {
        expect(body).toMatchObject({
          expectedScenarioRevision: 5,
          idempotencyKey: expect.stringMatching(/^[0-9a-f-]{36}$/),
        });
        saved = true;
        return assessmentPreparationResponseSchema.parse({
          assessment: savedAssessment,
          created: true,
        }) as never;
      }
      if (path.endsWith(`/assessments/${savedAssessment.id}`)) return savedAssessment as never;
      throw new Error(`Unexpected request: ${path}`);
    });

    const writeWorkspace = {
      ...workspace,
      membership: { role: "engineer" },
      permissions: ["engineering.read", "engineering.write"],
    } as unknown as Workspace;
    renderAssessment(writeWorkspace);
    fireEvent.change(await screen.findByLabelText("Project"), { target: { value: projectId } });
    await screen.findByRole("option", { name: /FL-201 · North export flowline/ });
    fireEvent.change(screen.getByLabelText("Pipeline asset"), { target: { value: assetId } });
    await screen.findByRole("option", { name: /Shutdown envelope · Revision 3/ });
    fireEvent.change(screen.getByLabelText("Operating scenario"), {
      target: { value: scenarioId },
    });

    const prepareButton = await screen.findByRole("button", {
      name: "Prepare assessment snapshot",
    });
    expect(prepareButton).toBeEnabled();
    fireEvent.click(prepareButton);

    expect(await screen.findByText(/Assessment snapshot prepared/)).toBeInTheDocument();
    expect(
      (await screen.findAllByText(/awaiting scientific authorization/)).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/not executed/)).toBeInTheDocument();
    expect(screen.queryByText(savedAssessment.id)).not.toBeInTheDocument();
    expect(screen.queryByText(savedAssessment.inputSnapshotSha256)).not.toBeInTheDocument();
    expect(screen.queryByText(savedAssessment.modelVersion)).not.toBeInTheDocument();
    expect(screen.getByText("Synthetic source for T_inlet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Return to source scenario/ })).toHaveAttribute(
      "href",
      `/app/workspaces/${orgId}/assets?id=${assetId}&projectId=${projectId}&section=scenarios&scenarioId=${scenarioId}`,
    );
    expect(screen.queryByRole("button", { name: /Run|Predict/i })).not.toBeInTheDocument();
  });
});

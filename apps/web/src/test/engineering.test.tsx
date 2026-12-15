import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { EngineeringAsset, EngineeringProject } from "@faip/contracts";
import { ProjectForm } from "@/components/app/ProjectForm";
import { AssetForm } from "@/components/app/AssetForm";
import { RecordHistory, RecordMetadata } from "@/components/app/Engineering";

const organisationId = "00000000-0000-4000-8000-000000000001";
const project: EngineeringProject = {
  id: "00000000-0000-4000-8000-000000000002",
  organisationId,
  name: "Subsea development",
  description: "Pipeline installation scope",
  status: "draft",
  version: 1,
  createdAt: "2026-11-05T00:00:00.000Z",
  updatedAt: "2026-11-05T00:00:00.000Z",
  createdByUserId: organisationId,
  updatedByUserId: organisationId,
  deletedAt: null,
};
const asset: EngineeringAsset = {
  ...project,
  id: "00000000-0000-4000-8000-000000000003",
  projectId: project.id,
  identifier: "FL-001",
  name: "North production flowline",
  assetType: "flowline",
  status: "draft",
  material: "API 5L X65",
  insulation: "Wet insulation",
  specifications: {
    lengthM: 12000,
    outerDiameterMm: 323.9,
    wallThicknessMm: 20,
    designPressureBarg: 250,
    designTemperatureC: 90,
    waterDepthM: 1200,
  },
};
afterEach(() => {
  cleanup();
});

function submit(label: string) {
  fireEvent.submit(screen.getByRole("button", { name: label }).closest("form")!);
}
function renderAsset(onSave = vi.fn().mockResolvedValue(undefined)) {
  const onReload = vi.fn();
  render(
    <AssetForm
      asset={asset}
      initialProjects={{ items: [project], nextCursor: null }}
      selectedProject={null}
      organisationId={organisationId}
      onSave={onSave}
      onReload={onReload}
    />,
  );
  return { onSave, onReload };
}

describe("persistent engineering forms", () => {
  it("shows a workspace actor name in project revision history", () => {
    render(
      <RecordHistory
        displayActorNames
        path="/projects/id/revisions"
        initial={{
          items: [
            {
              id: "00000000-0000-4000-8000-000000000004",
              organisationId,
              recordId: project.id,
              version: 2,
              action: "updated",
              changedAt: "2026-11-06T00:00:00.000Z",
              changedByUserId: project.updatedByUserId,
              changedByDisplayName: "Subsea Engineer",
              snapshot: project,
            },
          ],
          nextCursor: null,
        }}
      />,
    );
    fireEvent.click(screen.getByText(/Revision 2/));
    expect(screen.getByText("Changed by Subsea Engineer")).toBeInTheDocument();
  });

  it("shows member names instead of internal actor identifiers", () => {
    render(<RecordMetadata record={project} />);
    expect(screen.getAllByText("Workspace member")).toHaveLength(2);
    expect(screen.queryByText(project.createdByUserId)).not.toBeInTheDocument();
  });

  it("keeps a project chosen from Project Details pinned on a new asset form", () => {
    render(
      <AssetForm
        initialProjects={{ items: [project], nextCursor: null }}
        selectedProject={project}
        pinnedProject
        organisationId={organisationId}
        onSave={vi.fn().mockResolvedValue(undefined)}
        onReload={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Project")).toBeDisabled();
    expect(screen.getByDisplayValue(project.id)).toHaveAttribute("type", "hidden");
    expect(
      screen.getByText("This asset will be associated with the project you opened."),
    ).toBeInTheDocument();
  });

  it("rejects an empty project name and sends normalized project values", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ProjectForm onSave={onSave} onReload={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "   " } });
    submit("Create project");
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Project name"), {
      target: { value: "  Subsea tieback  " },
    });
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "  Phase one  " } });
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "active" } });
    submit("Create project");
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        name: "Subsea tieback",
        description: "Phase one",
        status: "active",
      }),
    );
  });

  it("keeps typed project changes after a stale-save error and offers explicit reload", async () => {
    const onSave = vi
      .fn()
      .mockRejectedValue(new Error("This record changed. Reload before saving."));
    const onReload = vi.fn();
    render(<ProjectForm project={project} onSave={onSave} onReload={onReload} />);
    fireEvent.change(screen.getByLabelText("Project name"), {
      target: { value: "Unsubmitted engineering changes" },
    });
    submit("Save project");
    expect(await screen.findByRole("alert")).toHaveTextContent("This record changed");
    expect(screen.getByLabelText("Project name")).toHaveValue("Unsubmitted engineering changes");
    expect(screen.getByRole("button", { name: "Save project" })).not.toBeDisabled();
    expect(onReload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Reload saved record/ }));
    expect(onReload).toHaveBeenCalledOnce();
  });

  it("rejects impossible wall geometry before invoking the asset save callback", () => {
    const { onSave } = renderAsset();
    fireEvent.change(screen.getByLabelText("Wall thickness (mm)"), { target: { value: "200" } });
    submit("Save asset");
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Twice the wall thickness");
    expect(screen.getByLabelText("Wall thickness (mm)")).toHaveAttribute("aria-invalid", "true");
  });

  it("submits numerical specifications with explicit units and normalizes asset identifiers", async () => {
    const { onSave } = renderAsset();
    fireEvent.change(screen.getByLabelText("Asset identifier"), { target: { value: " fl-002 " } });
    fireEvent.change(screen.getByLabelText("Length (m)"), { target: { value: "13500.5" } });
    submit("Save asset");
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        projectId: project.id,
        identifier: "FL-002",
        name: asset.name,
        description: asset.description,
        assetType: "flowline",
        status: "draft",
        material: asset.material,
        insulation: asset.insulation,
        specifications: { ...asset.specifications, lengthM: 13500.5 },
      }),
    );
  });

  it("retains asset input when a concurrent update prevents saving", async () => {
    const save = vi
      .fn()
      .mockRejectedValue(new Error("Record revision changed. Reload and try again."));
    const { onReload } = renderAsset(save);
    fireEvent.change(screen.getByLabelText("Design pressure (bar gauge)"), {
      target: { value: "275" },
    });
    submit("Save asset");
    expect(await screen.findByRole("alert")).toHaveTextContent("Record revision changed");
    expect(screen.getByLabelText("Design pressure (bar gauge)")).toHaveValue(275);
    expect(screen.getByRole("button", { name: "Save asset" })).not.toBeDisabled();
    expect(onReload).not.toHaveBeenCalled();
  });
});

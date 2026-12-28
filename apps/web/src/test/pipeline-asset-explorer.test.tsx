import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { EngineeringAsset } from "@faip/contracts";
import { PipelineAssetExplorer } from "@/components/app/PipelineAssetExplorer";
import { toPipelineDisplayGeometry } from "@/components/app/pipeline-display-geometry";
import { workspaceRequest } from "@/lib/workspace-client";

vi.mock("@/lib/workspace-client", () => ({ workspaceRequest: vi.fn() }));

const organisationId = "00000000-0000-4000-8000-000000000001";
const projectId = "00000000-0000-4000-8000-000000000002";
const firstAssetId = "00000000-0000-4000-8000-000000000003";
const secondAssetId = "00000000-0000-4000-8000-000000000004";
const cursor = "00000000-0000-4000-8000-000000000005";

function asset(id: string, name: string, organisation = organisationId): EngineeringAsset {
  return {
    id,
    organisationId: organisation,
    projectId,
    identifier: name.toUpperCase().replaceAll(" ", "-"),
    name,
    description: "Saved pipeline record",
    assetType: "flowline",
    status: "active",
    material: "API 5L X65",
    insulation: "",
    specifications: {
      lengthM: 12000,
      outerDiameterMm: 323.9,
      wallThicknessMm: 20,
      designPressureBarg: 250,
      designTemperatureC: 90,
      waterDepthM: 1200,
    },
    version: 1,
    createdAt: "2026-11-05T00:00:00.000Z",
    updatedAt: "2026-11-06T00:00:00.000Z",
    createdByUserId: organisation,
    updatedByUserId: organisation,
    deletedAt: null,
  };
}

function renderExplorer(
  items: EngineeringAsset[] = [
    asset(firstAssetId, "North flowline"),
    asset(secondAssetId, "Export line"),
  ],
  nextCursor: string | null = null,
) {
  return render(
    <PipelineAssetExplorer
      organisationId={organisationId}
      initialPage={{ items, nextCursor }}
      projectNames={new Map([[projectId, "North development"]])}
    />,
  );
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("workspace pipeline asset explorer", () => {
  it("selects only an asset from the workspace-scoped loader results", async () => {
    renderExplorer();
    expect(screen.getByRole("heading", { name: "North flowline" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Workspace pipeline asset"), {
      target: { value: secondAssetId },
    });

    expect(screen.getByRole("heading", { name: "Export line" })).toBeInTheDocument();
    expect(screen.getByText("EXPORT-LINE")).toBeInTheDocument();
  });

  it("opens the requested saved asset directly from its 3D asset link", () => {
    const selected = asset("00000000-0000-4000-8000-000000000006", "Selected riser");
    render(
      <PipelineAssetExplorer
        organisationId={organisationId}
        initialPage={{ items: [asset(firstAssetId, "North flowline")], nextCursor: null }}
        initialRecord={selected}
        initialAssetId={selected.id}
        projectNames={new Map([[projectId, "North development"]])}
      />,
    );

    expect(screen.getByRole("heading", { name: "Selected riser" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Workspace pipeline asset" })).toHaveValue(
      selected.id,
    );
  });

  it("filters out an asset tagged with another workspace", () => {
    renderExplorer([
      asset(firstAssetId, "North flowline"),
      asset(secondAssetId, "Foreign flowline", "00000000-0000-4000-8000-000000000009"),
    ]);

    expect(screen.queryByText("Foreign flowline")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Workspace pipeline asset" })).toHaveValue(
      firstAssetId,
    );
  });

  it("shows the saved engineering values separately from the schematic drawing", async () => {
    renderExplorer([asset(firstAssetId, "North flowline")]);
    expect(screen.getByText("12,000 m")).toBeInTheDocument();
    expect(screen.getByText("323.9 mm")).toBeInTheDocument();
    expect(
      screen.getByText(/Display geometry is scaled for viewing and is not to scale/),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("img", { name: /Schematic pipeline external view/ }),
      ).toBeInTheDocument(),
    );
  });

  it("maps saved length and diameter to display-only geometry, not engineering scale", () => {
    const shorter = toPipelineDisplayGeometry({
      lengthM: 1000,
      outerDiameterMm: 250,
      wallThicknessMm: 12,
    });
    const longer = toPipelineDisplayGeometry({
      lengthM: 12000,
      outerDiameterMm: 323.9,
      wallThicknessMm: 20,
    });

    expect(longer.length).toBeGreaterThan(shorter.length);
    expect(longer.outerRadius).toBeGreaterThan(shorter.outerRadius);
    expect(longer.source).toBe("saved-dimensions");
    expect(toPipelineDisplayGeometry(null).source).toBe("generic-schematic");
  });

  it("handles missing dimensions without inventing saved values", () => {
    const incomplete = {
      ...asset(firstAssetId, "North flowline"),
      specifications: {
        designPressureBarg: 250,
        designTemperatureC: 90,
        waterDepthM: 1200,
      },
    } as unknown as EngineeringAsset;
    renderExplorer([incomplete]);

    expect(screen.getByText(/Length or outer diameter is unavailable/)).toBeInTheDocument();
    expect(screen.getAllByText("Not recorded")).toHaveLength(3);
  });

  it("switches between cross-section and hydrate illustration modes with explicit labels", () => {
    renderExplorer([asset(firstAssetId, "North flowline")]);
    fireEvent.click(screen.getByRole("button", { name: "Cross section" }));
    expect(screen.getByText(/Schematic cutaway only/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Hydrate illustration" }));
    expect(
      screen.getByText("Illustrative visualization: not a calculated prediction."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Severe restriction" }));
    expect(screen.getByRole("button", { name: "Severe restriction" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("resets illustration state when switching assets", () => {
    renderExplorer();
    fireEvent.click(screen.getByRole("button", { name: "Hydrate illustration" }));
    fireEvent.click(screen.getByRole("button", { name: "Severe restriction" }));
    fireEvent.change(screen.getByLabelText("Workspace pipeline asset"), {
      target: { value: secondAssetId },
    });

    expect(screen.getByRole("button", { name: "External view" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.queryByText("Illustrative visualization: not a calculated prediction."),
    ).not.toBeInTheDocument();
  });

  it("supports keyboard-accessible section inspection", () => {
    const { container } = renderExplorer([asset(firstAssetId, "North flowline")]);
    fireEvent.click(screen.getByRole("button", { name: "Section 4" }));
    expect(container.querySelector('[aria-live="polite"]')).toHaveTextContent(
      "Selected display section 4 of 6",
    );
    expect(screen.getByRole("button", { name: "Section 4" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText(/not persisted pipeline segments/)).toBeInTheDocument();
  });

  it("paginates through only the active workspace API path", async () => {
    vi.mocked(workspaceRequest).mockResolvedValue({
      items: [asset(cursor, "Next flowline")],
      nextCursor: null,
    });
    renderExplorer([asset(firstAssetId, "North flowline")], cursor);

    fireEvent.click(screen.getByRole("button", { name: "Load more workspace assets" }));

    await waitFor(() =>
      expect(screen.getByText("NEXT-FLOWLINE · Next flowline")).toBeInTheDocument(),
    );
    expect(workspaceRequest).toHaveBeenCalledWith(
      `/organisations/${organisationId}/assets?limit=50&after=${cursor}`,
      expect.anything(),
    );
  });

  it("does not expose a foreign workspace asset returned on a later page", async () => {
    vi.mocked(workspaceRequest).mockResolvedValue({
      items: [asset(cursor, "Foreign next page", "00000000-0000-4000-8000-000000000009")],
      nextCursor: null,
    });
    renderExplorer([asset(firstAssetId, "North flowline")], cursor);

    fireEvent.click(screen.getByRole("button", { name: "Load more workspace assets" }));

    await waitFor(() => expect(workspaceRequest).toHaveBeenCalledOnce());
    expect(screen.queryByText("Foreign next page")).not.toBeInTheDocument();
  });

  it("shows no additional asset data when the workspace API denies a request", async () => {
    vi.mocked(workspaceRequest).mockRejectedValue(
      new Error("This record is unavailable or you do not have access to it."),
    );
    renderExplorer([asset(firstAssetId, "North flowline")], cursor);

    fireEvent.click(screen.getByRole("button", { name: "Load more workspace assets" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/do not have access/);
    expect(screen.queryByText("NEXT-FLOWLINE")).not.toBeInTheDocument();
  });

  it("falls back to the accessible schematic when WebGL is unavailable", async () => {
    renderExplorer([asset(firstAssetId, "North flowline")]);
    expect(await screen.findByText("3D view unavailable")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Display geometry is not to scale/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset camera" })).toBeEnabled();
  });

  it("offers four unquantified hydrate illustration stages with compact responsive controls", () => {
    const { container } = renderExplorer([asset(firstAssetId, "North flowline")]);
    fireEvent.click(screen.getByRole("button", { name: "Hydrate illustration" }));

    for (const name of [
      "No deposit",
      "Early deposition",
      "Progressive buildup",
      "Severe restriction",
    ]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(
      screen.getByText("Illustrative visualization: not a calculated prediction."),
    ).toBeInTheDocument();
    const stageControls = container.querySelector('[aria-label="Illustration stage"]');
    expect(stageControls).toHaveClass("grid-cols-2", "xl:grid-cols-4");
    expect(stageControls).not.toHaveClass("sm:grid-cols-4");
    const progressiveButton = screen.getByRole("button", { name: "Progressive buildup" });
    expect(progressiveButton.querySelector(".xl\\:hidden")).toHaveTextContent("Progressive");
    expect(progressiveButton.querySelector(".xl\\:inline")).toHaveTextContent(
      "Progressive buildup",
    );
    expect(screen.getByRole("button", { name: "Hydrate illustration" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("keeps the mode controls compact and the mobile viewport shorter than desktop", () => {
    const { container } = renderExplorer([asset(firstAssetId, "North flowline")]);
    expect(container.querySelector('[aria-label="Display mode"]')).toHaveClass("grid-cols-3");
    expect(container.querySelector(".h-\\[220px\\]")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset camera" })).toBeEnabled();
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { EngineeringAsset, EngineeringProject } from "@faip/contracts";
import { ProjectAssetsSection } from "@/components/app/ProjectAssetsSection";
import { AssetCreateContext } from "@/components/app/AssetCreateContext";
import { workspaceRequest } from "@/lib/workspace-client";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    search,
    children,
    ...props
  }: {
    to: string;
    params?: Record<string, string>;
    search?: Record<string, string | boolean | undefined>;
    children: ReactNode;
  }) => {
    const path = Object.entries(params ?? {}).reduce(
      (current, [key, value]) => current.replace(`$${key}`, value),
      to,
    );
    const query = new URLSearchParams();
    Object.entries(search ?? {}).forEach(([key, value]) => {
      if (value !== undefined) query.set(key, String(value));
    });
    return (
      <a href={`${path}${query.size ? `?${query.toString()}` : ""}`} {...props}>
        {children}
      </a>
    );
  },
}));
vi.mock("@/lib/workspace-client", () => ({ workspaceRequest: vi.fn() }));

const organisationId = "00000000-0000-4000-8000-000000000001";
const project: EngineeringProject = {
  id: "00000000-0000-4000-8000-000000000002",
  organisationId,
  name: "Subsea development",
  description: "Pipeline installation scope",
  status: "active",
  version: 2,
  createdAt: "2026-11-05T00:00:00.000Z",
  updatedAt: "2026-11-06T00:00:00.000Z",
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
  status: "active",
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
  vi.clearAllMocks();
});

describe("project-associated assets", () => {
  it("shows persisted assets and keeps their project context in navigation", () => {
    render(
      <ProjectAssetsSection
        organisationId={organisationId}
        project={project}
        initialPage={{ items: [asset], nextCursor: null }}
        projects={{ items: [project], nextCursor: null }}
        canWrite
      />,
    );

    expect(screen.getByRole("heading", { name: "Associated pipeline assets" })).toBeInTheDocument();
    expect(screen.getByText("FL-001")).toBeInTheDocument();
    expect(screen.getByText("North production flowline")).toBeInTheDocument();
    expect(screen.getByText("flowline")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /FL-001/ })).toHaveAttribute(
      "href",
      expect.stringContaining(`id=${asset.id}&projectId=${project.id}`),
    );
  });

  it("provides add-asset action only to workspace writers and keeps it scoped to the project", () => {
    const openAssetCreate = vi.fn();
    const { rerender } = render(
      <AssetCreateContext.Provider value={{ openAssetCreate }}>
        <ProjectAssetsSection
          organisationId={organisationId}
          project={project}
          initialPage={{ items: [], nextCursor: null }}
          projects={{ items: [project], nextCursor: null }}
          canWrite
        />
      </AssetCreateContext.Provider>,
    );
    expect(screen.getByText("No pipeline assets linked yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Add pipeline asset/ }));
    expect(openAssetCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        projects: { items: [project], nextCursor: null },
        selectedProject: project,
      }),
    );

    rerender(
      <AssetCreateContext.Provider value={{ openAssetCreate }}>
        <ProjectAssetsSection
          organisationId={organisationId}
          project={project}
          initialPage={{ items: [], nextCursor: null }}
          projects={{ items: [project], nextCursor: null }}
          canWrite={false}
        />
      </AssetCreateContext.Provider>,
    );
    expect(screen.queryByRole("button", { name: /Add pipeline asset/ })).not.toBeInTheDocument();
    expect(
      screen.getByText("Pipeline assets associated with this project will appear here."),
    ).toBeInTheDocument();
  });

  it("loads only the next page for the selected project", async () => {
    const nextAsset = {
      ...asset,
      id: "00000000-0000-4000-8000-000000000004",
      identifier: "FL-002",
    };
    vi.mocked(workspaceRequest).mockResolvedValue({ items: [nextAsset], nextCursor: null });
    render(
      <ProjectAssetsSection
        organisationId={organisationId}
        project={project}
        initialPage={{ items: [asset], nextCursor: asset.id }}
        projects={{ items: [project], nextCursor: null }}
        canWrite={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Load more project assets" }));
    await waitFor(() => expect(screen.getByText("FL-002")).toBeInTheDocument());
    expect(workspaceRequest).toHaveBeenCalledWith(
      expect.stringContaining(`projectId=${project.id}`),
      expect.anything(),
    );
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { WorkspaceNavigation } from "@/components/app/WorkspaceNavigation";
import { EngineeringOverview } from "@/components/app/EngineeringOverview";
import { EngineeringPageMain } from "@/components/app/Engineering";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    search,
    activeOptions,
    activeProps,
    children,
    ...props
  }: {
    to: string;
    params?: unknown;
    search?: unknown;
    activeOptions?: unknown;
    activeProps?: unknown;
    children: ReactNode;
  }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
afterEach(cleanup);
const id = "00000000-0000-4000-8000-000000000001";
describe("engineering dashboard", () => {
  it("keeps company administration out of personal navigation", () => {
    render(
      <WorkspaceNavigation
        organisationId={id}
        personal
        permissions={["team.read", "organisation.manage", "engineering.read"]}
      />,
    );
    expect(screen.queryByRole("link", { name: "Team" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Organisation settings" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "New Prediction" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByRole("link", { name: "Projects" })).toBeInTheDocument();
  });
  it("shows company controls only with their permissions", () => {
    const { rerender } = render(
      <WorkspaceNavigation
        organisationId={id}
        personal={false}
        permissions={["engineering.read"]}
      />,
    );
    expect(screen.queryByRole("link", { name: "Team" })).not.toBeInTheDocument();
    rerender(
      <WorkspaceNavigation
        organisationId={id}
        personal={false}
        permissions={["team.read", "organisation.manage"]}
      />,
    );
    expect(screen.getByRole("link", { name: "Team" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Organisation settings" })).toBeInTheDocument();
  });
  it("shows Assessments only when the workspace grants engineering read access", () => {
    const { rerender } = render(
      <WorkspaceNavigation organisationId={id} personal permissions={[]} />,
    );
    expect(screen.queryByRole("link", { name: "Assessments" })).not.toBeInTheDocument();
    rerender(
      <WorkspaceNavigation organisationId={id} personal permissions={["engineering.read"]} />,
    );
    expect(screen.getByRole("link", { name: "Assessments" })).toHaveAttribute(
      "href",
      "/app/workspaces/$organisationId/assessments",
    );
  });
  it("opens and closes an accessible mobile navigation drawer", () => {
    render(<WorkspaceNavigation organisationId={id} personal permissions={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Navigation" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("renders honest empty states and permission-aware creation", () => {
    const data = { projects: { count: 0, recent: [] }, assets: { count: 0, recent: [] } };
    render(
      <EngineeringOverview
        organisationId={id}
        personal
        canCreateProject={false}
        canCreateAsset={false}
        profileComplete
        data={data}
      />,
    );
    expect(screen.getByText("No projects yet")).toBeInTheDocument();
    expect(screen.getByText("No pipeline assets yet")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "New project" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "New asset" })).not.toBeInTheDocument();
  });
  it("shows the server's full counts, independent of the recent record limit", () => {
    render(
      <EngineeringOverview
        organisationId={id}
        personal
        canCreateProject
        canCreateAsset
        profileComplete
        data={{ projects: { count: 108, recent: [] }, assets: { count: 213, recent: [] } }}
      />,
    );
    expect(screen.getByText("108")).toBeInTheDocument();
    expect(screen.getByText("213")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New project" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New asset" })).toHaveAttribute(
      "href",
      "/app/workspaces/$organisationId/assets",
    );
  });

  it("personalizes the welcome with the current user's preferred name", () => {
    render(
      <EngineeringOverview
        organisationId={id}
        personal
        canCreateProject
        canCreateAsset
        displayName="Dr. Amina Nwosu"
        profileComplete
        data={{ projects: { count: 0, recent: [] }, assets: { count: 0, recent: [] } }}
      />,
    );
    expect(screen.getByText(/Welcome, Amina/)).toBeInTheDocument();
  });

  it("uses a safe overview heading when the authenticated profile name is missing", () => {
    render(
      <EngineeringOverview
        organisationId={id}
        personal
        canCreateProject
        canCreateAsset
        displayName="   "
        profileComplete
        data={{ projects: { count: 0, recent: [] }, assets: { count: 0, recent: [] } }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Engineering overview" })).toBeInTheDocument();
  });

  it("makes prediction preparation prominent and reports actual assessment snapshots", () => {
    render(
      <EngineeringOverview
        organisationId={id}
        personal
        canCreateProject
        canCreateAsset
        profileComplete
        data={{
          projects: { count: 5, recent: [] },
          assets: { count: 8, recent: [] },
          assessments: { count: 17, recent: [] },
        }}
      />,
    );
    expect(screen.getByRole("link", { name: "New Prediction" })).toHaveAttribute(
      "href",
      "/app/workspaces/$organisationId/assessments",
    );
    expect(screen.getByText("17")).toBeInTheDocument();
    expect(
      screen.getByText("Saved input snapshots, not completed predictions"),
    ).toBeInTheDocument();
    expect(screen.queryByText(id)).not.toBeInTheDocument();
  });
  it("does not invent an assessment count when the response omits it", () => {
    render(
      <EngineeringOverview
        organisationId={id}
        personal
        canCreateProject={false}
        canCreateAsset={false}
        profileComplete
        data={{ projects: { count: 0, recent: [] }, assets: { count: 0, recent: [] } }}
      />,
    );
    expect(screen.getByText("Assessment count unavailable")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "New Prediction" })).not.toBeInTheDocument();
  });
  it("keeps optional professional details from blocking engineering access", () => {
    render(
      <EngineeringOverview
        organisationId={id}
        personal
        canCreateProject
        canCreateAsset
        profileComplete={false}
        data={{ projects: { count: 0, recent: [] }, assets: { count: 0, recent: [] } }}
      />,
    );
    expect(screen.getByRole("link", { name: "Complete profile" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New Prediction" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Create a project first/ })).toBeInTheDocument();
  });
  it("keeps write actions out of read-only navigation while retaining available records", () => {
    const { rerender } = render(
      <WorkspaceNavigation organisationId={id} personal permissions={["engineering.read"]} />,
    );
    expect(screen.queryByRole("link", { name: "New Prediction" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Reports" })).toBeInTheDocument();
    rerender(
      <WorkspaceNavigation
        organisationId={id}
        personal
        permissions={["engineering.read", "engineering.write"]}
      />,
    );
    expect(screen.getByRole("link", { name: "New Prediction" })).toHaveAttribute(
      "href",
      "/app/workspaces/$organisationId/assessments",
    );
    expect(screen.queryByRole("link", { name: /Administration/ })).not.toBeInTheDocument();
  });

  it("keeps one main landmark when the app shell and workspace content are composed", () => {
    render(
      <div className="engineering-app-outlet">
        <EngineeringPageMain>
          <h1>Workspace profile</h1>
        </EngineeringPageMain>
      </div>,
    );
    expect(screen.getAllByRole("main")).toHaveLength(1);
  });
});

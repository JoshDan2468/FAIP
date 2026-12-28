import { useEffect } from "react";
import { rememberWorkspace } from "@/lib/workspace-preference";
import { Route as AppRoute } from "./app";
import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { getServerWorkspace, getServerOrganisations } from "@/lib/workspaces";
import { getServerWorkspaceBillingSummary } from "@/lib/billing";
import { WorkspaceNavigation } from "@/components/app/WorkspaceNavigation";
import { EngineeringPageMain } from "@/components/app/Engineering";
import { ProjectCreateProvider } from "@/components/app/ProjectCreateProvider";
import { AssetCreateProvider } from "@/components/app/AssetCreateProvider";
export const Route = createFileRoute("/app/workspaces/$organisationId")({
  loader: async ({ params }) => {
    const [workspace, organisations, billing] = await Promise.all([
      getServerWorkspace({ data: { organisationId: params.organisationId } }),
      getServerOrganisations(),
      getServerWorkspaceBillingSummary({ data: { organisationId: params.organisationId } }).catch(
        () => null,
      ),
    ]);
    return { workspace, organisations, billing };
  },
  component: WorkspaceLayout,
  pendingComponent: () => (
    <main role="status" className="p-8">
      Loading workspace…
    </main>
  ),
  errorComponent: () => (
    <EngineeringPageMain className="m-8 rounded-xl border border-border bg-background p-6">
      <div role="alert">
        <h1 className="font-semibold">Workspace unavailable</h1>
        <p className="mt-2 text-sm">
          Your access may have changed, or the service may be unavailable.
        </p>
        <Link to="/app" className="mt-4 inline-block text-primary">
          Return to your workspaces
        </Link>
      </div>
    </EngineeringPageMain>
  ),
});
function WorkspaceLayout() {
  const { workspace, organisations, billing } = Route.useLoaderData();
  const org = workspace.organisation;
  const { user } = AppRoute.useRouteContext();
  useEffect(() => {
    rememberWorkspace(user.id, org.id);
  }, [user.id, org.id]);
  const switching = useRouterState({
    select: (state) =>
      state.status === "pending" &&
      state.location.pathname.startsWith("/app/workspaces/") &&
      !state.location.pathname.startsWith("/app/workspaces/" + org.id),
  });
  const completedResults = useRouterState({
    select: (state) => state.location.pathname.startsWith(`/app/workspaces/${org.id}/results/`),
  });
  if (switching)
    return (
      <main role="status" className="p-8">
        Opening workspace…
      </main>
    );
  return (
    <div className="engineering-workspace">
      <WorkspaceNavigation
        organisationId={org.id}
        workspaceName={org.name}
        personal={org.workspaceKind === "personal"}
        permissions={workspace.permissions}
        organisations={organisations.items}
        billing={billing}
      />
      <div className="engineering-content">
        <AssetCreateProvider organisationId={org.id}>
          <ProjectCreateProvider organisationId={org.id}>
            <EngineeringPageMain
              className={`engineering-main${completedResults ? " is-results" : ""}`}
            >
              <Outlet />
            </EngineeringPageMain>
          </ProjectCreateProvider>
        </AssetCreateProvider>
      </div>
    </div>
  );
}

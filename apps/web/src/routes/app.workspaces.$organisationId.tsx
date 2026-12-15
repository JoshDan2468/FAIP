import { useEffect } from "react";
import { rememberWorkspace } from "@/lib/workspace-preference";
import { Route as AppRoute } from "./app";
import { createFileRoute, Link, Outlet, useRouter, useRouterState } from "@tanstack/react-router";
import { getServerWorkspace, getServerOrganisations } from "@/lib/workspaces";
import { WorkspaceNavigation } from "@/components/app/WorkspaceNavigation";
import { EngineeringPageMain } from "@/components/app/Engineering";
export const Route = createFileRoute("/app/workspaces/$organisationId")({
  loader: async ({ params }) => {
    const [workspace, organisations] = await Promise.all([
      getServerWorkspace({ data: { organisationId: params.organisationId } }),
      getServerOrganisations(),
    ]);
    return { workspace, organisations };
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
  const { workspace, organisations } = Route.useLoaderData();
  const router = useRouter();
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
        personal={org.workspaceKind === "personal"}
        permissions={workspace.permissions}
      />
      <div className="engineering-content">
        {!completedResults && (
          <header className="engineering-workspace-header">
            <div>
              <Link to="/app" search={{ choose: true }} className="engineering-breadcrumb">
                Workspaces
              </Link>
              <h1>{org.name}</h1>
              <p>
                {org.workspaceKind === "personal" ? "Personal workspace" : "Company workspace"}{" "}
                <span aria-hidden="true">·</span>{" "}
                {workspace.membership.role === "admin"
                  ? "Administrator"
                  : workspace.membership.role}
              </p>
            </div>
            <div className="engineering-switcher">
              <label htmlFor="workspace-switch">Active workspace</label>
              <select
                id="workspace-switch"
                value={org.id}
                onChange={async (event) => {
                  const id = event.target.value;
                  router.options.context.queryClient.clear();
                  await router.navigate({
                    to: "/app/workspaces/$organisationId",
                    params: { organisationId: id },
                  });
                }}
              >
                {!organisations.items.some((item) => item.id === org.id) && (
                  <option value={org.id}>{org.name}</option>
                )}
                {organisations.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <Link
                to="/app"
                search={{ choose: true }}
                className="mt-2 inline-block text-xs underline"
              >
                All workspaces
              </Link>
              <Link to="/app/organisations/new" className="mt-2 block text-sm underline">
                Create company workspace
              </Link>
            </div>
          </header>
        )}
        <EngineeringPageMain className="engineering-main">
          <Outlet />
        </EngineeringPageMain>
      </div>
    </div>
  );
}

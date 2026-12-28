import { createFileRoute, useRouter } from "@tanstack/react-router";
import { getEngineeringOverview } from "@/lib/engineering-overview";
import { EngineeringOverview } from "@/components/app/EngineeringOverview";
import { Route as WorkspaceRoute } from "./app.workspaces.$organisationId";
import { Route as AppRoute } from "./app";
export const Route = createFileRoute("/app/workspaces/$organisationId/")({
  loader: async ({ params }) => {
    const input = { data: { organisationId: params.organisationId } };
    const data = await getEngineeringOverview(input);
    return { data };
  },
  pendingComponent: () => (
    <p role="status" className="py-8 text-sm text-muted-foreground">
      Reading engineering overview…
    </p>
  ),
  errorComponent: OverviewError,
  component: WorkspaceOverview,
});
function WorkspaceOverview() {
  const { workspace, billing } = WorkspaceRoute.useLoaderData();
  const { user } = AppRoute.useRouteContext();
  const { data } = Route.useLoaderData();
  return (
    <EngineeringOverview
      organisationId={workspace.organisation.id}
      personal={workspace.organisation.workspaceKind === "personal"}
      canCreateProject={
        workspace.permissions.includes("engineering.write") &&
        workspace.permissions.includes("engineering.read")
      }
      canCreateAsset={
        workspace.permissions.includes("engineering.write") &&
        workspace.permissions.includes("engineering.read")
      }
      displayName={user.displayName}
      profileComplete={user.registration.profileComplete ?? !user.registration.required}
      data={data}
      billing={billing}
    />
  );
}

function OverviewError() {
  const router = useRouter();
  return (
    <div role="alert" className="engineering-panel">
      <h2 className="text-lg font-semibold">Engineering overview unavailable</h2>
      <p className="my-4 text-sm text-muted-foreground">
        Unable to read this workspace's records. Please try again.
      </p>
      <button type="button" className="engineering-action" onClick={() => void router.invalidate()}>
        Try again
      </button>
    </div>
  );
}

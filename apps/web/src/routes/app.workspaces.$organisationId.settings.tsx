import { createFileRoute, useRouter } from "@tanstack/react-router";
import { workspaceSchema } from "@faip/contracts";
import { Route as WorkspaceRoute } from "./app.workspaces.$organisationId";
import { OrganisationForm } from "@/components/app/OrganisationForm";
import { workspaceRequest } from "@/lib/workspace-client";
export const Route = createFileRoute("/app/workspaces/$organisationId/settings")({
  component: OrganisationSettings,
});
function OrganisationSettings() {
  const { workspace } = WorkspaceRoute.useLoaderData(),
    router = useRouter();
  return workspace.permissions.includes("organisation.manage") ? (
    <>
      <h2 className="mb-6 text-lg font-semibold">Organisation settings</h2>
      <OrganisationForm
        key={workspace.organisation.version}
        workspace={workspace}
        onSave={async (input) => {
          await workspaceRequest(
            `/organisations/${workspace.organisation.id}`,
            workspaceSchema,
            "PATCH",
            input,
          );
          await router.invalidate();
        }}
      />
    </>
  ) : (
    <p role="alert">Only owners and administrators can change organisation settings.</p>
  );
}

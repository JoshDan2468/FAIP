import { createFileRoute } from "@tanstack/react-router";
import { EngineeringError } from "@/components/app/Engineering";
import { PipelineAssetExplorer } from "@/components/app/PipelineAssetExplorer";
import { getAssets } from "@/lib/engineering";
import { Route as WorkspaceRoute } from "./app.workspaces.$organisationId";

export const Route = createFileRoute("/app/workspaces/$organisationId/explorer")({
  loader: ({ params }) => getAssets({ data: { organisationId: params.organisationId } }),
  staleTime: 0,
  gcTime: 0,
  head: () => ({ meta: [{ title: "3D Asset Explorer — FAIP" }] }),
  pendingComponent: () => (
    <p role="status" className="py-8 text-sm text-muted-foreground">
      Loading workspace pipeline assets…
    </p>
  ),
  errorComponent: EngineeringError,
  component: Explorer,
});

function Explorer() {
  const { page, projects } = Route.useLoaderData();
  const { organisationId } = Route.useParams();
  const { workspace } = WorkspaceRoute.useLoaderData();

  return (
    <PipelineAssetExplorer
      organisationId={workspace.organisation.id}
      initialPage={page}
      projectNames={new Map(projects.items.map((project) => [project.id, project.name]))}
      key={organisationId}
    />
  );
}

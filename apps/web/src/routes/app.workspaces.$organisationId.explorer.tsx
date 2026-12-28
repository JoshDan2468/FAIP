import { createFileRoute } from "@tanstack/react-router";
import { EngineeringError } from "@/components/app/Engineering";
import { PipelineAssetExplorer } from "@/components/app/PipelineAssetExplorer";
import { engineeringSearchSchema, getAssets } from "@/lib/engineering";
import { Route as WorkspaceRoute } from "./app.workspaces.$organisationId";

export const Route = createFileRoute("/app/workspaces/$organisationId/explorer")({
  validateSearch: engineeringSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ params, deps }) =>
    getAssets({ data: { organisationId: params.organisationId, ...deps } }),
  staleTime: 0,
  gcTime: 0,
  head: () => ({ meta: [{ title: "3D Asset Explorer: FAIP" }] }),
  pendingComponent: () => (
    <p role="status" className="py-8 text-sm text-muted-foreground">
      Loading workspace pipeline assets…
    </p>
  ),
  errorComponent: EngineeringError,
  component: Explorer,
});

function Explorer() {
  const { page, record, projects, selectedProject } = Route.useLoaderData();
  const { organisationId } = Route.useParams();
  const search = Route.useSearch();
  const { workspace } = WorkspaceRoute.useLoaderData();

  return (
    <PipelineAssetExplorer
      organisationId={workspace.organisation.id}
      initialPage={page}
      initialRecord={record}
      initialAssetId={search.id}
      projectNames={
        new Map([
          ...projects.items.map((project) => [project.id, project.name] as const),
          ...(selectedProject ? [[selectedProject.id, selectedProject.name] as const] : []),
        ])
      }
      key={organisationId + ":" + (search.id ?? "")}
    />
  );
}

import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Route as WorkspaceRoute } from "./app.workspaces.$organisationId";
import { OrganisationTeam } from "@/components/app/OrganisationTeam";
export const Route = createFileRoute("/app/workspaces/$organisationId/team")({
  component: TeamPage,
});
function TeamPage() {
  const { workspace } = WorkspaceRoute.useLoaderData(),
    router = useRouter();
  return (
    <OrganisationTeam
      workspace={workspace}
      onRefresh={async () => {
        await router.invalidate();
      }}
      onLeave={async () => {
        router.options.context.queryClient.clear();
        await router.navigate({ to: "/app" });
      }}
    />
  );
}

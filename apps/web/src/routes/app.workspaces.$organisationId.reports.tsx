import { createFileRoute } from "@tanstack/react-router";
import { EngineeringReports } from "@/components/app/EngineeringReports";
import { Route as WorkspaceRoute } from "./app.workspaces.$organisationId";

export const Route = createFileRoute("/app/workspaces/$organisationId/reports")({
  head: () => ({ meta: [{ title: "Reports & Exports — FAIP" }] }),
  component: Reports,
});

function Reports() {
  const { organisationId } = Route.useParams();
  const { workspace } = WorkspaceRoute.useLoaderData();
  return (
    <EngineeringReports
      key={organisationId}
      organisationId={organisationId}
      workspace={workspace}
    />
  );
}

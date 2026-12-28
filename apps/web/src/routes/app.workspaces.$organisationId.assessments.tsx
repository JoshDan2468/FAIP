import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { NewPredictionEntry } from "@/components/app/NewPredictionEntry";
import { PredictionRegister } from "@/components/app/PredictionRegister";
import { Route as WorkspaceRoute } from "./app.workspaces.$organisationId";
const searchSchema = z.object({
  new: z.boolean().optional(),
  mode: z.enum(["project"]).optional(),
  projectId: z.string().uuid().optional(),
  assetId: z.string().uuid().optional(),
  scenarioId: z.string().uuid().optional(),
});
export const Route = createFileRoute("/app/workspaces/$organisationId/assessments")({
  validateSearch: searchSchema,
  head: () => ({ meta: [{ title: "Predictions: FAIP" }] }),
  component: Assessments,
});
function Assessments() {
  const { organisationId } = Route.useParams();
  const search = Route.useSearch();
  const { workspace, organisations } = WorkspaceRoute.useLoaderData();
  if (!search.new && !search.mode && !search.projectId && !search.assetId && !search.scenarioId) {
    return <PredictionRegister organisationId={organisationId} />;
  }
  return (
    <NewPredictionEntry
      key={`${organisationId}:${search.mode ?? ""}:${search.projectId ?? ""}:${search.assetId ?? ""}:${search.scenarioId ?? ""}`}
      organisationId={organisationId}
      workspace={workspace}
      workspaces={organisations.items}
      initialMode={search.mode}
      initialSelection={{
        ...(search.projectId ? { projectId: search.projectId } : {}),
        ...(search.assetId ? { assetId: search.assetId } : {}),
        ...(search.scenarioId ? { scenarioId: search.scenarioId } : {}),
      }}
    />
  );
}

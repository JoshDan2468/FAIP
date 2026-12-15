import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { getCompletedAnalysis } from "@/lib/assessment-results";
import { CompletedAnalysisPage } from "@/components/app/CompletedAnalysisPage";

export const Route = createFileRoute("/app/workspaces/$organisationId/results/$assessmentId")({
  loader: ({ params }) => getCompletedAnalysis({ data: params }),
  staleTime: 0,
  gcTime: 0,
  head: () => ({ meta: [{ title: "Hydrate Risk Analysis — FAIP" }] }),
  pendingComponent: () => (
    <p role="status" className="p-8 text-sm text-muted-foreground">
      Opening saved analysis…
    </p>
  ),
  errorComponent: ResultsError,
  component: ResultsPage,
});
function ResultsPage() {
  const data = Route.useLoaderData();
  return <CompletedAnalysisPage {...data} />;
}
function ResultsError() {
  const router = useRouter();
  const { organisationId } = Route.useParams();
  return (
    <section role="alert" className="engineering-panel">
      <h1 className="text-xl font-semibold">Analysis unavailable</h1>
      <p className="my-4 text-sm text-muted-foreground">
        This completed analysis or its associated asset is unavailable, or your access has changed.
      </p>
      <div className="flex flex-wrap gap-4">
        <button
          className="engineering-action"
          type="button"
          onClick={() => void router.invalidate()}
        >
          Try again
        </button>
        <Link
          to="/app/workspaces/$organisationId/assessments"
          params={{ organisationId }}
          className="self-center text-sm underline"
        >
          Return to analysis history
        </Link>
      </div>
    </section>
  );
}

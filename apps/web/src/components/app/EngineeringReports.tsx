import { useEffect, useState } from "react";
import { AlertCircle, Download, FileClock, FileText, RotateCcw, ShieldAlert } from "lucide-react";
import {
  assessmentListSchema,
  assessmentSchema,
  pipelineAssetSchema,
  projectSchema,
  type AssessmentSummary,
  type EngineeringAsset,
  type EngineeringProject,
  type Workspace,
} from "@faip/contracts";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import { EngineeringEmpty, EngineeringHeader } from "@/components/app/Engineering";
import { dateTime } from "@/lib/engineering";
import { WorkspaceError, workspaceRequest } from "@/lib/workspace-client";
import { downloadAssessmentReviewPdf } from "@/lib/assessment-review-pdf";
import { feedback } from "@/lib/feedback";

const PAGE_SIZE = 25;

function readableStatus(status: AssessmentSummary["status"]) {
  return status.replaceAll("_", " ");
}

function requestError(error: unknown, fallback: string) {
  return error instanceof WorkspaceError ? error.message : fallback;
}

export function EngineeringReports({
  organisationId,
  workspace,
}: {
  organisationId: string;
  workspace: Workspace;
}) {
  const canRead = workspace.permissions.includes("engineering.read");
  const [items, setItems] = useState<AssessmentSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState("");
  const [exportError, setExportError] = useState("");
  const [exportingId, setExportingId] = useState("");

  useEffect(() => {
    let active = true;
    setItems([]);
    setNextCursor(null);
    setError("");
    if (!canRead) {
      setLoading(false);
      return () => {
        active = false;
      };
    }
    setLoading(true);
    void workspaceRequest(
      `/organisations/${organisationId}/assessments?limit=${PAGE_SIZE}`,
      assessmentListSchema,
    )
      .then((page) => {
        if (!active) return;
        setItems(page.items.filter((item) => item.organisationId === organisationId));
        setNextCursor(page.nextCursor);
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(requestError(cause, "Saved assessment records are temporarily unavailable."));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [organisationId, canRead, retry]);

  async function loadOlder() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError("");
    try {
      const page = await workspaceRequest(
        `/organisations/${organisationId}/assessments?limit=${PAGE_SIZE}&after=${encodeURIComponent(nextCursor)}`,
        assessmentListSchema,
      );
      setItems((current) => {
        const existing = new Set(current.map((item) => item.id));
        return [
          ...current,
          ...page.items.filter(
            (item) => item.organisationId === organisationId && !existing.has(item.id),
          ),
        ];
      });
      setNextCursor(page.nextCursor);
    } catch (cause) {
      setError(requestError(cause, "Unable to load older assessment records."));
    } finally {
      setLoadingMore(false);
    }
  }

  async function exportReview(summary: AssessmentSummary) {
    if (!canRead || exportingId) return;
    setExportingId(summary.id);
    setExportError("");
    try {
      const assessment = await workspaceRequest(
        `/organisations/${organisationId}/assessments/${summary.id}`,
        assessmentSchema,
      );
      if (
        assessment.id !== summary.id ||
        assessment.organisationId !== organisationId ||
        assessment.inputSnapshotSha256 !== summary.inputSnapshotSha256
      ) {
        throw new Error("The saved assessment changed or belongs to another workspace.");
      }

      const [projectResult, assetResult] = await Promise.allSettled([
        workspaceRequest<EngineeringProject>(
          `/organisations/${organisationId}/projects/${assessment.projectId}`,
          projectSchema,
        ),
        workspaceRequest<EngineeringAsset>(
          `/organisations/${organisationId}/assets/${assessment.assetId}`,
          pipelineAssetSchema,
        ),
      ]);
      const project = projectResult.status === "fulfilled" ? projectResult.value : undefined;
      const asset = assetResult.status === "fulfilled" ? assetResult.value : undefined;
      if (
        project &&
        (project.id !== assessment.projectId || project.organisationId !== organisationId)
      ) {
        throw new Error("The linked project does not match this workspace assessment.");
      }
      if (
        asset &&
        (asset.id !== assessment.assetId ||
          asset.organisationId !== organisationId ||
          asset.projectId !== assessment.projectId)
      ) {
        throw new Error("The linked pipeline asset does not match this workspace assessment.");
      }

      await downloadAssessmentReviewPdf({
        workspace: { id: organisationId, name: workspace.organisation.name },
        assessment,
        project,
        asset: asset ? { id: asset.id, identifier: asset.identifier, name: asset.name } : undefined,
      });
      feedback.success("assessment-review-download", "PDF download started.");
    } catch (cause) {
      setExportError(
        requestError(
          cause,
          "Unable to create the review PDF. Please retry when the service is available.",
        ),
      );
    } finally {
      setExportingId("");
    }
  }

  return (
    <div className="engineering-reports-page flex flex-col gap-6">
      <EngineeringHeader title="Reports" description="Find engineering reports and exports.">
        <Button
          type="button"
          variant="outline"
          onClick={() => setRetry((value) => value + 1)}
          disabled={loading || !canRead}
        >
          <RotateCcw aria-hidden="true" /> Refresh
        </Button>
      </EngineeringHeader>

      <section className="rounded-xl border border-amber-300/60 bg-amber-50/70 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/20 dark:text-amber-100">
        <p className="flex items-center gap-2 font-semibold">
          <ShieldAlert size={17} aria-hidden="true" /> Research engineering reports
        </p>
        <p className="mt-2 max-w-4xl leading-6">
          Completed analyses can export persisted research model results, inputs and illustrative
          pipeline views. Input review PDFs contain only saved inputs and provenance. Neither report
          provides operational recommendations or scientifically validated predictions. Files are
          generated in your browser and are not stored by FAIP.
        </p>
      </section>

      {!canRead && (
        <section role="alert" className="rounded-xl border border-border bg-background p-5">
          <h2 className="font-semibold">Engineering read permission required</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Ask a workspace owner or administrator to grant access to engineering records.
          </p>
        </section>
      )}

      {canRead && loading && (
        <p
          role="status"
          className="rounded-xl border border-border bg-background p-5 text-sm text-muted-foreground"
        >
          Loading saved assessment records…
        </p>
      )}

      {canRead && error && (
        <section role="alert" className="rounded-xl border border-destructive/30 bg-background p-5">
          <div className="flex items-start gap-3">
            <AlertCircle size={18} aria-hidden="true" className="mt-0.5 text-destructive" />
            <div>
              <h2 className="font-semibold">Assessment reports are unavailable</h2>
              <p className="mt-2 text-sm text-muted-foreground">{error}</p>
            </div>
          </div>
        </section>
      )}

      {canRead && !loading && !error && items.length === 0 && (
        <EngineeringEmpty title="No reports yet" icon="reports-page.png" page>
          <span>Reports become available after you prepare or complete an eligible analysis.</span>
          <Button asChild className="mt-4" variant="outline" size="sm">
            <Link
              to="/app/workspaces/$organisationId/assessments"
              params={{ organisationId }}
              search={{}}
            >
              View predictions
            </Link>
          </Button>
        </EngineeringEmpty>
      )}

      {canRead && items.length > 0 && (
        <section aria-labelledby="saved-assessment-reports" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="saved-assessment-reports" className="text-lg font-semibold">
                Saved assessment snapshots
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Newest first · scoped to this workspace · {items.length} loaded
              </p>
            </div>
          </div>

          {exportError && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
            >
              {exportError}
            </p>
          )}

          <ul className="space-y-3">
            {items.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-border bg-background p-4 sm:p-5"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">
                        Scenario revision {item.sourceScenarioRevision}
                      </h3>
                      <span className="rounded-full border border-border px-2.5 py-1 text-xs capitalize text-muted-foreground">
                        {readableStatus(item.status)}
                      </span>
                    </div>
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <FileClock size={15} aria-hidden="true" /> Prepared {dateTime(item.createdAt)}
                    </p>
                    <a
                      href={`/app/workspaces/${organisationId}/assets?id=${item.assetId}&projectId=${item.projectId}&section=scenarios&scenarioId=${item.scenarioId}`}
                      className="inline-flex min-h-9 items-center text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Open source scenario
                    </a>
                  </div>
                  {item.status === "completed" && (
                    <Button asChild className="shrink-0">
                      <a href={`/app/workspaces/${organisationId}/results/${item.id}`}>
                        Open analysis &amp; export report
                      </a>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0"
                    onClick={() => void exportReview(item)}
                    disabled={Boolean(exportingId)}
                  >
                    <Download aria-hidden="true" />
                    {exportingId === item.id ? "Preparing PDF…" : "Download review PDF"}
                  </Button>
                </div>
                <p className="mt-3 flex items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                  <FileText size={14} aria-hidden="true" /> Engineering review only; no prediction
                  result is included.
                </p>
              </li>
            ))}
          </ul>

          {nextCursor && (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                onClick={() => void loadOlder()}
                disabled={loadingMore}
              >
                {loadingMore ? "Loading older records…" : "Load older assessment records"}
              </Button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

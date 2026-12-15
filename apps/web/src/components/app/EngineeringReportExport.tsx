import { useEffect, useRef, useState } from "react";
import { Download, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCompletedAnalysis } from "@/lib/assessment-results";

export function EngineeringReportExport({
  organisationId,
  assessmentId,
}: {
  organisationId: string;
  assessmentId: string;
}) {
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const inProgress = useRef(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function exportReport() {
    if (inProgress.current) return;
    inProgress.current = true;
    const current = new AbortController();
    controller.current = current;
    setState("loading");
    try {
      // Recheck the current session and workspace access before creating a new file.
      // This authenticated read does not invoke model execution.
      const input = await getCompletedAnalysis({ data: { organisationId, assessmentId } });
      if (current.signal.aborted) return;
      const [{ createCompletedAnalysisPdf, completedAnalysisFilename }, capture] =
        await Promise.all([
          import("@/lib/completed-analysis-pdf"),
          import("@/lib/report-visualization-capture"),
        ]);
      const visualizations = await capture
        .captureAnalysisVisualizations(input.asset, current.signal)
        .catch(() => ({}));
      if (current.signal.aborted) return;
      const bytes = await createCompletedAnalysisPdf({ ...input, visualizations });
      if (current.signal.aborted) return;
      const url = URL.createObjectURL(
        new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" }),
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = completedAnalysisFilename(input);
      document.body.append(anchor);
      try {
        anchor.click();
      } finally {
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
      setState("success");
    } catch {
      if (!current.signal.aborted) setState("error");
    } finally {
      inProgress.current = false;
    }
  }

  return (
    <div className="analysis-report-export flex max-w-xs flex-col items-start gap-1.5 sm:items-end">
      <Button
        type="button"
        onClick={() => void exportReport()}
        disabled={state === "loading"}
        aria-busy={state === "loading"}
      >
        {state === "loading" ? (
          <LoaderCircle className="animate-spin" aria-hidden="true" />
        ) : (
          <Download aria-hidden="true" />
        )}
        {state === "loading" ? "Preparing report…" : "Export Report"}
      </Button>
      {state === "loading" && (
        <p role="status" className="text-xs text-muted-foreground">
          Preparing saved results and visualization captures…
        </p>
      )}
      {state === "success" && (
        <p role="status" className="text-xs text-muted-foreground">
          Report download started. You can export it again.
        </p>
      )}
      {state === "error" && (
        <p role="alert" className="max-w-xs text-xs text-destructive">
          Unable to export this analysis. Check your workspace access and connection, then retry.
        </p>
      )}
    </div>
  );
}

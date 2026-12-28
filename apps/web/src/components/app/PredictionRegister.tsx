import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { assessmentListSchema, type AssessmentSummary } from "@faip/contracts";
import { Button } from "@/components/ui/button";
import { EngineeringEmpty, EngineeringHeader } from "@/components/app/Engineering";
import { dateTime } from "@/lib/engineering";
import { WorkspaceError, workspaceRequest } from "@/lib/workspace-client";

export function PredictionRegister({ organisationId }: { organisationId: string }) {
  const [items, setItems] = useState<AssessmentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void workspaceRequest(
      `/organisations/${organisationId}/assessments?limit=50`,
      assessmentListSchema,
    )
      .then((page) => {
        if (!active) return;
        setItems(page.items.filter((item) => item.organisationId === organisationId));
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(
          cause instanceof WorkspaceError
            ? cause.message
            : "Saved prediction records are temporarily unavailable.",
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [organisationId, retry]);

  return (
    <div className="engineering-prediction-register">
      <EngineeringHeader
        title="Predictions"
        description="Review your saved predictions and preparation history."
      >
        <Button asChild className="engineering-action-primary">
          <Link
            to="/app/workspaces/$organisationId/assessments"
            params={{ organisationId }}
            search={{ new: true }}
          >
            New prediction
          </Link>
        </Button>
      </EngineeringHeader>

      <section className="engineering-register-panel" aria-labelledby="prediction-register-title">
        {loading ? (
          <p className="engineering-register-loading" role="status">
            Loading prediction records…
          </p>
        ) : error ? (
          <div className="engineering-register-error" role="alert">
            <p>{error}</p>
            <Button variant="outline" onClick={() => setRetry((value) => value + 1)}>
              Try again
            </Button>
          </div>
        ) : items.length ? (
          <>
            <div className="engineering-register-heading">
              <h2 id="prediction-register-title">Saved predictions</h2>
              <span className="engineering-record-count">
                {items.length} {items.length === 1 ? "record" : "records"}
              </span>
            </div>
            <ul className="engineering-project-register-list" aria-label="Saved prediction records">
              {items.map((item) => (
                <li className="engineering-project-register-row" key={item.id}>
                  <img
                    src="/icons/fluent-emoji-3d/prediction-chart.png"
                    alt=""
                    aria-hidden="true"
                    width={42}
                    height={42}
                  />
                  <div className="engineering-record-row-copy">
                    <strong>Prediction {item.id.slice(0, 8)}</strong>
                    <span>Prepared {dateTime(item.createdAt)}</span>
                  </div>
                  <span className="engineering-record-count engineering-status-badge">
                    {item.status.replaceAll("_", " ")}
                  </span>
                  {item.status === "completed" && (
                    <Button asChild variant="outline" size="sm">
                      <Link
                        to="/app/workspaces/$organisationId/results/$assessmentId"
                        params={{ organisationId, assessmentId: item.id }}
                      >
                        View result
                      </Link>
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <div className="engineering-register-heading">
              <h2 id="prediction-register-title">Prediction history</h2>
              <span className="engineering-record-count">0 records</span>
            </div>
            <EngineeringEmpty
              page
              icon="prediction-chart.png"
              title="No completed predictions"
              className="engineering-prediction-empty"
            >
              Your actual model results will appear here once an analysis is authorized and
              completed.
              <div className="mt-5">
                <Button asChild variant="outline">
                  <Link
                    to="/app/workspaces/$organisationId/assessments"
                    params={{ organisationId }}
                    search={{ new: true }}
                  >
                    New prediction
                  </Link>
                </Button>
              </div>
            </EngineeringEmpty>
          </>
        )}
      </section>
    </div>
  );
}

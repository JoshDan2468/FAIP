import { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardCheck, Info } from "lucide-react";
import {
  assessmentListSchema,
  assessmentDemoDiscoverySchema,
  assessmentExecutionResponseSchema,
  assessmentPreparationResponseSchema,
  assessmentSchema,
  hasOrganisationPermission,
  modelInputSpecification,
  type AssessmentSummary,
  type EngineeringAsset,
  type EngineeringProject,
  type OperatingScenario,
  type Workspace,
} from "@faip/contracts";
import { openCompletedAnalysis } from "@/lib/analysis-navigation";
import { fieldLabels } from "./ScenarioInputEditor";
import { Button } from "@/components/ui/button";
import { dateTime } from "@/lib/engineering";
import { WorkspaceError, workspaceRequest } from "@/lib/workspace-client";
import { EngineeringEmpty } from "@/components/app/Engineering";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function messageFor(error: unknown, fallback: string) {
  return error instanceof WorkspaceError ? error.message : fallback;
}

function readableStatus(status: AssessmentSummary["status"]) {
  return status.replaceAll("_", " ");
}

export function PersistentAssessmentHistory({
  organisationId,
  workspace,
  project,
  asset,
  scenario,
}: {
  organisationId: string;
  workspace: Workspace;
  project: EngineeringProject | undefined;
  asset: EngineeringAsset | undefined;
  scenario: OperatingScenario | null;
}) {
  const canPrepare = hasOrganisationPermission(workspace.membership.role, "engineering.write");
  const [items, setItems] = useState<AssessmentSummary[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [selected, setSelected] = useState<ReturnType<typeof assessmentSchema.parse> | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [retry, setRetry] = useState(0);
  const idempotencyKey = useRef<string | null>(null);
  const preparePending = useRef(false);
  const executionPending = useRef(false);
  const activeSelection = useRef("");
  const pendingResults = useRef<string | null>(null);
  const executionKeys = useRef(new Map<string, string>());
  const [executing, setExecuting] = useState(false);
  const [detailRetry, setDetailRetry] = useState(0);
  const [executionError, setExecutionError] = useState("");
  const [pollStopped, setPollStopped] = useState(false);
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const [demo, setDemo] = useState<ReturnType<typeof assessmentDemoDiscoverySchema.parse> | null>(
    null,
  );
  useEffect(() => {
    let active = true;
    setDemo(null);
    executionKeys.current.clear();
    void workspaceRequest(
      `/organisations/${organisationId}/assessment-demo`,
      assessmentDemoDiscoverySchema,
    )
      .then((value) => {
        if (active) setDemo(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [organisationId]);

  useEffect(() => {
    activeSelection.current = `${organisationId}:${selectedId}`;
    setExecuting(false);
    return () => {
      activeSelection.current = "";
      pendingResults.current = null;
    };
  }, [organisationId, selectedId]);
  const readiness = scenario?.readiness;
  const canCreate = Boolean(
    canPrepare &&
    project &&
    asset &&
    scenario &&
    readiness &&
    readiness.missingFields.length === 0 &&
    readiness.invalidFields.length === 0 &&
    readiness.sourceNotesMissing.length === 0,
  );
  const scenarioPath = useMemo(() => {
    if (!scenario || !project || !asset) return "";
    return `/organisations/${organisationId}/projects/${project.id}/assets/${asset.id}/scenarios/${scenario.id}/assessments`;
  }, [organisationId, project, asset, scenario]);

  useEffect(() => {
    idempotencyKey.current = null;
  }, [scenario?.id, scenario?.version]);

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
        setItems(page.items);
        setSelectedId((current) =>
          current && page.items.some((item) => item.id === current)
            ? current
            : (page.items[0]?.id ?? ""),
        );
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        setError(messageFor(caught, "Assessment history is temporarily unavailable."));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [organisationId, retry]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let polls = 0;
    setSelected(null);
    setExecutionError("");
    setPollStopped(false);
    if (!selectedId) {
      setDetailLoading(false);
      return () => {
        active = false;
      };
    }
    setDetailLoading(true);
    async function read() {
      try {
        const record = await workspaceRequest(
          `/organisations/${organisationId}/assessments/${selectedId}`,
          assessmentSchema,
        );
        if (!active) return;
        if (record.organisationId !== organisationId || record.id !== selectedId)
          throw new Error("Assessment scope mismatch");
        setSelected(record);
        setDetailLoading(false);
        const scope = `${organisationId}:${record.id}`;
        if (
          record.status === "completed" &&
          record.modelOutputSnapshot &&
          pendingResults.current === scope &&
          activeSelection.current === scope
        ) {
          pendingResults.current = null;
          openCompletedAnalysis(organisationId, record.id);
          return;
        }
        setItems((previous) =>
          previous.map((item) =>
            item.id === record.id
              ? { ...item, status: record.status, completedAt: record.completedAt }
              : item,
          ),
        );
        if (record.status === "queued" || record.status === "running") {
          if (polls++ < 30) timer = setTimeout(() => void read(), 1000);
          else setPollStopped(true);
        }
      } catch (caught) {
        if (active) {
          setError(messageFor(caught, "This assessment is unavailable. Use Refresh to try again."));
          setDetailLoading(false);
        }
      }
    }
    void read();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [organisationId, selectedId, detailRetry]);
  const baselineMatches = Boolean(
    selected &&
    demo?.available &&
    modelInputSpecification.every(
      (field) => selected.inputSnapshot[field.name] === demo.inputs?.[field.name],
    ),
  );
  const canRun = Boolean(
    canPrepare &&
    workspace.permissions.includes("engineering.read") &&
    demo?.available &&
    baselineMatches &&
    selected?.status === "awaiting_scientific_authorization",
  );
  async function runAnalysis() {
    if (!selected || !canRun || executionPending.current) return;
    executionPending.current = true;
    setExecuting(true);
    setExecutionError("");
    const currentId = selected.id;
    const scope = `${organisationId}:${currentId}`;
    pendingResults.current = scope;
    try {
      let key = executionKeys.current.get(currentId);
      if (!key) {
        key = crypto.randomUUID();
        executionKeys.current.set(currentId, key);
      }
      await workspaceRequest(
        `/organisations/${organisationId}/assessments/${currentId}/execute`,
        assessmentExecutionResponseSchema,
        "POST",
        { idempotencyKey: key },
      );
      if (activeSelection.current === scope) setDetailRetry((n) => n + 1);
    } catch {
      if (activeSelection.current === scope)
        setExecutionError(
          "Analysis could not be started or confirmed. Your saved snapshot is preserved. Refresh its status before retrying.",
        );
    } finally {
      executionPending.current = false;
      if (activeSelection.current === scope) setExecuting(false);
    }
  }

  async function prepareSnapshot() {
    if (!canCreate || !scenarioPath || !scenario || preparePending.current) return;
    preparePending.current = true;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      idempotencyKey.current ??= crypto.randomUUID();
      const result = await workspaceRequest(
        scenarioPath,
        assessmentPreparationResponseSchema,
        "POST",
        {
          expectedScenarioRevision: scenario.version,
          idempotencyKey: idempotencyKey.current,
        },
      );
      setSuccess(
        result.created
          ? "Assessment snapshot prepared. Scientific authorization is still required; no prediction was run."
          : "This scenario revision already has a saved assessment snapshot.",
      );
      setSelectedId(result.assessment.id);
      setRetry((value) => value + 1);
    } catch (caught) {
      setError(
        messageFor(caught, "Unable to prepare this assessment. Reload the scenario and try again."),
      );
    } finally {
      preparePending.current = false;
      setSaving(false);
    }
  }

  const sourceScenarioHref = selected
    ? `/app/workspaces/${organisationId}/assets?id=${selected.assetId}&projectId=${selected.projectId}&section=scenarios&scenarioId=${selected.scenarioId}`
    : "";

  return (
    <section
      aria-labelledby="assessment-history-title"
      className="space-y-4 rounded-xl border border-border bg-background p-4 shadow-[0_2px_4px_rgb(14_42_62_/_4%)] sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="assessment-history-title" className="text-lg font-semibold">
            Assessment history
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Review saved assessment snapshots for this workspace.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-alt/45 px-3 py-2.5 text-sm">
        <p className="min-w-0 text-muted-foreground">
          Preparing an assessment saves a review snapshot; it does not run a prediction.
        </p>
        <Button type="button" size="sm" variant="outline" onClick={() => setGuidanceOpen(true)}>
          <Info aria-hidden="true" /> Scientific safeguards
        </Button>
      </div>
      <Dialog open={guidanceOpen} onOpenChange={setGuidanceOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-[520px] rounded-2xl">
          <DialogHeader>
            <DialogTitle>Scientific safeguards</DialogTitle>
            <DialogDescription>
              Preparation and prediction execution have separate authorization requirements.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-sm leading-6 text-muted-foreground">
            <p>
              Preparing an assessment records the selected saved scenario revision and its inputs.
              It does not create a prediction or establish scientific readiness.
            </p>
            <p>
              Scientific definitions, units and approved operating ranges remain unresolved. Any
              execution is subject to server-side authorization and workspace permissions.
            </p>
          </div>
        </DialogContent>
      </Dialog>

      <div
        className={
          "grid min-w-0 gap-4 " +
          (selected?.status === "completed" ? "" : "xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)]")
        }
      >
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold">Saved assessments</h4>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setRetry((value) => value + 1);
                setDetailRetry((value) => value + 1);
              }}
              disabled={loading}
            >
              Refresh
            </Button>
          </div>
          {loading && (
            <p role="status" className="text-sm text-muted-foreground">
              Loading assessment history…
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm"
            >
              {error}
            </p>
          )}
          {!loading && !error && items.length === 0 && (
            <EngineeringEmpty title="No assessments yet" icon="assessment-clipboard.png">
              Your saved assessments will appear here.
            </EngineeringEmpty>
          )}
          {items.length > 0 && (
            <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={item.id === selectedId}
                    onClick={() => {
                      setSelectedId(item.id);
                      setSuccess("");
                    }}
                    className={`w-full rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${item.id === selectedId ? "border-primary/60 bg-primary/5" : "border-border hover:bg-surface-alt/60"}`}
                  >
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">Revision {item.sourceScenarioRevision}</span>
                      <span className="rounded-full border border-border px-2 py-0.5 text-xs capitalize">
                        {readableStatus(item.status)}
                      </span>
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      Prepared {dateTime(item.createdAt)}
                    </span>
                  </button>
                  {item.status === "completed" && (
                    <a
                      href={`/app/workspaces/${organisationId}/results/${item.id}`}
                      className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary underline underline-offset-4"
                    >
                      View results
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold">Prepare from selected scenario</h4>
            <Button
              type="button"
              onClick={() => void prepareSnapshot()}
              disabled={!canCreate || saving}
            >
              <ClipboardCheck aria-hidden="true" />
              {saving ? "Preparing snapshot…" : "Prepare assessment snapshot"}
            </Button>
          </div>
          {!canPrepare && (
            <p className="text-sm text-muted-foreground">
              Engineering write permission is required to prepare an assessment.
            </p>
          )}
          {!scenario && (
            <p className="text-sm text-muted-foreground">
              Select a saved operating scenario above to prepare its immutable input snapshot.
            </p>
          )}
          {scenario && !canCreate && canPrepare && (
            <div className="rounded-lg border border-border bg-surface-alt/40 p-3 text-sm text-muted-foreground">
              <p>
                Complete every required input and add a source note for each field before preparing
                a snapshot.
              </p>
              {readiness?.missingFields.length ? (
                <p className="mt-2">
                  Missing or invalid inputs:{" "}
                  <code className="break-words">{readiness.missingFields.join(", ")}</code>
                </p>
              ) : null}
              {readiness?.sourceNotesMissing.length ? (
                <p className="mt-2">
                  Missing provenance:{" "}
                  <code className="break-words">{readiness.sourceNotesMissing.join(", ")}</code>
                </p>
              ) : null}
            </div>
          )}
          {success && (
            <p
              role="status"
              className="rounded-md border border-emerald-300/50 bg-emerald-50/60 p-3 text-sm text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-100"
            >
              {success}
            </p>
          )}
          {detailLoading && (
            <p role="status" className="text-sm text-muted-foreground">
              Loading saved snapshot…
            </p>
          )}
          {selected && !detailLoading && (
            <div className="space-y-4 rounded-lg border border-border p-3 sm:p-4">
              <dl className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Source revision</dt>
                  <dd className="mt-1 font-medium">Revision {selected.sourceScenarioRevision}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Status</dt>
                  <dd className="mt-1 capitalize">{readableStatus(selected.status)}</dd>
                </div>
              </dl>
              <p className="text-xs text-muted-foreground">
                Prepared {dateTime(selected.createdAt)}.{" "}
                {selected.status === "completed"
                  ? "The analysis is complete. Scientific validation remains unresolved."
                  : selected.status === "running"
                    ? "The model is processing this saved snapshot."
                    : selected.status === "queued"
                      ? "This saved snapshot is queued for execution."
                      : selected.status === "failed"
                        ? "Execution failed. Saved inputs remain available for review."
                        : "Model not executed. No model output or prediction was created."}
              </p>
              {selected.status !== "completed" && (
                <section
                  aria-label="Analysis execution"
                  className="space-y-3 border-t border-border pt-4"
                >
                  <h4 className="font-semibold">Run Analysis</h4>
                  <p className="text-sm text-muted-foreground">
                    {selected.status === "queued"
                      ? "Queued for model execution."
                      : selected.status === "running"
                        ? "Processing the immutable engineering snapshot."
                        : selected.status === "failed"
                          ? "The analysis could not be completed. Your reviewed snapshot is unchanged."
                          : !demo?.available
                            ? "Prediction execution is not authorized for this account or environment."
                            : !baselineMatches
                              ? "This snapshot differs from the authorized demonstration baseline. Modified inputs cannot be executed under this authorization."
                              : "This saved input set is eligible for the current restricted execution path. Results are not scientifically validated."}
                  </p>
                  {canRun && (
                    <Button type="button" onClick={() => void runAnalysis()} disabled={executing}>
                      {executing ? "Starting analysis..." : "Run Analysis"}
                    </Button>
                  )}
                  {(selected.status === "queued" || selected.status === "running") && (
                    <p role="status" className="text-sm text-muted-foreground">
                      {pollStopped
                        ? "Automatic status checks paused. Use Refresh to check this saved analysis again."
                        : "Checking actual execution status..."}
                    </p>
                  )}
                  {executionError && (
                    <p role="alert" className="text-sm text-destructive">
                      {executionError}
                    </p>
                  )}
                </section>
              )}
              {selected.status === "completed" && (
                <a
                  href={`/app/workspaces/${organisationId}/results/${selected.id}`}
                  className="engineering-action"
                >
                  Open complete analysis results
                </a>
              )}
              <a
                className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
                href={sourceScenarioHref}
              >
                Return to source scenario
              </a>
              {selected.status !== "completed" && (
                <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                  {modelInputSpecification.map(({ name }) => (
                    <article
                      key={name}
                      className="min-w-0 rounded-md border border-border/70 bg-surface-alt/40 p-2.5"
                    >
                      <h5 className="text-sm font-semibold">{fieldLabels[name]}</h5>
                      <code className="text-xs text-muted-foreground">{name}</code>
                      <p className="mt-1 break-all text-sm">
                        {String(
                          selected.inputSnapshot[name as keyof typeof selected.inputSnapshot],
                        )}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Unit unresolved · Source:{" "}
                        {
                          selected.inputProvenanceSnapshot[
                            name as keyof typeof selected.inputProvenanceSnapshot
                          ]
                        }
                      </p>
                    </article>
                  ))}
                </div>
              )}
              {selected.failureCode && (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm"
                >
                  {selected.failureMessage} Your saved input snapshot is preserved.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

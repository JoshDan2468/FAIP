import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  CircleAlert,
  Download,
  FileCheck2,
  GitCompareArrows,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import {
  hasOrganisationPermission,
  modelInputSpecification,
  operatingScenarioDetailSchema,
  operatingScenarioListSchema,
  pipelineAssetListSchema,
  projectListSchema,
  type EngineeringAsset,
  type EngineeringProject,
  type OperatingScenario,
  type OperatingScenarioSummary,
  type Workspace,
  type WorkspaceList,
} from "@faip/contracts";
import { Button } from "@/components/ui/button";
import { fieldLabels } from "./ScenarioInputEditor";
import { PersistentAssessmentHistory } from "@/components/app/PersistentAssessmentHistory";
import { EngineeringEmpty, EngineeringHeader } from "@/components/app/Engineering";
import { WorkspaceError, workspaceRequest } from "@/lib/workspace-client";
import { feedback } from "@/lib/feedback";
import {
  compareScenarioInputs,
  downloadEngineeringReviewPdf,
  type ScenarioInputComparison,
} from "@/lib/engineering-review-pdf";

type ReadinessPage<T> = { items: T[]; nextCursor: string | null };
type PageSchema<T> = { parse(value: unknown): ReadinessPage<T> };
type LoadState = { loading: boolean; error: string };

const loadFailure = (error: unknown, fallback: string) =>
  error instanceof WorkspaceError ? error.message : fallback;

export async function readAllPages<T>(path: string, schema: PageSchema<T>): Promise<T[]> {
  const results: T[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | null = null;
  do {
    const page: ReadinessPage<T> = await workspaceRequest<ReadinessPage<T>>(
      `${path}${cursor ? `&after=${encodeURIComponent(cursor)}` : ""}`,
      schema,
    );
    results.push(...page.items);
    cursor = page.nextCursor;
    if (cursor && seenCursors.has(cursor)) {
      throw new Error("Pagination did not advance.");
    }
    if (cursor) seenCursors.add(cursor);
  } while (cursor);
  return results;
}

function RecordSelector({
  id,
  label,
  value,
  disabled,
  loading,
  children,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  disabled?: boolean;
  loading?: boolean;
  children: ReactNode;
  onChange(value: string): void;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-background p-4">
      <label htmlFor={id} className="mb-2 block text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled || loading}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
      >
        {children}
      </select>
      {loading && (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          Loading {label.toLowerCase()}…
        </p>
      )}
    </div>
  );
}

function RetryButton({ onClick, label }: { onClick(): void; label: string }) {
  return (
    <Button type="button" size="sm" variant="outline" onClick={onClick}>
      <RotateCcw aria-hidden="true" /> {label}
    </Button>
  );
}

export function AssessmentWorkspace({
  organisationId,
  workspace,
  workspaces,
  initialSelection,
}: {
  organisationId: string;
  workspace: Workspace;
  workspaces: WorkspaceList["items"];
  initialSelection?: { projectId?: string; assetId?: string; scenarioId?: string } | undefined;
}) {
  const canRead = workspace.permissions.includes("engineering.read");
  const initialProjectId = initialSelection?.projectId;
  const initialAssetId = initialSelection?.assetId;
  const initialScenarioId = initialSelection?.scenarioId;
  const [projectRecords, setProjectRecords] = useState<EngineeringProject[]>([]);
  const [projectLoad, setProjectLoad] = useState<LoadState>({ loading: true, error: "" });
  const [projectRetry, setProjectRetry] = useState(0);
  const [projectId, setProjectId] = useState("");
  const [assetRecords, setAssetRecords] = useState<EngineeringAsset[]>([]);
  const [assetLoad, setAssetLoad] = useState<LoadState>({ loading: false, error: "" });
  const [assetRetry, setAssetRetry] = useState(0);
  const [assetId, setAssetId] = useState("");
  const [scenarioRecords, setScenarioRecords] = useState<OperatingScenarioSummary[]>([]);
  const [scenarioLoad, setScenarioLoad] = useState<LoadState>({ loading: false, error: "" });
  const [scenarioRetry, setScenarioRetry] = useState(0);
  const [scenarioId, setScenarioId] = useState("");
  const [scenario, setScenario] = useState<OperatingScenario | null>(null);
  const [detailLoad, setDetailLoad] = useState<LoadState>({ loading: false, error: "" });
  const [detailRetry, setDetailRetry] = useState(0);
  const [comparisonScenarioId, setComparisonScenarioId] = useState("");
  const [comparisonScenario, setComparisonScenario] = useState<OperatingScenario | null>(null);
  const [comparisonLoad, setComparisonLoad] = useState<LoadState>({ loading: false, error: "" });
  const [comparisonRetry, setComparisonRetry] = useState(0);
  const [exporting, setExporting] = useState<"review" | "comparison" | null>(null);
  const [exportError, setExportError] = useState("");

  const selectableWorkspaces = useMemo(() => {
    const choices = [
      {
        id: workspace.organisation.id,
        name: workspace.organisation.name,
        role: workspace.membership.role,
      },
      ...workspaces.map((item) => ({ id: item.id, name: item.name, role: item.role })),
    ];
    const seen = new Set<string>();
    return choices.filter((item) => {
      if (seen.has(item.id) || !hasOrganisationPermission(item.role, "engineering.read")) {
        return false;
      }
      seen.add(item.id);
      return true;
    });
  }, [workspace, workspaces]);

  useEffect(() => {
    let active = true;
    setProjectId("");
    setAssetId("");
    setScenarioId("");
    setComparisonScenarioId("");
    setProjectRecords([]);
    setAssetRecords([]);
    setScenarioRecords([]);
    setScenario(null);
    setComparisonScenario(null);
    if (!canRead) {
      setProjectLoad({ loading: false, error: "" });
      return () => {
        active = false;
      };
    }
    setProjectLoad({ loading: true, error: "" });
    void readAllPages(`/organisations/${organisationId}/projects?limit=100`, projectListSchema)
      .then((items) => {
        if (active) {
          const authorized = items.filter((item) => item.organisationId === organisationId);
          setProjectRecords(authorized);
          if (authorized.some((item) => item.id === initialProjectId))
            setProjectId(initialProjectId!);
          setProjectLoad({ loading: false, error: "" });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setProjectLoad({
            loading: false,
            error: loadFailure(error, "Projects are temporarily unavailable. Please retry."),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [organisationId, canRead, projectRetry, initialProjectId]);

  useEffect(() => {
    let active = true;
    setAssetId("");
    setScenarioId("");
    setComparisonScenarioId("");
    setAssetRecords([]);
    setScenarioRecords([]);
    setScenario(null);
    setComparisonScenario(null);
    if (!canRead || !projectId) {
      setAssetLoad({ loading: false, error: "" });
      return () => {
        active = false;
      };
    }
    setAssetLoad({ loading: true, error: "" });
    void readAllPages(
      `/organisations/${organisationId}/assets?limit=100&projectId=${encodeURIComponent(projectId)}`,
      pipelineAssetListSchema,
    )
      .then((items) => {
        if (active) {
          setAssetRecords(
            items.filter(
              (item) => item.organisationId === organisationId && item.projectId === projectId,
            ),
          );
          if (
            items.some(
              (item) =>
                item.id === initialAssetId &&
                item.projectId === projectId &&
                item.organisationId === organisationId,
            )
          )
            setAssetId(initialAssetId!);
          setAssetLoad({ loading: false, error: "" });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setAssetLoad({
            loading: false,
            error: loadFailure(error, "Pipeline assets are temporarily unavailable. Please retry."),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [organisationId, projectId, canRead, assetRetry, initialAssetId]);

  useEffect(() => {
    let active = true;
    setScenarioId("");
    setComparisonScenarioId("");
    setScenarioRecords([]);
    setScenario(null);
    setComparisonScenario(null);
    if (!canRead || !assetId) {
      setScenarioLoad({ loading: false, error: "" });
      return () => {
        active = false;
      };
    }
    setScenarioLoad({ loading: true, error: "" });
    void readAllPages(
      `/organisations/${organisationId}/assets/${assetId}/scenarios?limit=100`,
      operatingScenarioListSchema,
    )
      .then((items) => {
        if (active) {
          setScenarioRecords(
            items.filter(
              (item) => item.organisationId === organisationId && item.assetId === assetId,
            ),
          );
          if (
            items.some(
              (item) =>
                item.id === initialScenarioId &&
                item.assetId === assetId &&
                item.organisationId === organisationId,
            )
          )
            setScenarioId(initialScenarioId!);
          setScenarioLoad({ loading: false, error: "" });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setScenarioLoad({
            loading: false,
            error: loadFailure(
              error,
              "Operating scenarios are temporarily unavailable. Please retry.",
            ),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [organisationId, assetId, canRead, scenarioRetry, initialScenarioId]);

  useEffect(() => {
    let active = true;
    setComparisonScenario(null);
    if (!canRead || !assetId || !comparisonScenarioId || comparisonScenarioId === scenarioId) {
      setComparisonLoad({ loading: false, error: "" });
      return () => {
        active = false;
      };
    }
    setComparisonLoad({ loading: true, error: "" });
    void workspaceRequest(
      `/organisations/${organisationId}/assets/${assetId}/scenarios/${comparisonScenarioId}`,
      operatingScenarioDetailSchema,
    )
      .then((record) => {
        if (!active) return;
        if (
          record.organisationId !== organisationId ||
          record.assetId !== assetId ||
          record.id !== comparisonScenarioId ||
          record.id === scenarioId
        ) {
          throw new Error("Scenario comparison scope mismatch.");
        }
        setComparisonScenario(record);
        setComparisonLoad({ loading: false, error: "" });
      })
      .catch((error: unknown) => {
        if (active) {
          setComparisonLoad({
            loading: false,
            error: loadFailure(error, "The comparison scenario is unavailable. Please retry."),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [organisationId, assetId, scenarioId, comparisonScenarioId, canRead, comparisonRetry]);

  useEffect(() => {
    let active = true;
    setScenario(null);
    if (!canRead || !assetId || !scenarioId) {
      setDetailLoad({ loading: false, error: "" });
      return () => {
        active = false;
      };
    }
    setDetailLoad({ loading: true, error: "" });
    void workspaceRequest(
      `/organisations/${organisationId}/assets/${assetId}/scenarios/${scenarioId}`,
      operatingScenarioDetailSchema,
    )
      .then((record) => {
        if (!active) return;
        if (
          record.organisationId !== organisationId ||
          record.assetId !== assetId ||
          record.id !== scenarioId
        ) {
          throw new Error("Scenario scope mismatch.");
        }
        setScenario(record);
        setDetailLoad({ loading: false, error: "" });
      })
      .catch((error: unknown) => {
        if (active) {
          setDetailLoad({
            loading: false,
            error: loadFailure(error, "The selected scenario is unavailable. Please retry."),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [organisationId, assetId, scenarioId, canRead, detailRetry]);

  const project = projectRecords.find((item) => item.id === projectId);
  const asset = assetRecords.find((item) => item.id === assetId);

  async function exportReview(includeComparison: boolean) {
    if (!scenario || !project || !asset || (includeComparison && !comparisonScenario)) return;
    setExportError("");
    setExporting(includeComparison ? "comparison" : "review");
    try {
      await downloadEngineeringReviewPdf(
        {
          workspace: { id: workspace.organisation.id, name: workspace.organisation.name },
          project,
          asset,
          scenario,
          ...(includeComparison && comparisonScenario ? { comparison: comparisonScenario } : {}),
        },
        includeComparison,
      );
      feedback.success("engineering-review-download", "PDF download started.");
    } catch {
      setExportError("The engineering review PDF could not be created. Please try again.");
    } finally {
      setExporting(null);
    }
  }

  if (!canRead) {
    return (
      <>
        <EngineeringHeader
          title="Assessment preparation"
          description="Review saved engineering scenario data and readiness findings."
        />
        <section role="alert" className="rounded-xl border border-border bg-background p-5">
          <h3 className="font-semibold">Engineering read access required</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Your current workspace role cannot read engineering records. Ask a workspace
            administrator to review your access.
          </p>
        </section>
      </>
    );
  }

  return (
    <>
      <EngineeringHeader
        title="Assessment preparation"
        description="Review a saved operating scenario, prepare an immutable assessment snapshot, and follow its workspace-scoped history. Prediction execution remains unavailable."
      >
        <span className="inline-flex min-h-9 items-center gap-2 rounded-full border border-border bg-background px-3 text-xs font-medium text-muted-foreground">
          <FileCheck2 size={15} aria-hidden="true" /> Preparation only
        </span>
      </EngineeringHeader>

      <section aria-label="Select engineering records" className="mb-6">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <span className="grid size-6 place-items-center rounded-full bg-primary/10 text-xs text-primary">
            1
          </span>
          Select authorised engineering records
        </div>
        <div className="grid min-w-0 gap-3 lg:grid-cols-4">
          <div className="min-w-0 rounded-xl border border-border bg-background p-4">
            <label htmlFor="assessment-workspace" className="mb-2 block text-sm font-medium">
              Workspace
            </label>
            <select
              id="assessment-workspace"
              value={organisationId}
              onChange={(event) => {
                const nextId = event.target.value;
                if (nextId && nextId !== organisationId) {
                  window.location.assign(
                    `/app/workspaces/${encodeURIComponent(nextId)}/assessments`,
                  );
                }
              }}
              className="min-h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {selectableWorkspaces.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <RecordSelector
            id="assessment-project"
            label="Project"
            value={projectId}
            loading={projectLoad.loading}
            onChange={(next) => {
              setProjectId(next);
              setAssetId("");
              setScenarioId("");
              setComparisonScenarioId("");
              setScenario(null);
              setComparisonScenario(null);
            }}
          >
            <option value="">Choose a project</option>
            {projectRecords.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </RecordSelector>
          <RecordSelector
            id="assessment-asset"
            label="Pipeline asset"
            value={assetId}
            disabled={!projectId || projectLoad.loading || assetRecords.length === 0}
            loading={assetLoad.loading}
            onChange={(next) => {
              setAssetId(next);
              setScenarioId("");
              setComparisonScenarioId("");
              setScenario(null);
              setComparisonScenario(null);
            }}
          >
            <option value="">Choose an asset</option>
            {assetRecords.map((item) => (
              <option key={item.id} value={item.id}>
                {item.identifier} · {item.name}
              </option>
            ))}
          </RecordSelector>
          <RecordSelector
            id="assessment-scenario"
            label="Operating scenario"
            value={scenarioId}
            disabled={!assetId || scenarioRecords.length === 0}
            loading={scenarioLoad.loading}
            onChange={(next) => {
              setScenarioId(next);
              if (next === comparisonScenarioId) {
                setComparisonScenarioId("");
                setComparisonScenario(null);
              }
            }}
          >
            <option value="">Choose a draft scenario</option>
            {scenarioRecords.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · Revision {item.version}
              </option>
            ))}
          </RecordSelector>
        </div>
        {projectLoad.error && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
          >
            <span>{projectLoad.error}</span>
            <RetryButton label="Retry projects" onClick={() => setProjectRetry((v) => v + 1)} />
          </div>
        )}
        {projectRecords.length === 0 && !projectLoad.loading && !projectLoad.error && (
          <div className="mt-4">
            <EngineeringEmpty title="No projects in this workspace">
              Create or join an engineering project before preparing an assessment.
              {workspace.permissions.includes("engineering.write") && (
                <a
                  className="mt-3 block font-medium text-primary underline underline-offset-4"
                  href={`/app/workspaces/${organisationId}/projects`}
                >
                  Create a project
                </a>
              )}
            </EngineeringEmpty>
          </div>
        )}
        {projectId && assetRecords.length === 0 && !assetLoad.loading && !assetLoad.error && (
          <div className="mt-4">
            <EngineeringEmpty title="No pipeline assets in this project">
              Add a pipeline asset to the selected project before choosing an operating scenario.
              {workspace.permissions.includes("engineering.write") && (
                <a
                  className="mt-3 block font-medium text-primary underline underline-offset-4"
                  href={`/app/workspaces/${organisationId}/assets?projectId=${projectId}&create=true`}
                >
                  Add a pipeline asset
                </a>
              )}
            </EngineeringEmpty>
          </div>
        )}
        {assetId &&
          scenarioRecords.length === 0 &&
          !scenarioLoad.loading &&
          !scenarioLoad.error && (
            <div className="mt-4">
              <EngineeringEmpty title="No operating scenario drafts for this asset">
                Create a draft in the asset’s Scenarios section, then return here to review its
                readiness.
                {workspace.permissions.includes("engineering.write") && (
                  <a
                    className="mt-3 block font-medium text-primary underline underline-offset-4"
                    href={`/app/workspaces/${organisationId}/assets?id=${assetId}&projectId=${projectId}&section=scenarios`}
                  >
                    Create an operating scenario
                  </a>
                )}
              </EngineeringEmpty>
            </div>
          )}
        {assetLoad.error && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
          >
            <span>{assetLoad.error}</span>
            <RetryButton label="Retry assets" onClick={() => setAssetRetry((v) => v + 1)} />
          </div>
        )}
        {scenarioLoad.error && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
          >
            <span>{scenarioLoad.error}</span>
            <RetryButton label="Retry scenarios" onClick={() => setScenarioRetry((v) => v + 1)} />
          </div>
        )}
      </section>

      {scenarioId && detailLoad.loading && (
        <p role="status" className="py-8 text-sm text-muted-foreground">
          Loading scenario review…
        </p>
      )}
      {detailLoad.error && (
        <div
          role="alert"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
        >
          <span>{detailLoad.error}</span>
          <RetryButton label="Retry scenario" onClick={() => setDetailRetry((v) => v + 1)} />
        </div>
      )}
      {scenario && project && asset && (
        <AssessmentReview
          organisationId={organisationId}
          workspaceName={workspace.organisation.name}
          project={project}
          asset={asset}
          scenario={scenario}
          comparisonRecords={scenarioRecords}
          comparisonScenarioId={comparisonScenarioId}
          comparisonScenario={comparisonScenario}
          comparisonLoad={comparisonLoad}
          onComparisonScenarioChange={(next) => {
            setComparisonScenarioId(next);
            setExportError("");
          }}
          onRetryComparison={() => setComparisonRetry((value) => value + 1)}
          onExportReview={() => void exportReview(false)}
          onExportComparison={() => void exportReview(true)}
          exporting={exporting}
          exportError={exportError}
        />
      )}
      <PersistentAssessmentHistory
        organisationId={organisationId}
        workspace={workspace}
        project={project}
        asset={asset}
        scenario={scenario}
      />
    </>
  );
}

function AssessmentReview({
  organisationId,
  workspaceName,
  project,
  asset,
  scenario,
  comparisonRecords,
  comparisonScenarioId,
  comparisonScenario,
  comparisonLoad,
  onComparisonScenarioChange,
  onRetryComparison,
  onExportReview,
  onExportComparison,
  exporting,
  exportError,
}: {
  organisationId: string;
  workspaceName: string;
  project: EngineeringProject;
  asset: EngineeringAsset;
  scenario: OperatingScenario;
  comparisonRecords: OperatingScenarioSummary[];
  comparisonScenarioId: string;
  comparisonScenario: OperatingScenario | null;
  comparisonLoad: LoadState;
  onComparisonScenarioChange(value: string): void;
  onRetryComparison(): void;
  onExportReview(): void;
  onExportComparison(): void;
  exporting: "review" | "comparison" | null;
  exportError: string;
}) {
  const readiness = scenario.readiness;
  const recordLinks = [
    {
      label: "Open project",
      href: `/app/workspaces/${organisationId}/projects?id=${project.id}`,
    },
    {
      label: "Asset configuration",
      href: `/app/workspaces/${organisationId}/assets?id=${asset.id}&projectId=${project.id}&section=configuration`,
    },
    {
      label: "Scenario draft",
      href: `/app/workspaces/${organisationId}/assets?id=${asset.id}&projectId=${project.id}&section=scenarios`,
    },
  ];
  return (
    <div className="space-y-5">
      <section
        aria-labelledby="assessment-record-title"
        className="rounded-xl border border-border bg-background p-4 sm:p-5"
      >
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium tracking-widest text-primary uppercase">
              Selected scenario
            </p>
            <h3 id="assessment-record-title" className="mt-1 break-words text-lg font-semibold">
              {scenario.name}
            </h3>
          </div>
          <span className="rounded-md border border-border bg-surface-alt px-2.5 py-1 text-xs font-medium capitalize">
            {scenario.status} · Revision {scenario.version}
          </span>
        </div>
        <div className="mb-4 flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={exporting !== null}
            onClick={onExportReview}
          >
            <Download aria-hidden="true" />
            {exporting === "review" ? "Preparing PDF…" : "Download engineering review PDF"}
          </Button>
          {comparisonScenario && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={exporting !== null}
              onClick={onExportComparison}
            >
              <GitCompareArrows aria-hidden="true" />
              {exporting === "comparison" ? "Preparing PDF…" : "Download comparison PDF"}
            </Button>
          )}
        </div>
        {exportError && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
          >
            {exportError}
          </p>
        )}
        <dl className="grid min-w-0 gap-x-6 gap-y-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">Workspace</dt>
            <dd className="mt-1 break-words font-medium">{workspaceName}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">Project</dt>
            <dd className="mt-1 break-words font-medium">{project.name}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">Pipeline asset</dt>
            <dd className="mt-1 break-words font-medium">
              {asset.identifier} · {asset.name}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">Scenario revision</dt>
            <dd className="mt-1 font-medium">
              Revision {scenario.version} · updated{" "}
              {new Date(scenario.updatedAt).toLocaleDateString("en-GB", { timeZone: "UTC" })} UTC
            </dd>
          </div>
        </dl>
        {scenario.description && (
          <p className="mt-4 border-t border-border pt-4 text-sm leading-6 text-muted-foreground">
            {scenario.description}
          </p>
        )}
        <nav
          aria-label="Engineering record links"
          className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-4"
        >
          {recordLinks.map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="inline-flex min-h-8 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {item.label}
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          ))}
        </nav>
      </section>

      <ScenarioComparisonPanel
        selectedScenario={scenario}
        scenarioRecords={comparisonRecords}
        comparisonScenarioId={comparisonScenarioId}
        comparisonScenario={comparisonScenario}
        comparisonLoad={comparisonLoad}
        onScenarioChange={onComparisonScenarioChange}
        onRetry={onRetryComparison}
      />

      <section
        aria-labelledby="assessment-readiness-title"
        className="rounded-xl border border-amber-500/35 bg-amber-500/5 p-4 sm:p-5"
      >
        <div className="flex items-start gap-3">
          <ShieldAlert
            className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-300"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id="assessment-readiness-title" className="text-base font-semibold">
                Assessment readiness — blocked
              </h3>
              <span className="rounded-md border border-amber-500/35 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-200">
                Preparation only
              </span>
            </div>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{readiness.explanation}</p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <Finding
                title="Missing required inputs"
                fields={readiness.missingFields}
                emptyText="No missing fields reported"
              />
              <Finding
                title="Invalid input formats"
                fields={readiness.invalidFields}
                emptyText="No invalid formats reported by the readiness service"
              />
              <div className="rounded-lg border border-border/70 bg-background/70 p-3">
                <dt className="text-xs font-semibold">Engineering configuration</dt>
                <dd className="mt-1 text-sm text-muted-foreground">
                  Not assessed — there are no approved configuration validation rules for this model
                  contract.
                </dd>
              </div>
              <Finding
                title="Units and definitions unresolved"
                fields={readiness.unresolvedUnitOrDefinitionFields}
                emptyText="None reported"
              />
              <Finding
                title="Scientific ranges unapproved"
                fields={readiness.unapprovedRangeFields}
                emptyText="None reported"
              />
              <Finding
                title="Source notes missing"
                fields={readiness.sourceNotesMissing}
                emptyText="No missing source notes reported"
              />
            </dl>
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-border/70 bg-background/70 p-3 text-sm">
              <CircleAlert
                className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300"
                aria-hidden="true"
              />
              <p>
                <strong>Model execution unavailable.</strong> This scenario is not scientifically
                validated, and FAIP prediction execution is disabled.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="engineering-inputs-title"
        className="rounded-xl border border-border bg-background p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium tracking-widest text-primary uppercase">
              Engineering input review
            </p>
            <h3 id="engineering-inputs-title" className="mt-1 text-base font-semibold">
              Saved engineering inputs
            </h3>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
              Values and source notes are shown exactly as saved. Units, meanings, ownership and
              valid ranges remain unresolved pending engineering approval.
            </p>
          </div>
          <span className="rounded-md border border-border bg-surface-alt px-2.5 py-1 text-xs text-muted-foreground">
            {readiness.providedInputCount} of {readiness.requiredInputCount} required values present
          </span>
        </div>
        <div className="mt-4 divide-y divide-border rounded-lg border border-border">
          {modelInputSpecification.map((field) => {
            const hasValue = Object.prototype.hasOwnProperty.call(scenario.modelInputs, field.name);
            const value = scenario.modelInputs[field.name];
            const source = scenario.inputSources[field.name];
            return (
              <div
                key={field.name}
                className="grid min-w-0 gap-2 px-3 py-3 sm:grid-cols-[minmax(7rem,0.7fr)_minmax(7rem,0.8fr)_minmax(12rem,1.7fr)] sm:items-start sm:px-4"
              >
                <div className="min-w-0">
                  <span className="block font-medium">{fieldLabels[field.name]}</span>
                  <code className="break-all text-xs text-muted-foreground">{field.name}</code>
                  <p className="mt-1 text-xs text-muted-foreground">{field.expectedType}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Saved value</p>
                  <p
                    className={
                      hasValue
                        ? "mt-1 break-all font-mono text-sm"
                        : "mt-1 text-sm text-amber-700 dark:text-amber-200"
                    }
                  >
                    {hasValue ? String(value) : "Missing"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">Unit unresolved</p>
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">Source / provenance</p>
                  <p className="mt-1 break-words text-sm text-muted-foreground">
                    {source || "No source note recorded"}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
        <details className="mt-4 rounded-lg border border-border bg-surface-alt/50 p-3">
          <summary className="cursor-pointer text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
            Review contract meanings and unresolved assumptions
          </summary>
          <ul className="mt-3 divide-y divide-border">
            {modelInputSpecification.map((field) => (
              <li key={field.name} className="py-3 text-sm">
                <p>
                  <code className="font-semibold">{field.name}</code>{" "}
                  <span className="text-muted-foreground">— {field.meaning}</span>
                </p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Unresolved: {field.unresolved}
                </p>
              </li>
            ))}
          </ul>
        </details>
      </section>
    </div>
  );
}

function ScenarioComparisonPanel({
  selectedScenario,
  scenarioRecords,
  comparisonScenarioId,
  comparisonScenario,
  comparisonLoad,
  onScenarioChange,
  onRetry,
}: {
  selectedScenario: OperatingScenario;
  scenarioRecords: OperatingScenarioSummary[];
  comparisonScenarioId: string;
  comparisonScenario: OperatingScenario | null;
  comparisonLoad: LoadState;
  onScenarioChange(value: string): void;
  onRetry(): void;
}) {
  const alternatives = scenarioRecords.filter((item) => item.id !== selectedScenario.id);
  const comparisons = comparisonScenario
    ? compareScenarioInputs(selectedScenario, comparisonScenario)
    : [];

  return (
    <section
      aria-labelledby="scenario-comparison-title"
      className="rounded-xl border border-border bg-background p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-widest text-primary uppercase">
            Same-asset review
          </p>
          <h3 id="scenario-comparison-title" className="mt-1 text-base font-semibold">
            Compare operating scenarios
          </h3>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
            Compare saved values and provenance from this asset. Differences are descriptive only;
            they are not engineering interpretations.
          </p>
        </div>
        {alternatives.length > 0 && (
          <div className="w-full min-w-0 sm:max-w-sm">
            <label
              htmlFor="assessment-comparison-scenario"
              className="mb-2 block text-sm font-medium"
            >
              Compare with another scenario from this asset
            </label>
            <select
              id="assessment-comparison-scenario"
              value={comparisonScenarioId}
              disabled={comparisonLoad.loading}
              onChange={(event) => onScenarioChange(event.target.value)}
              className="min-h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="">Choose a comparison scenario</option>
              {alternatives.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · Revision {item.version}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {scenarioRecords.length < 2 ? (
        <div className="mt-4">
          <EngineeringEmpty title="A second scenario is needed">
            Save another operating scenario for this same pipeline asset before comparing values.
          </EngineeringEmpty>
        </div>
      ) : !comparisonScenarioId ? (
        <p className="mt-4 rounded-lg border border-border/70 bg-surface-alt/50 p-3 text-sm text-muted-foreground">
          Choose a second saved scenario from this asset to compare revisions, inputs, provenance,
          and readiness.
        </p>
      ) : comparisonLoad.loading ? (
        <p role="status" className="mt-4 text-sm text-muted-foreground">
          Loading comparison scenario…
        </p>
      ) : comparisonLoad.error ? (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"
        >
          <span>{comparisonLoad.error}</span>
          <RetryButton label="Retry comparison" onClick={onRetry} />
        </div>
      ) : comparisonScenario ? (
        <div className="mt-5 space-y-5">
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <ComparisonScenarioHeading scenario={selectedScenario} label="Scenario A" />
            <ComparisonScenarioHeading scenario={comparisonScenario} label="Scenario B" />
          </div>
          <section aria-labelledby="scenario-comparison-readiness-title">
            <h4 id="scenario-comparison-readiness-title" className="mb-3 text-sm font-semibold">
              Readiness findings
            </h4>
            <div className="grid min-w-0 gap-3 md:grid-cols-2">
              <ScenarioReadinessCard scenario={selectedScenario} label="Scenario A" />
              <ScenarioReadinessCard scenario={comparisonScenario} label="Scenario B" />
            </div>
          </section>
          <section aria-labelledby="scenario-comparison-inputs-title">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h4 id="scenario-comparison-inputs-title" className="text-sm font-semibold">
                  Saved input comparison
                </h4>
                <p className="mt-1 text-xs text-muted-foreground">
                  Units remain unresolved in the current contract. Changed values are highlighted
                  without assigning significance.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/5 px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-200">
                <GitCompareArrows size={14} aria-hidden="true" /> Descriptive comparison
              </span>
            </div>
            <div className="space-y-2">
              {comparisons.map((field) => (
                <ComparisonInputRow
                  key={field.name}
                  field={field}
                  leftScenario={selectedScenario}
                  rightScenario={comparisonScenario}
                />
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}

function ComparisonScenarioHeading({
  scenario,
  label,
}: {
  scenario: OperatingScenario;
  label: "Scenario A" | "Scenario B";
}) {
  return (
    <article className="min-w-0 rounded-lg border border-border/70 bg-surface-alt/50 p-3">
      <p className="text-xs font-semibold tracking-wide text-primary uppercase">{label}</p>
      <h5 className="mt-1 break-words text-sm font-semibold">{scenario.name}</h5>
      <p className="mt-1 text-xs text-muted-foreground">
        {scenario.status} · Revision {scenario.version}
      </p>
    </article>
  );
}

function ScenarioReadinessCard({
  scenario,
  label,
}: {
  scenario: OperatingScenario;
  label: "Scenario A" | "Scenario B";
}) {
  const readiness = scenario.readiness;
  return (
    <article className="min-w-0 rounded-lg border border-amber-500/25 bg-amber-500/5 p-3">
      <h5 className="text-xs font-semibold">
        {label} · {readiness.status} · execution unavailable
      </h5>
      <dl className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2">
        <Finding
          title="Missing inputs"
          fields={readiness.missingFields}
          emptyText="None reported"
        />
        <Finding
          title="Invalid formats"
          fields={readiness.invalidFields}
          emptyText="None reported"
        />
        <Finding
          title="Units / definitions unresolved"
          fields={readiness.unresolvedUnitOrDefinitionFields}
          emptyText="None reported"
        />
        <Finding
          title="Ranges unapproved"
          fields={readiness.unapprovedRangeFields}
          emptyText="None reported"
        />
        <Finding
          title="Source notes missing"
          fields={readiness.sourceNotesMissing}
          emptyText="None reported"
        />
        <div className="rounded-lg border border-border/70 bg-background/70 p-2 sm:col-span-2">
          <dt className="text-xs font-semibold">Engineering configuration</dt>
          <dd className="mt-1 text-xs text-muted-foreground">
            Not assessed — no approved validation rules.
          </dd>
        </div>
      </dl>
    </article>
  );
}

function ComparisonInputRow({
  field,
  leftScenario,
  rightScenario,
}: {
  field: ScenarioInputComparison;
  leftScenario: OperatingScenario;
  rightScenario: OperatingScenario;
}) {
  const leftInvalid = leftScenario.readiness.invalidFields.includes(field.name);
  const rightInvalid = rightScenario.readiness.invalidFields.includes(field.name);
  const unitUnresolved =
    leftScenario.readiness.unresolvedUnitOrDefinitionFields.includes(field.name) ||
    rightScenario.readiness.unresolvedUnitOrDefinitionFields.includes(field.name);
  const statusLabel = {
    changed: "Changed",
    unchanged: "Unchanged",
    "missing-left": "Missing in A",
    "missing-right": "Missing in B",
    "missing-both": "Missing in both",
  }[field.status];
  const statusStyle =
    field.status === "changed" || field.status.startsWith("missing")
      ? "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200"
      : "border-border bg-surface-alt/50 text-muted-foreground";

  return (
    <article
      className={`grid min-w-0 gap-2 rounded-lg border p-3 md:grid-cols-[minmax(8rem,0.7fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-start ${
        field.status === "changed" || field.status.startsWith("missing")
          ? "border-amber-500/30 bg-amber-500/[0.035]"
          : "border-border/70 bg-background"
      }`}
    >
      <div className="min-w-0">
        <span className="block font-medium">{fieldLabels[field.name]}</span>
        <code className="break-all text-xs text-muted-foreground">{field.name}</code>
        <p className="mt-1 text-xs text-muted-foreground">
          {unitUnresolved ? "Unit unresolved" : "No approved unit specified"}
        </p>
      </div>
      <ComparisonValue
        label="Scenario A"
        value={field.left}
        source={field.leftSource}
        invalid={leftInvalid}
      />
      <ComparisonValue
        label="Scenario B"
        value={field.right}
        source={field.rightSource}
        invalid={rightInvalid}
      />
      <span
        className={`inline-flex w-fit rounded-md border px-2 py-1 text-xs font-semibold ${statusStyle}`}
      >
        {statusLabel}
      </span>
    </article>
  );
}

function ComparisonValue({
  label,
  value,
  source,
  invalid,
}: {
  label: "Scenario A" | "Scenario B";
  value: number | undefined;
  source: string | undefined;
  invalid: boolean;
}) {
  return (
    <div className="min-w-0 rounded-md border border-border/70 bg-surface-alt/40 p-2">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p
        className={
          value === undefined
            ? "mt-1 text-sm text-amber-700 dark:text-amber-200"
            : "mt-1 break-all font-mono text-sm"
        }
      >
        {value === undefined ? "Missing" : String(value)}
      </p>
      {invalid && (
        <p className="mt-1 text-xs font-medium text-destructive">Invalid format reported</p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">Source / provenance</p>
      <p className="mt-1 break-words text-xs text-muted-foreground">
        {source || "No source note recorded"}
      </p>
    </div>
  );
}

function Finding({
  title,
  fields,
  emptyText,
}: {
  title: string;
  fields: readonly string[];
  emptyText: string;
}) {
  return (
    <div className="rounded-lg border border-border/70 bg-background/70 p-3">
      <dt className="text-xs font-semibold">{title}</dt>
      <dd className="mt-1 break-words text-sm text-muted-foreground">
        {fields.length > 0
          ? fields.map((field) => (
              <code key={field} className="mr-1 inline-block">
                {field}
              </code>
            ))
          : emptyText}
      </dd>
    </div>
  );
}

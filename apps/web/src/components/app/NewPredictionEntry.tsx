import { useEffect, useRef, useState } from "react";
import { ClipboardList, FolderOpen, Zap } from "lucide-react";
import {
  modelInputSpecification,
  assessmentDemoDiscoverySchema,
  operatingScenarioCreateSchema,
  operatingScenarioDetailSchema,
  pipelineAssetListSchema,
  projectListSchema,
  type EngineeringProject,
  type EngineeringAsset,
  type Workspace,
  type WorkspaceList,
} from "@faip/contracts";
import { AssessmentWorkspace, readAllPages } from "./AssessmentWorkspace";
import { ScenarioInputEditor, fieldLabels } from "./ScenarioInputEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseDraftValues } from "@/lib/scenario-draft";
import { workspaceRequest } from "@/lib/workspace-client";

type Selection = { projectId?: string; assetId?: string; scenarioId?: string };
type Props = {
  organisationId: string;
  workspace: Workspace;
  workspaces: WorkspaceList["items"];
  initialMode?: "project" | undefined;
  initialSelection?: Selection | undefined;
};
export function NewPredictionEntry({
  organisationId,
  workspace,
  workspaces,
  initialMode,
  initialSelection,
}: Props) {
  const [mode, setMode] = useState<"quick" | "project" | null>(initialMode ?? null);
  const [saved, setSaved] = useState<Selection | null>(null);
  const canWrite =
    workspace.permissions.includes("engineering.read") &&
    workspace.permissions.includes("engineering.write");
  return (
    <div className="space-y-6">
      <header>
        <p className="engineering-eyebrow">Engineering workflow</p>
        <h2 className="text-2xl font-semibold tracking-tight">New Prediction</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          Enter and review engineering data. Drafts and assessment preparation do not produce a
          prediction; model execution remains subject to scientific authorization.
        </p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="Prediction workflow">
        <Button
          type="button"
          className="h-auto justify-start whitespace-normal px-4 py-4 text-left"
          variant={mode === "quick" ? "default" : "outline"}
          aria-pressed={mode === "quick"}
          disabled={!canWrite}
          onClick={() => setMode("quick")}
        >
          <Zap aria-hidden="true" />
          <span>
            Quick Prediction
            <span className="mt-1 block text-xs font-normal">
              Enter data first; associate a real project and asset before saving.
            </span>
          </span>
        </Button>
        <Button
          type="button"
          className="h-auto justify-start whitespace-normal px-4 py-4 text-left"
          variant={mode === "project" ? "default" : "outline"}
          aria-pressed={mode === "project"}
          onClick={() => setMode("project")}
        >
          <FolderOpen aria-hidden="true" />
          <span>
            Project Prediction
            <span className="mt-1 block text-xs font-normal">
              Review and resume existing project scenarios and assessment history.
            </span>
          </span>
        </Button>
      </div>
      {!canWrite && (
        <p className="text-sm text-muted-foreground">
          Engineering write permission is required to enter or save a new draft. Existing records
          remain available with engineering read access.
        </p>
      )}
      {mode && (
        <p className="text-xs text-muted-foreground">
          Quick-entry values stay in memory while switching these modes. Nothing is saved
          automatically. Leaving this page discards unsaved values.
        </p>
      )}
      <div hidden={mode !== "quick"}>
        {canWrite && (
          <QuickPredictionDraft
            organisationId={organisationId}
            active={mode === "quick"}
            onSaved={(selection) => {
              setSaved(selection);
              setMode("project");
            }}
          />
        )}
      </div>
      {mode === "project" && (
        <AssessmentWorkspace
          key={`${organisationId}:${saved?.scenarioId ?? initialSelection?.scenarioId ?? ""}`}
          organisationId={organisationId}
          workspace={workspace}
          workspaces={workspaces}
          initialSelection={saved ?? initialSelection}
        />
      )}
    </div>
  );
}

export function QuickPredictionDraft({
  organisationId,
  active,
  onSaved,
}: {
  organisationId: string;
  active: boolean;
  onSaved(selection: Selection): void;
}) {
  const [name, setName] = useState("");
  const [draft, setDraft] = useState({
    modelInputs: {} as Record<string, string>,
    inputSources: {} as Record<string, string>,
  });
  const [review, setReview] = useState(false);
  const [projects, setProjects] = useState<EngineeringProject[]>([]);
  const [assets, setAssets] = useState<EngineeringAsset[]>([]);
  const [projectId, setProjectId] = useState("");
  const [assetId, setAssetId] = useState("");
  const [projectError, setProjectError] = useState("");
  const [assetError, setAssetError] = useState("");
  const [error, setError] = useState("");
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [assetsLoading, setAssetsLoading] = useState(false);
  const [retryProjects, setRetryProjects] = useState(0);
  const [retryAssets, setRetryAssets] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savedSelection, setSavedSelection] = useState<Selection | null>(null);
  const pending = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const [demo, setDemo] = useState<ReturnType<typeof assessmentDemoDiscoverySchema.parse> | null>(
    null,
  );
  const [demoError, setDemoError] = useState("");
  useEffect(() => {
    if (!active) return;
    let current = true;
    void workspaceRequest(
      `/organisations/${organisationId}/assessment-demo`,
      assessmentDemoDiscoverySchema,
    )
      .then((value) => {
        if (current) setDemo(value);
      })
      .catch(() => {
        if (current) setDemoError("Internal demonstration availability could not be checked.");
      });
    return () => {
      current = false;
    };
  }, [active, organisationId]);
  const parsed = parseDraftValues(draft);
  const demoMatches = Boolean(
    demo?.available &&
    demo.inputs &&
    modelInputSpecification.every(
      (field) => parsed.modelInputs[field.name] === demo.inputs?.[field.name],
    ),
  );
  function loadDemo() {
    if (!demo?.available || !demo.inputs || !demo.sources || saving) return;
    setDraft({
      modelInputs: Object.fromEntries(
        modelInputSpecification.map((field) => [field.name, String(demo.inputs![field.name])]),
      ),
      inputSources: { ...demo.sources },
    });
    if (!name.trim()) setName("Internal demonstration baseline");
    setReview(false);
    setError("");
  }

  useEffect(() => {
    if (!active) return;
    let current = true;
    setProjectsLoading(true);
    setProjectError("");
    void readAllPages(`/organisations/${organisationId}/projects?limit=100`, projectListSchema)
      .then((items) => {
        if (current) setProjects(items.filter((item) => item.organisationId === organisationId));
      })
      .catch(() => {
        if (current) setProjectError("Unable to load projects. Your entered values are retained.");
      })
      .finally(() => {
        if (current) setProjectsLoading(false);
      });
    return () => {
      current = false;
    };
  }, [organisationId, active, retryProjects]);
  useEffect(() => {
    let current = true;
    setAssets([]);
    setAssetId("");
    setAssetError("");
    if (!projectId) {
      setAssetsLoading(false);
      return () => {
        current = false;
      };
    }
    setAssetsLoading(true);
    void readAllPages(
      `/organisations/${organisationId}/assets?limit=100&projectId=${encodeURIComponent(projectId)}`,
      pipelineAssetListSchema,
    )
      .then((items) => {
        if (current)
          setAssets(
            items.filter(
              (item) => item.organisationId === organisationId && item.projectId === projectId,
            ),
          );
      })
      .catch(() => {
        if (current)
          setAssetError("Unable to load pipeline assets. Your entered values are retained.");
      })
      .finally(() => {
        if (current) setAssetsLoading(false);
      });
    return () => {
      current = false;
    };
  }, [organisationId, projectId, retryAssets]);
  async function save() {
    if (pending.current || savedSelection) return;
    setError("");
    if (parsed.invalidFields.length) {
      setError("Correct the invalid field types before saving the draft.");
      return;
    }
    if (
      !projects.some((item) => item.id === projectId) ||
      !assets.some((item) => item.id === assetId && item.projectId === projectId)
    ) {
      setError("Select an authorized project and pipeline asset before saving.");
      return;
    }
    const input = operatingScenarioCreateSchema.safeParse({
      name,
      description: "",
      modelInputs: parsed.modelInputs,
      inputSources: parsed.inputSources,
    });
    if (!input.success) {
      setError(input.error.issues.map((item) => item.message).join(" "));
      return;
    }
    pending.current = true;
    setSaving(true);
    try {
      const saved = await workspaceRequest(
        `/organisations/${organisationId}/assets/${assetId}/scenarios`,
        operatingScenarioDetailSchema,
        "POST",
        input.data,
      );
      if (saved.organisationId !== organisationId || saved.assetId !== assetId)
        throw new Error("Saved scenario scope mismatch");
      if (alive.current) setSavedSelection({ projectId, assetId, scenarioId: saved.id });
    } catch {
      if (alive.current)
        setError(
          "The save could not be confirmed. Your inputs are retained. Check the asset's saved scenarios before trying again to avoid creating a duplicate draft.",
        );
    } finally {
      pending.current = false;
      if (alive.current) setSaving(false);
    }
  }
  if (savedSelection)
    return (
      <section className="rounded-lg border border-border bg-background p-5">
        <h3 className="font-semibold">Draft saved</h3>
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          {name} is saved in the selected project and pipeline asset. No assessment or prediction
          has been executed.
        </p>
        <Button className="mt-4" onClick={() => onSaved(savedSelection)}>
          <ClipboardList aria-hidden="true" />
          Continue to assessment review
        </Button>
      </section>
    );
  return (
    <section
      aria-label="Quick engineering input"
      className="space-y-5 rounded-lg border border-border bg-background p-4 sm:p-6"
    >
      {demo?.available && (
        <section
          className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
          aria-label="Authorized internal demonstration"
        >
          <h3 className="font-semibold">Internal demonstration data</h3>
          <p className="mt-2 leading-6">{demo.limitation}</p>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            className="mt-3"
            onClick={loadDemo}
          >
            Load Demonstration Data
          </Button>
          <p className="mt-2 text-xs">
            Loading replaces the current input values and source notes.{" "}
            {demoMatches
              ? "The entered values match the authorized baseline."
              : "Only the exact authorized baseline is eligible for internal demonstration execution; modified values remain drafts."}
          </p>
        </section>
      )}
      {demoError && <p className="text-xs text-muted-foreground">{demoError}</p>}
      <div>
        <Label htmlFor="quick-analysis-name">
          Analysis name <span className="text-muted-foreground">(required to save)</span>
        </Label>
        <Input
          id="quick-analysis-name"
          maxLength={160}
          value={name}
          disabled={saving}
          onChange={(e) => setName(e.target.value)}
          className="mt-2 max-w-xl"
        />
      </div>
      {review ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-semibold">Review engineering inputs</h3>
            <Button variant="outline" onClick={() => setReview(false)}>
              Edit inputs
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Review all 18 values and source notes below. Missing values may be saved as a draft, but
            incomplete inputs or missing source notes cannot be prepared as a complete assessment.
            Units and scientific ranges remain unresolved.
          </p>
          <dl className="grid gap-3 sm:grid-cols-2">
            {modelInputSpecification.map((field) => (
              <div key={field.name} className="min-w-0 border-b border-border py-3">
                <dt className="text-sm font-medium">
                  {fieldLabels[field.name]}{" "}
                  <code className="text-xs text-muted-foreground">{field.name}</code>
                </dt>
                <dd className="mt-2 break-words text-sm">
                  {parsed.invalidFields.includes(field.name)
                    ? draft.modelInputs[field.name]
                    : parsed.modelInputs[field.name] !== undefined
                      ? String(parsed.modelInputs[field.name])
                      : "Missing"}
                  {parsed.invalidFields.includes(field.name) && (
                    <span className="ml-2 text-destructive">Invalid type</span>
                  )}
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Source: {draft.inputSources[field.name]?.trim() || "Not provided"}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <>
          <ScenarioInputEditor
            draft={draft}
            invalidFields={parsed.invalidFields}
            disabled={saving}
            onValueChange={(key, value) =>
              setDraft((previous) => ({
                ...previous,
                modelInputs: { ...previous.modelInputs, [key]: value },
              }))
            }
            onSourceChange={(key, value) =>
              setDraft((previous) => ({
                ...previous,
                inputSources: { ...previous.inputSources, [key]: value },
              }))
            }
          />
          <Button variant="outline" onClick={() => setReview(true)}>
            Review inputs
          </Button>
        </>
      )}
      <section
        aria-label="Save draft association"
        className="space-y-4 border-t border-border pt-5"
      >
        <h3 className="font-semibold">Associate and save draft</h3>
        <p className="text-sm text-muted-foreground">
          Select a real project and pipeline asset to persist this analysis. No project or asset is
          created automatically.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="quick-project">Project</Label>
            <select
              id="quick-project"
              className="mt-2 min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={projectId}
              disabled={saving || projectsLoading}
              onChange={(e) => {
                setProjectId(e.target.value);
                setAssetId("");
                setAssets([]);
              }}
            >
              <option value="">
                {projectsLoading ? "Loading projects..." : "Choose a project"}
              </option>
              {projects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="quick-asset">Pipeline asset</Label>
            <select
              id="quick-asset"
              className="mt-2 min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={assetId}
              disabled={saving || !projectId || assetsLoading}
              onChange={(e) => setAssetId(e.target.value)}
            >
              <option value="">
                {assetsLoading ? "Loading assets..." : "Choose a pipeline asset"}
              </option>
              {assets.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.identifier} - {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        {projectError && (
          <p role="alert" className="text-sm text-destructive">
            {projectError}{" "}
            <Button variant="outline" size="sm" onClick={() => setRetryProjects((n) => n + 1)}>
              Retry projects
            </Button>
          </p>
        )}
        {assetError && (
          <p role="alert" className="text-sm text-destructive">
            {assetError}{" "}
            <Button variant="outline" size="sm" onClick={() => setRetryAssets((n) => n + 1)}>
              Retry assets
            </Button>
          </p>
        )}
        {!projectsLoading && !projectError && projects.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No projects available. Keep this page open to retain your inputs and{" "}
            <a
              href={`/app/workspaces/${organisationId}/projects`}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline"
            >
              create a project in another tab
            </a>
            , then{" "}
            <button
              type="button"
              className="text-primary underline"
              onClick={() => setRetryProjects((n) => n + 1)}
            >
              refresh projects
            </button>
            .
          </p>
        )}
        {projectId && !assetsLoading && !assetError && assets.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No pipeline assets available.{" "}
            <a
              href={`/app/workspaces/${organisationId}/assets?projectId=${projectId}&create=true`}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline"
            >
              Create an asset in another tab
            </a>{" "}
            to keep your inputs here, then{" "}
            <button
              type="button"
              className="text-primary underline"
              onClick={() => setRetryAssets((n) => n + 1)}
            >
              refresh assets
            </button>
            .
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button onClick={() => void save()} disabled={saving || projectsLoading || assetsLoading}>
          {saving ? "Saving draft..." : "Save draft"}
        </Button>
      </section>
    </section>
  );
}

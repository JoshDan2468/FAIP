import { useEffect, useRef, useState } from "react";
import { ClipboardList } from "lucide-react";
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
import {
  ScenarioInputEditor,
  ScenarioSourceNotesDialog,
  fieldLabels,
  scenarioInputGroups,
} from "./ScenarioInputEditor";
import { TextField } from "@/components/ui/fields";
import { RadixSelectField } from "@/components/ui/fields";
import { SelectItem } from "@/components/ui/select";
import "./prediction-workflow.css";
import { Button } from "@/components/ui/button";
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
  if (mode === null) {
    return (
      <section className="prediction-chooser" aria-labelledby="prediction-chooser-title">
        <header className="prediction-chooser-heading">
          <h1 id="prediction-chooser-title">New prediction</h1>
          <p>Choose how you want to start your engineering assessment.</p>
        </header>

        <div
          className="prediction-choice-grid"
          role="group"
          aria-label="Choose a prediction workflow"
        >
          <article className="prediction-choice-card">
            <div className="prediction-choice-art prediction-choice-art-quick">
              <div>
                <p>Start from scratch</p>
                <h2>Quick prediction</h2>
              </div>
              <img
                src="/icons/fluent-emoji-3d/quick-prediction.png"
                alt=""
                aria-hidden="true"
                width={88}
                height={88}
              />
            </div>
            <div className="prediction-choice-copy">
              <p>Enter engineering inputs step by step.</p>
              <p>Choose a project and asset before saving.</p>
            </div>
            <Button
              type="button"
              className="prediction-choice-action prediction-choice-action-primary"
              disabled={!canWrite}
              onClick={() => setMode("quick")}
            >
              Start quick prediction
            </Button>
            {!canWrite && (
              <p className="prediction-choice-permission" role="note">
                Engineering write permission is required to enter or save a new draft.
              </p>
            )}
          </article>

          <article className="prediction-choice-card">
            <div className="prediction-choice-art prediction-choice-art-project">
              <div>
                <p>Work with existing data</p>
                <h2>Project prediction</h2>
              </div>
              <img
                src="/icons/fluent-emoji-3d/project-folder.png"
                alt=""
                aria-hidden="true"
                width={88}
                height={88}
              />
            </div>
            <div className="prediction-choice-copy">
              <p>Choose an existing project and pipeline asset.</p>
              <p>Resume saved scenarios and assessments.</p>
            </div>
            <Button
              type="button"
              variant="outline"
              className="prediction-choice-action prediction-choice-action-secondary"
              onClick={() => setMode("project")}
            >
              Select a project
            </Button>
          </article>
        </div>

        <aside className="prediction-before-you-begin" aria-label="Before you begin">
          <img
            src="/icons/fluent-emoji-3d/assessment-clipboard.png"
            alt=""
            aria-hidden="true"
            width={32}
            height={32}
          />
          <div>
            <h2>Before you begin</h2>
            <p>
              Preparing an assessment does not run a prediction. Execution depends on approved model
              readiness.
            </p>
          </div>
        </aside>
      </section>
    );
  }
  return mode === "quick" ? (
    <QuickPredictionDraft
      organisationId={organisationId}
      active
      onChangeMode={() => setMode(null)}
      onSaved={(selection) => {
        setSaved(selection);
        setMode("project");
      }}
    />
  ) : (
    <div className="space-y-4">
      <div>
        <Button type="button" variant="outline" onClick={() => setMode(null)}>
          Back to modes
        </Button>
      </div>
      <AssessmentWorkspace
        key={`${organisationId}:${saved?.scenarioId ?? initialSelection?.scenarioId ?? ""}`}
        organisationId={organisationId}
        workspace={workspace}
        workspaces={workspaces}
        initialSelection={saved ?? initialSelection}
      />
    </div>
  );
}

export function QuickPredictionDraft({
  organisationId,
  active,
  onChangeMode = () => {},
  onSaved,
}: {
  organisationId: string;
  active: boolean;
  onChangeMode?(): void;
  onSaved(selection: Selection): void;
}) {
  const [name, setName] = useState("");
  const [draft, setDraft] = useState({
    modelInputs: {} as Record<string, string>,
    inputSources: {} as Record<string, string>,
  });
  const [inputMode, setInputMode] = useState<"guided" | "all">("guided");
  const [sourceNotesOpen, setSourceNotesOpen] = useState(false);
  const [activeStage, setActiveStage] = useState(0);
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
    setError("");
  }

  function leaveQuickMode() {
    const hasUnsaved = Boolean(
      name.trim() ||
      Object.values(draft.modelInputs).some((value) => value.trim()) ||
      Object.values(draft.inputSources).some((value) => value.trim()),
    );
    if (hasUnsaved && !window.confirm("Discard this unsaved prediction draft?")) return;
    onChangeMode();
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
  const stageCounts = scenarioInputGroups.map((group) => {
    const present = group.fields.filter((key) => Boolean(draft.modelInputs[key]?.trim())).length;
    const invalid = group.fields.filter((key) => parsed.invalidFields.includes(key)).length;
    return { present, invalid, missing: group.fields.length - present };
  });
  const currentCount = stageCounts[activeStage];
  const activeGroup = scenarioInputGroups[activeStage] ?? scenarioInputGroups[0];
  const completeCount = modelInputSpecification.filter(
    (field) =>
      Boolean(draft.modelInputs[field.name]?.trim()) && !parsed.invalidFields.includes(field.name),
  ).length;
  const stageNames = [...scenarioInputGroups.map((group) => group.title), "Review & save"];
  const canAdvance = Boolean(
    currentCount && currentCount.missing === 0 && currentCount.invalid === 0,
  );
  const goToStage = (next: number) => {
    setInputMode("guided");
    setActiveStage(Math.max(0, Math.min(5, next)));
  };
  return (
    <section
      aria-label="Quick engineering input"
      className={`prediction-workflow${inputMode === "all" ? " prediction-workflow-all-inputs" : ""}`}
    >
      <header className="prediction-workflow-header">
        <div>
          <p className="prediction-workflow-breadcrumb">Predictions / Quick prediction</p>
          <h2>New prediction</h2>
          <p>Enter engineering data in short, guided sections.</p>
        </div>
        <div className="prediction-workflow-header-actions">
          <span className={`prediction-draft-status ${savedSelection ? "is-saved" : ""}`}>
            {savedSelection ? "Draft saved" : "Draft not saved"}
          </span>
          <Button type="button" variant="secondary" onClick={() => goToStage(5)} disabled={saving}>
            Review & save
          </Button>
          <Button type="button" variant="outline" onClick={leaveQuickMode} disabled={saving}>
            Change mode
          </Button>
        </div>
      </header>
      <nav className="prediction-progress" aria-label="Prediction workflow stages">
        {stageNames.map((label, index) => (
          <button
            key={label}
            type="button"
            aria-current={activeStage === index ? "step" : undefined}
            aria-label={`Stage ${index + 1}: ${label}`}
            onClick={() => goToStage(index)}
            className={
              activeStage === index ? "is-active" : index < activeStage ? "is-complete" : ""
            }
          >
            <span className="prediction-progress-number">
              {index < activeStage ? "✓" : index + 1}
            </span>
            <span className="prediction-progress-label">{label}</span>
          </button>
        ))}
      </nav>
      <div className="prediction-workflow-layout">
        <aside
          className="prediction-workflow-rail"
          aria-label={inputMode === "all" ? "Input progress and guidance" : "Input sections"}
        >
          <p className="prediction-rail-label">
            {inputMode === "all" ? "Input progress" : "Workflow"}
          </p>
          {stageNames.map((label, index) => {
            const summary = stageCounts[index];
            return (
              <button
                key={label}
                type="button"
                aria-current={activeStage === index ? "step" : undefined}
                onClick={() => goToStage(index)}
                className={activeStage === index ? "is-active" : ""}
              >
                <span className="prediction-rail-number">{index + 1}</span>
                <span className="prediction-rail-copy">
                  <strong>{label}</strong>
                  <small>
                    {summary
                      ? `${summary.present} of ${scenarioInputGroups[index]?.fields.length ?? 0} inputs`
                      : "Confirm and save"}
                  </small>
                </span>
              </button>
            );
          })}
          <div className="prediction-completion-card">
            <strong>Input progress</strong>
            <b>{completeCount} / 18</b>
            <progress max={18} value={completeCount} aria-label="Input completeness" />
            <small>
              {parsed.invalidFields.length} invalid ·{" "}
              {18 - completeCount - parsed.invalidFields.length} missing
            </small>
          </div>
          <div className="prediction-units-note">
            <strong>Engineering guidance</strong>
            <p>
              Use documented source values. Units and operating ranges are not approved here. Input
              completeness checks data format only; source notes are optional for drafts and follow
              existing requirements for assessment preparation.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSourceNotesOpen(true)}
              disabled={saving}
            >
              Source notes
            </Button>
          </div>
        </aside>
        <div className="prediction-workflow-content">
          <div className="prediction-workflow-mobile-status" aria-live="polite">
            <span>{inputMode === "all" ? "All 18 inputs" : `Step ${activeStage + 1} of 6`}</span>
            <label className="sr-only" htmlFor="prediction-mobile-stage">
              Choose workflow stage
            </label>
            <select
              id="prediction-mobile-stage"
              value={activeStage}
              onChange={(event) => goToStage(Number(event.target.value))}
            >
              {stageNames.map((label, index) => (
                <option key={label} value={index}>
                  {label}
                </option>
              ))}
            </select>
            <span>{completeCount} / 18 values</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="prediction-mobile-source-action"
              onClick={() => setSourceNotesOpen(true)}
              disabled={saving}
            >
              Source notes
            </Button>
          </div>
          {activeStage === 0 && (
            <section className="prediction-analysis-details">
              <h3>
                <ClipboardList aria-hidden="true" /> Analysis details
              </h3>
              <TextField
                id="quick-analysis-name"
                label="Analysis name"
                hint="Optional until the draft is saved"
                width="description"
                maxLength={160}
                value={name}
                disabled={saving}
                onChange={(event) => setName(event.target.value)}
              />
              <p>Choose a project and pipeline asset before saving your draft.</p>
            </section>
          )}
          <section className="prediction-input-panel">
            <div className="prediction-panel-heading">
              <div>
                <h3>
                  {activeStage === 5
                    ? "Review & save"
                    : inputMode === "all"
                      ? "All model inputs"
                      : `${activeGroup.title} inputs`}
                </h3>
                <p>
                  {activeStage === 5
                    ? "Confirm your engineering inputs and choose where to save the draft."
                    : inputMode === "all"
                      ? "All 18 fields are shown because All inputs mode is selected. Return to Guided entry to work one section at a time."
                      : activeGroup.detail}
                </p>
              </div>
            </div>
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
            {activeStage === 5 ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-lg font-semibold">Review engineering inputs</h3>
                  <Button variant="outline" onClick={() => goToStage(0)}>
                    Edit inputs
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">
                  Review all 18 values and source notes below. Missing values may be saved as a
                  draft, but incomplete inputs or missing source notes cannot be prepared as a
                  complete assessment. Units and scientific ranges remain unresolved.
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
                  activeGroup={activeStage < 5 ? activeStage : undefined}
                  mode={inputMode}
                  onModeChange={setInputMode}
                  sourceNotesOpen={sourceNotesOpen}
                  onSourceNotesOpenChange={setSourceNotesOpen}
                  showSourceAction={false}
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
              </>
            )}
          </section>
          {activeStage === 5 && (
            <section
              aria-label="Save draft association"
              className="space-y-4 border-t border-border pt-5"
            >
              <h3 className="font-semibold">Associate and save draft</h3>
              <p className="text-sm text-muted-foreground">
                Select a real project and pipeline asset to persist this analysis. No project or
                asset is created automatically.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <RadixSelectField
                  label="Project"
                  width="select"
                  value={projectId}
                  disabled={saving || projectsLoading}
                  placeholder={projectsLoading ? "Loading projects..." : "Choose a project"}
                  onValueChange={(value) => {
                    setProjectId(value);
                    setAssetId("");
                    setAssets([]);
                  }}
                >
                  {projects.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </RadixSelectField>
                <RadixSelectField
                  label="Pipeline asset"
                  width="select"
                  value={assetId}
                  disabled={saving || !projectId || assetsLoading}
                  placeholder={assetsLoading ? "Loading assets..." : "Choose a pipeline asset"}
                  onValueChange={setAssetId}
                >
                  {assets.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.identifier} · {item.name}
                    </SelectItem>
                  ))}
                </RadixSelectField>
              </div>
              {projectError && (
                <p role="alert" className="text-sm text-destructive">
                  {projectError}{" "}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setRetryProjects((n) => n + 1)}
                  >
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
            </section>
          )}
          <footer className="prediction-workflow-actions">
            <Button
              type="button"
              variant="outline"
              onClick={() => (activeStage === 0 ? leaveQuickMode() : goToStage(activeStage - 1))}
            >
              {activeStage === 0 ? "Back to modes" : "Back"}
            </Button>
            <span>
              {activeStage === 5
                ? "Review all 18 values and source notes"
                : `${activeGroup.fields.length} required values`}
            </span>
            {activeStage < 5 ? (
              <Button
                type="button"
                onClick={() => goToStage(activeStage + 1)}
                disabled={!canAdvance}
              >
                Next: {stageNames[activeStage + 1]}
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() => void save()}
                disabled={saving || projectsLoading || assetsLoading}
              >
                {saving ? "Saving draft..." : "Save draft"}
              </Button>
            )}
          </footer>
        </div>
      </div>
      <ScenarioSourceNotesDialog
        open={sourceNotesOpen}
        onOpenChange={setSourceNotesOpen}
        draft={draft}
        disabled={saving}
        onSourceChange={(key, value) =>
          setDraft((previous) => ({
            ...previous,
            inputSources: { ...previous.inputSources, [key]: value },
          }))
        }
      />
    </section>
  );
}

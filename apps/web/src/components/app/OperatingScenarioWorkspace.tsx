import { useCallback, useEffect, useRef, useState } from "react";
import {
  modelInputSpecification,
  operatingScenarioCreateSchema,
  operatingScenarioDetailSchema,
  operatingScenarioListSchema,
  operatingScenarioRevisionListSchema,
  operatingScenarioUpdateSchema,
  type EngineeringAsset,
  type OperatingScenario,
  type OperatingScenarioSummary,
  type ScenarioModelInputs,
} from "@faip/contracts";
import { AlertTriangle, ArrowLeft, ClipboardList, FileClock, Plus, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScenarioInputEditor } from "@/components/app/ScenarioInputEditor";
import { parseDraftValues } from "@/lib/scenario-draft";
import { dateTime } from "@/lib/engineering";
import { WorkspaceError, workspaceRequest } from "@/lib/workspace-client";

type Props = {
  organisationId: string;
  asset: EngineeringAsset;
  canWrite: boolean;
  initialScenarioId?: string | undefined;
};

type DraftValues = {
  name: string;
  description: string;
  modelInputs: Record<string, string>;
  inputSources: Record<string, string>;
};

const blankDraft = (): DraftValues => ({
  name: "",
  description: "",
  modelInputs: {},
  inputSources: {},
});

function toDraft(scenario: OperatingScenario): DraftValues {
  const inputSources: Record<string, string> = {};
  for (const [name, value] of Object.entries(scenario.inputSources))
    if (value !== undefined) inputSources[name] = value;
  return {
    name: scenario.name,
    description: scenario.description,
    modelInputs: Object.fromEntries(
      Object.entries(scenario.modelInputs).map(([name, value]) => [name, String(value)]),
    ),
    inputSources,
  };
}

function listNames(names: readonly string[]) {
  return names.length ? names.join(", ") : "None";
}

export function OperatingScenarioWorkspace({
  organisationId,
  asset,
  canWrite,
  initialScenarioId,
}: Props) {
  const base = `/organisations/${organisationId}/assets/${asset.id}/scenarios`;
  const initialOpenKey = `${organisationId}:${asset.id}:${initialScenarioId ?? ""}`;
  const initialOpenKeyRef = useRef("");
  const [scenarios, setScenarios] = useState<OperatingScenarioSummary[]>([]);
  const [selected, setSelected] = useState<OperatingScenario | null>(null);
  const [draft, setDraft] = useState<DraftValues>(blankDraft);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [copyOrigin, setCopyOrigin] = useState<{
    id: string;
    name: string;
    version: number;
    descriptionWasShortened: boolean;
  } | null>(null);
  const [showReadiness, setShowReadiness] = useState(false);
  const [revisions, setRevisions] = useState<
    Array<{
      id: string;
      version: number;
      action: "created" | "updated";
      changedAt: string;
      changedByUserId: string;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const savePending = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [issues, setIssues] = useState<string[]>([]);

  const loadScenarios = useCallback(
    async (reportError = true) => {
      setLoading(true);
      setError("");
      try {
        const page = await workspaceRequest(`${base}?limit=100`, operatingScenarioListSchema);
        setScenarios(page.items);
        return true;
      } catch (cause) {
        if (reportError)
          setError(
            cause instanceof WorkspaceError ? cause.message : "Unable to load operating scenarios.",
          );
        return false;
      } finally {
        setLoading(false);
      }
    },
    [base],
  );

  useEffect(() => {
    void loadScenarios();
  }, [loadScenarios]);

  const openScenario = useCallback(
    async (scenarioId: string) => {
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const scenario = await workspaceRequest(
          `${base}/${scenarioId}`,
          operatingScenarioDetailSchema,
        );
        const revisionPage = await workspaceRequest(
          `${base}/${scenarioId}/revisions?limit=20`,
          operatingScenarioRevisionListSchema,
        );
        setSelected(scenario);
        setRevisions(revisionPage.items);
        setDraft(toDraft(scenario));
        setEditing(false);
        setCreating(false);
        setCopyOrigin(null);
        setShowReadiness(false);
        setIssues([]);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Unable to open this draft scenario.");
      } finally {
        setBusy(false);
      }
    },
    [base],
  );

  useEffect(() => {
    if (!initialScenarioId || loading || initialOpenKeyRef.current === initialOpenKey) return;
    initialOpenKeyRef.current = initialOpenKey;
    void openScenario(initialScenarioId);
  }, [initialOpenKey, initialScenarioId, loading, openScenario]);

  function startNew() {
    setSelected(null);
    setRevisions([]);
    setDraft(blankDraft());
    setEditing(true);
    setCreating(true);
    setCopyOrigin(null);
    setShowReadiness(false);
    setIssues([]);
    setError("");
    setNotice("");
  }

  function editSelected() {
    if (!selected) return;
    setDraft(toDraft(selected));
    setEditing(true);
    setCopyOrigin(null);
    setShowReadiness(false);
    setIssues([]);
    setError("");
  }

  function duplicateSelected() {
    if (!selected || !canWrite || busy) return;
    const origin = {
      id: selected.id,
      name: selected.name,
      version: selected.version,
    };
    const originNote = `Copied from ${selected.name} · revision ${selected.version}.`;
    const sourceDescription = selected.description.trim();
    const separator = sourceDescription ? "\n\n" : "";
    const maxCopiedDescriptionLength = 2000 - separator.length - originNote.length;
    const descriptionWasShortened = sourceDescription.length > maxCopiedDescriptionLength;
    const description = `${sourceDescription.slice(0, maxCopiedDescriptionLength)}${separator}${originNote}`;
    const suffix = " (copy)";
    setDraft({
      ...toDraft(selected),
      name: `${selected.name.slice(0, 160 - suffix.length)}${suffix}`,
      description,
    });
    setCopyOrigin({ ...origin, descriptionWasShortened });
    setSelected(null);
    setRevisions([]);
    setEditing(true);
    setCreating(true);
    setShowReadiness(false);
    setIssues([]);
    setError("");
    setNotice("");
  }

  function leaveEditor() {
    setEditing(false);
    setCreating(false);
    setCopyOrigin(null);
    setShowReadiness(false);
    setIssues([]);
    setError("");
    if (!selected) setDraft(blankDraft());
  }

  async function saveDraft() {
    if (!canWrite || busy || savePending.current) return;
    savePending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    setIssues([]);
    const { modelInputs, inputSources, invalidFields } = parseDraftValues(draft);
    if (invalidFields.length) {
      setIssues(invalidFields.map((name) => `${name} has an invalid value type.`));
      setBusy(false);
      savePending.current = false;
      return;
    }
    const candidate = {
      name: draft.name,
      description: draft.description,
      modelInputs,
      inputSources,
    };
    const parsed = creating
      ? operatingScenarioCreateSchema.safeParse(candidate)
      : operatingScenarioUpdateSchema.safeParse({
          ...candidate,
          expectedVersion: selected?.version,
        });
    if (!parsed.success) {
      setIssues(parsed.error.issues.map((issue) => issue.message));
      setBusy(false);
      savePending.current = false;
      return;
    }
    try {
      const saved = await workspaceRequest(
        creating ? base : `${base}/${selected?.id}`,
        operatingScenarioDetailSchema,
        creating ? "POST" : "PATCH",
        parsed.data,
      );
      setSelected(saved);
      setDraft(toDraft(saved));
      setCreating(false);
      setCopyOrigin(null);
      setEditing(false);
      setShowReadiness(true);
      setNotice(`Draft saved as revision ${saved.version}.`);
      const listRefreshed = await loadScenarios(false);
      let historyRefreshed = false;
      try {
        const history = await workspaceRequest(
          `${base}/${saved.id}/revisions?limit=20`,
          operatingScenarioRevisionListSchema,
        );
        setRevisions(history.items);
        historyRefreshed = true;
      } catch {
        setRevisions([]);
      }
      if (!listRefreshed || !historyRefreshed)
        setNotice(
          `Draft saved as revision ${saved.version}, but the list or revision history could not refresh. Reopen the draft to try again.`,
        );
    } catch (cause) {
      setError(
        cause instanceof WorkspaceError
          ? cause.message
          : "Unable to save this operating scenario. Your inputs are retained.",
      );
    } finally {
      savePending.current = false;
      setBusy(false);
    }
  }

  const parsedDraft = parseDraftValues(draft);
  const draftPresent = modelInputSpecification.filter(
    (field) =>
      Boolean(draft.modelInputs[field.name]?.trim()) &&
      !parsedDraft.invalidFields.includes(field.name),
  );
  const draftMissing = modelInputSpecification
    .filter((field) => field.required)
    .filter((field) => !draft.modelInputs[field.name]?.trim());
  const draftSourceNotesMissing = draftPresent.filter(
    (field) => !draft.inputSources[field.name]?.trim(),
  );
  const readiness = selected?.readiness;
  const invalidFields = editing ? parsedDraft.invalidFields : (readiness?.invalidFields ?? []);
  const missingFields = editing
    ? draftMissing.map((field) => field.name)
    : (readiness?.missingFields ?? []);
  const presentCount = editing
    ? draftPresent.length
    : (readiness?.providedInputCount ?? selected?.readiness.providedInputCount ?? 0);
  const unresolvedFields =
    readiness?.unresolvedUnitOrDefinitionFields ??
    modelInputSpecification.map((field) => field.name);
  const unapprovedRangeFields =
    readiness?.unapprovedRangeFields ?? modelInputSpecification.map((field) => field.name);
  const sourceNotesMissing = editing
    ? draftSourceNotesMissing.map((field) => field.name)
    : (readiness?.sourceNotesMissing ?? []);
  const sourceNotes = modelInputSpecification.flatMap((field) => {
    const note = (editing ? draft.inputSources : selected?.inputSources)?.[field.name]?.trim();
    return note ? [{ name: field.name, note }] : [];
  });

  function renderReadinessPanel() {
    return (
      <section
        className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 sm:p-6"
        aria-labelledby="scenario-readiness-heading"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden="true" />
          <div className="min-w-0">
            <h3 id="scenario-readiness-heading" className="font-semibold">
              Assessment readiness — blocked
            </h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              {readiness?.explanation ??
                "Preparation only. Required raw model inputs, approved units and scientific ranges are not yet confirmed."}
            </p>
          </div>
        </div>
        <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-lg border border-border bg-background p-3">
            <dt className="text-xs text-muted-foreground">Required input completeness</dt>
            <dd className="mt-1 font-semibold">{presentCount} / 18 present</dd>
          </div>
          <div className="rounded-lg border border-border bg-background p-3">
            <dt className="text-xs text-muted-foreground">Scientific review</dt>
            <dd className="mt-1 font-semibold">Units and ranges require approval</dd>
          </div>
        </dl>
        <div className="mt-5 grid gap-4 text-sm lg:grid-cols-2">
          <div>
            <h4 className="font-medium">Missing required fields</h4>
            <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">
              {listNames(missingFields)}
            </p>
          </div>
          <div>
            <h4 className="font-medium">Invalid data types</h4>
            <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">
              {listNames(invalidFields)}
            </p>
          </div>
          <div>
            <h4 className="font-medium">
              Unresolved units or definitions ({unresolvedFields.length})
            </h4>
            <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">
              {listNames(unresolvedFields)}
            </p>
          </div>
          <div>
            <h4 className="font-medium">
              Unapproved scientific ranges ({unapprovedRangeFields.length})
            </h4>
            <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">
              {listNames(unapprovedRangeFields)}
            </p>
          </div>
          <div className="lg:col-span-2">
            <h4 className="font-medium">Source / provenance</h4>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Values are user-entered scenario draft data. Optional source notes are not
              independently verified.
              {sourceNotesMissing.length > 0 &&
                ` No source note is attached to: ${listNames(sourceNotesMissing)}.`}
            </p>
            {sourceNotes.length > 0 ? (
              <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                {sourceNotes.map(({ name, note }) => (
                  <div
                    key={name}
                    className="min-w-0 rounded-md border border-border bg-background p-3"
                  >
                    <dt className="font-mono text-xs font-semibold">{name}</dt>
                    <dd className="mt-1 break-words text-xs leading-5">{note}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">No source notes supplied.</p>
            )}
          </div>
        </div>
        <p className="mt-5 border-t border-amber-500/20 pt-4 text-sm font-semibold text-amber-800 dark:text-amber-200">
          Prediction execution is disabled. This draft is not scientifically validated.
        </p>
      </section>
    );
  }

  return (
    <section className="mt-6 space-y-5" aria-labelledby="operating-scenarios-heading">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-teal-700 dark:text-teal">
            Asset configuration workflow
          </p>
          <h2 id="operating-scenarios-heading" className="mt-1 text-xl font-semibold">
            Operating scenarios
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
            Save and resume engineering input drafts for {asset.identifier}. Values are not run
            through the hydrate model.
          </p>
        </div>
        {canWrite && !editing && !selected && (
          <Button onClick={startNew}>
            <Plus aria-hidden="true" /> New scenario draft
          </Button>
        )}
      </header>

      {notice && (
        <p role="status" className="rounded-lg border border-teal/30 bg-teal/5 p-3 text-sm">
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {busy && (
        <p role="status" className="text-sm text-muted-foreground">
          Working with scenario draft…
        </p>
      )}

      {!selected && !editing && (
        <section
          className="overflow-hidden rounded-xl border border-border bg-background"
          aria-label="Scenario draft list"
        >
          <div className="border-b border-border bg-surface-alt px-4 py-3 sm:px-5">
            <h3 className="font-semibold">Saved drafts</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Scenario records are scoped to this asset and workspace.
            </p>
          </div>
          {loading ? (
            <p role="status" className="p-5 text-sm text-muted-foreground">
              Loading scenario drafts…
            </p>
          ) : scenarios.length === 0 ? (
            <div className="p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <ClipboardList
                  className="mt-0.5 size-5 shrink-0 text-teal-700 dark:text-teal"
                  aria-hidden="true"
                />
                <div>
                  <h4 className="font-medium">No operating scenario drafts yet</h4>
                  <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
                    {canWrite
                      ? "Create a draft to record scenario-specific inputs. Empty fields remain missing; FAIP does not insert sample values."
                      : "Draft scenarios for this asset will appear here when an authorised editor creates them."}
                  </p>
                  {canWrite && (
                    <Button className="mt-4" variant="outline" onClick={startNew}>
                      <Plus aria-hidden="true" /> Start a draft
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {scenarios.map((scenario) => (
                <li
                  key={scenario.id}
                  className="flex min-w-0 flex-wrap items-center justify-between gap-4 p-4 sm:px-5"
                >
                  <div className="min-w-0">
                    <h4 className="break-words font-medium">{scenario.name}</h4>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Draft · Revision {scenario.version} · {scenario.providedInputCount}/18 inputs
                      present · Updated {dateTime(scenario.updatedAt)}
                    </p>
                    {scenario.description && (
                      <p className="mt-2 break-words text-sm leading-5 text-muted-foreground">
                        {scenario.description}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void openScenario(scenario.id)}
                  >
                    Resume draft
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {editing && (
        <section
          className="rounded-xl border border-border bg-background p-4 sm:p-6"
          aria-labelledby="scenario-editor-heading"
        >
          <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
                Draft · no model execution
              </p>
              <h3 id="scenario-editor-heading" className="mt-1 text-lg font-semibold">
                {creating ? "Create operating scenario" : "Edit operating scenario"}
              </h3>
            </div>
            <span className="rounded-md border border-border bg-surface-alt px-2.5 py-1 text-xs text-muted-foreground">
              {creating ? "New draft" : `Revision ${selected?.version}`}
            </span>
          </div>
          <div
            className="mb-5 flex flex-wrap gap-2 border-b border-border pb-3"
            role="group"
            aria-label="Scenario draft sections"
          >
            <Button
              type="button"
              aria-pressed={!showReadiness}
              variant={!showReadiness ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setShowReadiness(false)}
            >
              Draft inputs
            </Button>
            <Button
              type="button"
              aria-pressed={showReadiness}
              variant={showReadiness ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setShowReadiness(true)}
            >
              Assessment readiness
            </Button>
          </div>
          <div className="space-y-5">
            {showReadiness ? (
              renderReadinessPanel()
            ) : (
              <>
                {issues.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                  >
                    <p className="font-medium">Check the scenario draft.</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      {issues.map((issue, index) => (
                        <li key={`${index}-${issue}`}>{issue}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="scenario-name">Scenario name</Label>
                    <Input
                      id="scenario-name"
                      maxLength={160}
                      value={draft.name}
                      onChange={(event) =>
                        setDraft((value) => ({ ...value, name: event.target.value }))
                      }
                      disabled={busy}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="scenario-description">Description</Label>
                    <Textarea
                      id="scenario-description"
                      maxLength={2000}
                      rows={2}
                      value={draft.description}
                      onChange={(event) =>
                        setDraft((value) => ({ ...value, description: event.target.value }))
                      }
                      disabled={busy}
                    />
                  </div>
                </div>
                <p className="rounded-lg border border-border bg-surface-alt p-3 text-xs leading-5 text-muted-foreground">
                  The legacy model requires all 18 values. This progressive draft allows omissions
                  while you prepare data. Inputs show raw names and types only; no unit conversion
                  or scientific range validation is applied.
                </p>
                {copyOrigin && (
                  <p className="rounded-lg border border-teal/30 bg-teal/5 p-3 text-sm leading-5">
                    New draft copied from <strong>{copyOrigin.name}</strong>, revision{" "}
                    {copyOrigin.version}. Values and field source notes are copied; the original
                    draft is unchanged. The origin is recorded in this description because the
                    scenario contract has no separate lineage field.
                    {copyOrigin.descriptionWasShortened &&
                      " The original description was shortened to fit the contract limit."}
                  </p>
                )}
                <ScenarioInputEditor
                  draft={draft}
                  invalidFields={parsedDraft.invalidFields}
                  disabled={busy}
                  onValueChange={(name, input) =>
                    setDraft((value) => ({
                      ...value,
                      modelInputs: { ...value.modelInputs, [name]: input },
                    }))
                  }
                  onSourceChange={(name, input) =>
                    setDraft((value) => ({
                      ...value,
                      inputSources: { ...value.inputSources, [name]: input },
                    }))
                  }
                />
                <div className="flex flex-wrap gap-2 border-t border-border pt-5">
                  <Button
                    type="button"
                    disabled={busy || !canWrite}
                    onClick={() => void saveDraft()}
                  >
                    <Save aria-hidden="true" /> {busy ? "Saving…" : "Save draft"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      const original = selected ? toDraft(selected) : blankDraft();
                      if (JSON.stringify(draft) === JSON.stringify(original)) leaveEditor();
                      else setConfirmDiscard(true);
                    }}
                  >
                    Cancel
                  </Button>
                  <Dialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Discard unsaved changes?</DialogTitle>
                        <DialogDescription>
                          Your changes to this draft have not been saved to the workspace.
                        </DialogDescription>
                      </DialogHeader>
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setConfirmDiscard(false)}
                        >
                          Keep editing
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          onClick={() => {
                            setConfirmDiscard(false);
                            leaveEditor();
                          }}
                        >
                          Discard changes
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {selected && !editing && (
        <a
          className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
          href={`/app/workspaces/${organisationId}/assessments?mode=project&projectId=${asset.projectId}&assetId=${asset.id}&scenarioId=${selected.id}`}
        >
          Review for assessment
        </a>
      )}
      {selected && !editing && (
        <section className="space-y-5" aria-labelledby="scenario-detail-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
                Draft · revision {selected.version}
              </p>
              <h3 id="scenario-detail-heading" className="mt-1 break-words text-lg font-semibold">
                {selected.name}
              </h3>
              {selected.description && (
                <p className="mt-1 break-words text-sm text-muted-foreground">
                  {selected.description}
                </p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                Entered by workspace user · last updated {dateTime(selected.updatedAt)} · not
                independently validated
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canWrite && (
                <>
                  <Button variant="outline" onClick={duplicateSelected}>
                    Create from this scenario
                  </Button>
                  <Button variant="outline" onClick={editSelected}>
                    Edit draft
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                onClick={() => {
                  setSelected(null);
                  setShowReadiness(false);
                  setNotice("");
                }}
              >
                <ArrowLeft aria-hidden="true" /> Draft list
              </Button>
            </div>
          </div>
          <div
            className="flex flex-wrap gap-2 border-b border-border pb-3"
            role="group"
            aria-label="Scenario draft sections"
          >
            <Button
              aria-pressed={!showReadiness}
              variant={!showReadiness ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setShowReadiness(false)}
            >
              Draft inputs
            </Button>
            <Button
              aria-pressed={showReadiness}
              variant={showReadiness ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setShowReadiness(true)}
            >
              Assessment readiness
            </Button>
          </div>
          {showReadiness ? (
            renderReadinessPanel()
          ) : (
            <div className="rounded-xl border border-border bg-background p-4 sm:p-5">
              <h4 className="font-semibold">Saved raw inputs</h4>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                No units are displayed because model-owner confirmation is outstanding. Source notes
                are user-entered references.
              </p>
              <dl className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
                {modelInputSpecification.map((field) => {
                  const value = selected.modelInputs[field.name as keyof ScenarioModelInputs];
                  const source = selected.inputSources[field.name as keyof ScenarioModelInputs];
                  return (
                    <div key={field.name} className="min-w-0 rounded-lg border border-border p-3">
                      <dt className="font-mono text-xs font-semibold">{field.name}</dt>
                      <dd className="mt-1 break-words font-mono text-sm">
                        {value === undefined ? (
                          <span className="font-sans text-muted-foreground">Missing</span>
                        ) : (
                          String(value)
                        )}
                      </dd>
                      {source ? (
                        <dd className="mt-2 break-words text-xs text-muted-foreground">
                          Source note: {source}
                        </dd>
                      ) : (
                        <dd className="mt-2 text-xs text-muted-foreground">
                          No source note supplied
                        </dd>
                      )}
                    </div>
                  );
                })}
              </dl>
            </div>
          )}
          <details className="rounded-xl border border-border bg-background p-4">
            <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold focus-visible:outline-2 focus-visible:outline-ring">
              <FileClock className="size-4 text-teal-700 dark:text-teal" aria-hidden="true" /> Saved
              draft history ({revisions.length})
            </summary>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Immutable snapshots record each saved revision. Sensitive scenario values are stored
              in the workspace database and are not written to application logs.
            </p>
            <ol className="mt-3 divide-y divide-border">
              {revisions.map((revision) => (
                <li key={revision.id} className="py-2 text-sm">
                  Revision {revision.version} · {revision.action} · {dateTime(revision.changedAt)}
                </li>
              ))}
            </ol>
          </details>
        </section>
      )}
    </section>
  );
}

import { EngineeringDraft } from "./EngineeringDraft";
import { useRef, useState } from "react";
import {
  pipelineAssetInputSchema,
  projectListSchema,
  type EngineeringAsset,
  type EngineeringProject,
  type PipelineAssetInput,
} from "@faip/contracts";
import { z } from "zod";
import { workspaceRequest } from "@/lib/workspace-client";
import { Button } from "@/components/ui/button";
import { NumberField, SelectField, TextField, TextareaField } from "@/components/ui/fields";

const specificationFields = [
  { name: "lengthM", label: "Length (m)", minimum: 0 },
  { name: "outerDiameterMm", label: "Outer diameter (mm)", minimum: 0 },
  { name: "wallThicknessMm", label: "Wall thickness (mm)", minimum: 0 },
  { name: "designPressureBarg", label: "Design pressure (bar gauge)", minimum: 0 },
  {
    name: "designTemperatureC",
    label: "Design temperature (°C)",
    minimum: -273.15,
  },
  { name: "waterDepthM", label: "Water depth (m)", minimum: 0 },
] as const;

export function AssetForm({
  asset,
  initialProjects,
  selectedProject,
  pinnedProject = false,
  organisationId,
  onSave,
  onSaved,
  onCancel,
  onReload,
}: {
  asset?: EngineeringAsset;
  initialProjects: z.infer<typeof projectListSchema>;
  selectedProject: EngineeringProject | null;
  pinnedProject?: boolean;
  organisationId: string;
  onSave(input: PipelineAssetInput): Promise<EngineeringAsset | void>;
  onSaved?(asset?: EngineeringAsset): void;
  onCancel?(): void;
  onReload(): void;
}) {
  const [projects, setProjects] = useState(initialProjects);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [projectError, setProjectError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<Array<{ path: string; message: string }>>([]);
  const fieldError = (path: string) => issues.find((issue) => issue.path === path)?.message;
  const options =
    selectedProject && !projects.items.some((project) => project.id === selectedProject.id)
      ? [selectedProject, ...projects.items]
      : projects.items;

  return (
    <form
      method="post"
      className="max-w-5xl space-y-6"
      onSubmit={async (event) => {
        event.preventDefault();
        if (submitting.current || busy) return;
        const submittedForm = event.currentTarget;
        const values = new FormData(submittedForm);
        const specifications = Object.fromEntries(
          specificationFields.map((field) => [
            field.name,
            values.get(field.name) === "" ? undefined : Number(values.get(field.name)),
          ]),
        );
        const parsed = pipelineAssetInputSchema.safeParse({
          projectId: values.get("projectId"),
          identifier: values.get("identifier"),
          name: values.get("name"),
          description: values.get("description"),
          assetType: values.get("assetType"),
          status: values.get("status"),
          material: values.get("material"),
          insulation: values.get("insulation"),
          specifications,
        });
        setIssues([]);
        setError("");
        if (!parsed.success) {
          setIssues(
            parsed.error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          );
          return;
        }
        submitting.current = true;
        setBusy(true);
        let savedAsset: EngineeringAsset | undefined;
        let saved = false;
        try {
          savedAsset = (await onSave(parsed.data)) ?? undefined;
          submittedForm.dispatchEvent(new Event("faip-draft-saved"));
          saved = true;
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Unable to save asset.");
        } finally {
          submitting.current = false;
          setBusy(false);
        }
        if (saved) onSaved?.(savedAsset);
      }}
    >
      {issues.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <p className="font-medium">Check the asset details.</p>
          <ul className="mt-2 list-disc pl-4">
            {issues.map((issue, index) => (
              <li key={index}>{issue.message}</li>
            ))}
          </ul>
        </div>
      )}
      <EngineeringDraft kind="asset" />
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <p>{error}</p>
          {asset && (
            <Button type="button" size="sm" variant="outline" className="mt-2" onClick={onReload}>
              Reload saved record (discards unsaved changes)
            </Button>
          )}
        </div>
      )}
      <fieldset className="space-y-5" disabled={busy}>
        <legend className="mb-4 text-sm font-semibold">Asset identification</legend>
        {pinnedProject && selectedProject ? (
          <>
            <SelectField
              id="asset-project"
              label="Project"
              defaultValue={selectedProject.id}
              disabled
              hint="This asset will be associated with the project you opened."
            >
              <option value={selectedProject.id}>{selectedProject.name}</option>
            </SelectField>
            <input type="hidden" name="projectId" value={selectedProject.id} />
          </>
        ) : (
          <SelectField
            id="asset-project"
            label="Project"
            name="projectId"
            defaultValue={asset?.projectId ?? selectedProject?.id ?? ""}
            required
            error={fieldError("projectId")}
            hint="Choose the project this asset belongs to."
          >
            <option value="" disabled></option>
            {options.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </SelectField>
        )}
        {projects.nextCursor && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loadingProjects}
            onClick={async () => {
              setLoadingProjects(true);
              setProjectError("");
              try {
                const next = await workspaceRequest(
                  `/organisations/${organisationId}/projects?limit=100&after=${projects.nextCursor}`,
                  projectListSchema,
                );
                setProjects({
                  items: [...projects.items, ...next.items],
                  nextCursor: next.nextCursor,
                });
              } catch (cause) {
                setProjectError(
                  cause instanceof Error ? cause.message : "Unable to load projects.",
                );
              } finally {
                setLoadingProjects(false);
              }
            }}
          >
            {loadingProjects ? "Loading…" : "Load more project choices"}
          </Button>
        )}
        {projectError && (
          <p role="alert" className="text-sm text-destructive">
            {projectError}
          </p>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            id="asset-identifier"
            name="identifier"
            label="Asset identifier"
            defaultValue={asset?.identifier}
            maxLength={80}
            required
            hint="Unique within this workspace. Letters, numbers, dots, underscores, slashes and hyphens."
            error={fieldError("identifier")}
          />
          <TextField
            id="asset-name"
            name="name"
            label="Asset name"
            defaultValue={asset?.name}
            maxLength={200}
            required
            error={fieldError("name")}
          />
          <SelectField
            id="asset-type"
            name="assetType"
            label="Asset type"
            defaultValue={asset?.assetType ?? "flowline"}
            error={fieldError("assetType")}
          >
            <option value="flowline">Flowline</option>
            <option value="export_pipeline">Export pipeline</option>
            <option value="riser">Riser</option>
            <option value="jumper">Jumper</option>
          </SelectField>
          <SelectField
            id="asset-status"
            name="status"
            label="Status"
            defaultValue={asset?.status ?? "draft"}
            error={fieldError("status")}
          >
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="retired">Retired</option>
          </SelectField>
          <TextField
            id="asset-material"
            name="material"
            label="Material specification"
            defaultValue={asset?.material}
            maxLength={200}
            required
            error={fieldError("material")}
          />
          <TextField
            id="asset-insulation"
            name="insulation"
            label="Insulation specification"
            defaultValue={asset?.insulation}
            maxLength={200}
            hint="Optional. Leave blank if not specified."
            error={fieldError("insulation")}
          />
        </div>
        <TextareaField
          id="asset-description"
          name="description"
          label="Description"
          defaultValue={asset?.description}
          maxLength={2000}
          rows={3}
          error={fieldError("description")}
        />
      </fieldset>
      <fieldset className="space-y-4 border-t border-border pt-5" disabled={busy}>
        <legend className="text-sm font-semibold">Engineering specifications</legend>
        <p className="text-xs leading-5 text-muted-foreground">
          Enter design specifications in the displayed units. These values describe the asset and do
          not establish operating safety.
        </p>
        <div className="grid gap-5 sm:grid-cols-2">
          {specificationFields.map((field) => (
            <NumberField
              key={field.name}
              id={`asset-${field.name}`}
              name={field.name}
              label={field.label}
              step="any"
              min={field.minimum}
              defaultValue={asset?.specifications[field.name]}
              required
              error={fieldError(`specifications.${field.name}`)}
            />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Dimensions and design pressure must be positive. Twice the wall thickness must be less
          than the outer diameter.
        </p>
      </fieldset>
      <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-border bg-background/95 py-3 backdrop-blur">
        {onCancel && (
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={busy || options.length === 0}>
          {busy ? "Saving…" : asset ? "Save asset" : "Create asset"}
        </Button>
      </div>
    </form>
  );
}

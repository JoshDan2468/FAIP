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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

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
  onReload,
}: {
  asset?: EngineeringAsset;
  initialProjects: z.infer<typeof projectListSchema>;
  selectedProject: EngineeringProject | null;
  pinnedProject?: boolean;
  organisationId: string;
  onSave(input: PipelineAssetInput): Promise<void>;
  onReload(): void;
}) {
  const [projects, setProjects] = useState(initialProjects);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [projectError, setProjectError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<Array<{ path: string; message: string }>>([]);
  const options =
    selectedProject && !projects.items.some((project) => project.id === selectedProject.id)
      ? [selectedProject, ...projects.items]
      : projects.items;

  return (
    <form
      method="post"
      className="space-y-6"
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
        try {
          await onSave(parsed.data);
          submittedForm.dispatchEvent(new Event("faip-draft-saved"));
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Unable to save asset.");
        } finally {
          submitting.current = false;
          setBusy(false);
        }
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
            <button
              type="button"
              className="mt-2 font-medium underline underline-offset-4"
              onClick={onReload}
            >
              Reload saved record (discards unsaved changes)
            </button>
          )}
        </div>
      )}
      <fieldset className="space-y-5" disabled={busy}>
        <legend className="mb-4 text-sm font-semibold">Asset identification</legend>
        <div className="space-y-1.5">
          <Label htmlFor="asset-project">Project</Label>
          {pinnedProject && selectedProject ? (
            <>
              <select
                id="asset-project"
                defaultValue={selectedProject.id}
                disabled
                aria-describedby="asset-project-hint"
                className="h-10 w-full rounded-md border border-input bg-surface-alt px-3 text-sm disabled:opacity-100"
              >
                <option value={selectedProject.id}>{selectedProject.name}</option>
              </select>
              <input type="hidden" name="projectId" value={selectedProject.id} />
              <p id="asset-project-hint" className="text-xs text-muted-foreground">
                This asset will be associated with the project you opened.
              </p>
            </>
          ) : (
            <select
              id="asset-project"
              name="projectId"
              defaultValue={asset?.projectId ?? selectedProject?.id ?? ""}
              required
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="" disabled>
                Select a project
              </option>
              {options.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          )}
        </div>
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
          <div className="space-y-1.5">
            <Label htmlFor="asset-identifier">Asset identifier</Label>
            <Input
              id="asset-identifier"
              name="identifier"
              defaultValue={asset?.identifier}
              maxLength={80}
              required
              aria-describedby="asset-identifier-hint"
            />
            <p id="asset-identifier-hint" className="text-xs leading-5 text-muted-foreground">
              Unique within this workspace. Letters, numbers, dots, underscores, slashes and
              hyphens.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="asset-name">Asset name</Label>
            <Input
              id="asset-name"
              name="name"
              defaultValue={asset?.name}
              maxLength={200}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="asset-type">Asset type</Label>
            <select
              id="asset-type"
              name="assetType"
              defaultValue={asset?.assetType ?? "flowline"}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="flowline">Flowline</option>
              <option value="export_pipeline">Export pipeline</option>
              <option value="riser">Riser</option>
              <option value="jumper">Jumper</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="asset-status">Status</Label>
            <select
              id="asset-status"
              name="status"
              defaultValue={asset?.status ?? "draft"}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="retired">Retired</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="asset-material">Material specification</Label>
            <Input
              id="asset-material"
              name="material"
              defaultValue={asset?.material}
              maxLength={200}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="asset-insulation">Insulation specification</Label>
            <Input
              id="asset-insulation"
              name="insulation"
              defaultValue={asset?.insulation}
              maxLength={200}
            />
            <p className="text-xs text-muted-foreground">Optional. Leave blank if not specified.</p>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="asset-description">Description</Label>
          <Textarea
            id="asset-description"
            name="description"
            defaultValue={asset?.description}
            maxLength={2000}
            rows={3}
          />
        </div>
      </fieldset>
      <fieldset className="space-y-4 border-t border-border pt-5" disabled={busy}>
        <legend className="text-sm font-semibold">Engineering specifications</legend>
        <p className="text-xs leading-5 text-muted-foreground">
          Enter design specifications in the displayed units. These values describe the asset and do
          not establish operating safety.
        </p>
        <div className="grid gap-5 sm:grid-cols-2">
          {specificationFields.map((field) => (
            <div key={field.name} className="space-y-1.5">
              <Label htmlFor={`asset-${field.name}`}>{field.label}</Label>
              <Input
                id={`asset-${field.name}`}
                name={field.name}
                type="number"
                step="any"
                min={field.minimum}
                defaultValue={asset?.specifications[field.name]}
                required
                aria-invalid={issues.some((issue) => issue.path === `specifications.${field.name}`)}
              />
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Dimensions and design pressure must be positive. Twice the wall thickness must be less
          than the outer diameter.
        </p>
      </fieldset>
      <Button type="submit" disabled={busy || options.length === 0}>
        {busy ? "Saving…" : asset ? "Save asset" : "Create asset"}
      </Button>
    </form>
  );
}

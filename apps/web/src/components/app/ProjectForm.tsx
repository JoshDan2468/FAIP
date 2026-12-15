import { EngineeringDraft } from "./EngineeringDraft";
import { useRef, useState } from "react";
import { projectInputSchema, type EngineeringProject, type ProjectInput } from "@faip/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function ProjectForm({
  project,
  onSave,
  onReload,
}: {
  project?: EngineeringProject;
  onSave(input: ProjectInput): Promise<void>;
  onReload(): void;
}) {
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  return (
    <form
      method="post"
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        if (submitting.current) return;
        const submittedForm = event.currentTarget;
        const values = new FormData(submittedForm);
        const parsed = projectInputSchema.safeParse({
          name: values.get("name"),
          description: values.get("description"),
          status: values.get("status"),
        });
        if (!parsed.success) {
          setError(parsed.error.issues.map((issue) => issue.message).join(" "));
          return;
        }
        submitting.current = true;
        setBusy(true);
        setError("");
        try {
          await onSave(parsed.data);
          submittedForm.dispatchEvent(new Event("faip-draft-saved"));
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Unable to save project.");
        } finally {
          submitting.current = false;
          setBusy(false);
        }
      }}
    >
      <EngineeringDraft kind="project" />
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <p>{error}</p>
          {project && (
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
        <div className="space-y-1.5">
          <Label htmlFor="project-name">Project name</Label>
          <Input
            id="project-name"
            name="name"
            defaultValue={project?.name}
            maxLength={200}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="project-status">Status</Label>
          <select
            id="project-status"
            name="status"
            defaultValue={project?.status ?? "draft"}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="project-description">Description</Label>
          <Textarea
            id="project-description"
            name="description"
            defaultValue={project?.description}
            maxLength={2000}
            rows={4}
          />
          <p className="text-xs text-muted-foreground">Optional · up to 2,000 characters.</p>
        </div>
      </fieldset>
      <Button type="submit" disabled={busy}>
        {busy ? "Saving…" : project ? "Save project" : "Create project"}
      </Button>
    </form>
  );
}

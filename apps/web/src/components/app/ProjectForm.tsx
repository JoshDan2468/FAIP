import { EngineeringDraft } from "./EngineeringDraft";
import { useRef, useState } from "react";
import { projectInputSchema, type EngineeringProject, type ProjectInput } from "@faip/contracts";
import { Button } from "@/components/ui/button";
import { SelectField, TextField, TextareaField } from "@/components/ui/fields";

export function ProjectForm({
  project,
  onSave,
  onReload,
  onSaved,
  onCancel,
}: {
  project?: EngineeringProject;
  onSave(input: ProjectInput): Promise<void>;
  onReload?(): void;
  onSaved?(): void;
  onCancel?(): void;
}) {
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<Array<{ path: string; message: string }>>([]);
  const fieldError = (name: string) => issues.find((issue) => issue.path === name)?.message;
  return (
    <form
      method="post"
      className="max-w-2xl space-y-5"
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
        setError("");
        setIssues([]);
        let saved = false;
        try {
          await onSave(parsed.data);
          submittedForm.dispatchEvent(new Event("faip-draft-saved"));
          saved = true;
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Unable to save project.");
        } finally {
          submitting.current = false;
          setBusy(false);
        }
        if (saved) onSaved?.();
      }}
    >
      <EngineeringDraft kind="project" />
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <p>{error}</p>
          {project && onReload && (
            <Button type="button" size="sm" variant="outline" className="mt-2" onClick={onReload}>
              Reload saved record (discards unsaved changes)
            </Button>
          )}
        </div>
      )}
      <fieldset className="space-y-5" disabled={busy}>
        <TextField
          id="project-name"
          label="Project name"
          name="name"
          defaultValue={project?.name}
          maxLength={200}
          required
          error={fieldError("name")}
        />
        <SelectField
          id="project-status"
          name="status"
          label="Status"
          defaultValue={project?.status ?? "draft"}
          error={fieldError("status")}
        >
          <option value="draft">Draft</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </SelectField>
        <TextareaField
          id="project-description"
          name="description"
          label="Description"
          defaultValue={project?.description}
          maxLength={2000}
          rows={4}
          hint="Optional · up to 2,000 characters."
          error={fieldError("description")}
        />
      </fieldset>
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : project ? "Save project" : "Create project"}
        </Button>
      </div>
    </form>
  );
}

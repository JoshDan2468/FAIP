import { useCallback, useRef, useState, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";
import { projectSchema, type ProjectInput } from "@faip/contracts";
import { workspaceRequest } from "@/lib/workspace-client";
import { feedback } from "@/lib/feedback";
import { ProjectForm } from "@/components/app/ProjectForm";
import { ProjectCreateContext } from "@/components/app/ProjectCreateContext";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function ProjectCreateProvider({
  organisationId,
  children,
}: {
  organisationId: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLElement | null>(null);
  const openProjectCreate = useCallback((trigger?: HTMLElement | null) => {
    triggerRef.current =
      trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setOpen(true);
  }, []);
  const close = useCallback(() => setOpen(false), []);

  async function saveProject(input: ProjectInput) {
    const saved = await workspaceRequest(
      `/organisations/${organisationId}/projects`,
      projectSchema,
      "POST",
      input,
    );
    feedback.success("project-create", `Project created as revision ${saved.version}.`);
    try {
      await router.invalidate();
    } catch {
      feedback.warning(
        "project-create",
        "Project created, but the page could not refresh. Reload to view it.",
      );
    }
  }

  return (
    <ProjectCreateContext.Provider value={{ openProjectCreate }}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        {open && (
          <DialogContent
            className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[560px] overflow-y-auto rounded-2xl"
            onCloseAutoFocus={(event) => {
              if (!triggerRef.current?.isConnected) return;
              event.preventDefault();
              triggerRef.current.focus();
              triggerRef.current = null;
            }}
          >
            <DialogHeader className="pr-8">
              <DialogTitle>Create project</DialogTitle>
              <DialogDescription>
                Add a project to organise its pipeline assets and engineering records.
              </DialogDescription>
            </DialogHeader>
            <ProjectForm onSave={saveProject} onSaved={close} onCancel={close} />
          </DialogContent>
        )}
      </Dialog>
    </ProjectCreateContext.Provider>
  );
}

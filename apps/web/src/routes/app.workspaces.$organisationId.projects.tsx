import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { projectSchema, type ProjectInput } from "@faip/contracts";
import { getProjects, engineeringSearchSchema, dateTime } from "@/lib/engineering";
import { workspaceRequest, emptyResponse, WorkspaceError } from "@/lib/workspace-client";
import { feedback } from "@/lib/feedback";
import { refreshAfterProjectEdit } from "@/lib/project-edit-refresh";
import { Route as WorkspaceRoute } from "./app.workspaces.$organisationId";
import { Button } from "@/components/ui/button";
import { ProjectForm } from "@/components/app/ProjectForm";
import { useProjectCreate } from "@/components/app/ProjectCreateContext";
import { ProjectAssetsSection } from "@/components/app/ProjectAssetsSection";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  EngineeringHeader,
  EngineeringEmpty,
  EngineeringError,
  RecordHistory,
  RecordMetadata,
} from "@/components/app/Engineering";

export const Route = createFileRoute("/app/workspaces/$organisationId/projects")({
  validateSearch: engineeringSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ params, deps }) =>
    getProjects({ data: { organisationId: params.organisationId, ...deps } }),
  staleTime: 0,
  gcTime: 0,
  head: () => ({ meta: [{ title: "Projects: FAIP" }] }),
  pendingComponent: () => (
    <p role="status" className="py-8 text-sm text-muted-foreground">
      Loading projects…
    </p>
  ),
  errorComponent: EngineeringError,
  component: Projects,
});

function Projects() {
  const { page, record, revisions, assets } = Route.useLoaderData();
  const { workspace } = WorkspaceRoute.useLoaderData();
  const { organisationId } = Route.useParams();
  const search = Route.useSearch();
  const router = useRouter();
  const navigate = Route.useNavigate();
  const { openProjectCreate } = useProjectCreate();
  const [editing, setEditing] = useState(false);
  const [refreshAfterEdit, setRefreshAfterEdit] = useState(false);
  const [restoreEditFocus, setRestoreEditFocus] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deletePending = useRef(false);
  const [deleteError, setDeleteError] = useState("");
  const canWrite = workspace.permissions.includes("engineering.write");
  const canDelete = workspace.permissions.includes("engineering.delete");
  const base = `/organisations/${organisationId}/projects`;

  useEffect(() => {
    if (!refreshAfterEdit) return;
    setRefreshAfterEdit(false);
    void refreshAfterProjectEdit(
      () => router.invalidate(),
      () => {
        feedback.warning(
          "project-save",
          "Project saved, but the page could not refresh. Reload to view it.",
        );
      },
    );
  }, [refreshAfterEdit, router]);

  useEffect(() => {
    if (!restoreEditFocus || editing) return;
    setRestoreEditFocus(false);
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>("#project-edit-trigger")?.focus();
    });
  }, [editing, restoreEditFocus]);

  useEffect(() => {
    if (!search.create) return;
    openProjectCreate();
    void navigate({ search: { after: search.after } });
  }, [navigate, openProjectCreate, search.after, search.create]);

  async function save(input: ProjectInput) {
    if (!record) throw new Error("This project is no longer available. Reload and try again.");
    const saved = await workspaceRequest(`${base}/${record.id}`, projectSchema, "PATCH", {
      ...input,
      expectedVersion: record.version,
    });
    feedback.success("project-save", `Project saved as revision ${saved.version}.`);
  }

  return (
    <>
      <EngineeringHeader
        title="Projects"
        description="Organise pipeline assets and prediction history."
      >
        {canWrite && (
          <Button onClick={(event) => openProjectCreate(event.currentTarget)}>
            Create project
          </Button>
        )}
      </EngineeringHeader>
      {!canWrite && (
        <p className="mb-5 text-sm text-muted-foreground">
          Your workspace role provides read only access to engineering records.
        </p>
      )}
      {record ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setEditing(false);
              setConfirmDelete(false);
              setDeleteError("");
              void navigate({ search: { after: search.after } }).then(() => {
                requestAnimationFrame(() => {
                  document
                    .querySelector<HTMLElement>(`[data-project-details-trigger="${record.id}"]`)
                    ?.focus();
                });
              });
            }
          }}
        >
          <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto sm:rounded-2xl">
            <DialogHeader className="pr-8">
              <DialogTitle>Project details</DialogTitle>
              <DialogDescription>
                Saved information and records for {record.name}.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4 pr-8">
              <div className="flex min-w-0 items-start gap-3">
                <img
                  src="/icons/fluent-emoji-3d/projects-briefcase.png"
                  alt=""
                  aria-hidden="true"
                  width={44}
                  height={44}
                  className="shrink-0 object-contain"
                />
                <div className="min-w-0">
                  <h3 className="break-words text-lg font-semibold">{record.name}</h3>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                    {record.description || "No description entered."}
                  </p>
                </div>
              </div>
              <span className="rounded-md border border-border bg-surface-alt px-2.5 py-1 text-xs capitalize">
                {record.status} · Revision {record.version}
              </span>
            </div>
            {!editing && (canWrite || canDelete) && (
              <div className="flex flex-wrap gap-2">
                {canWrite && (
                  <Button id="project-edit-trigger" onClick={() => setEditing(true)}>
                    Edit project
                  </Button>
                )}
                {canDelete && (
                  <Button variant="outline" onClick={() => setConfirmDelete(true)}>
                    <Trash2 aria-hidden="true" /> Delete project
                  </Button>
                )}
              </div>
            )}
            {editing && canWrite ? (
              <ProjectForm
                key={`project-form-${record.id}-${record.version}`}
                project={record}
                onSave={save}
                onSaved={() => {
                  setEditing(false);
                  setRefreshAfterEdit(true);
                  setRestoreEditFocus(true);
                }}
                onCancel={() => {
                  setEditing(false);
                  setRestoreEditFocus(true);
                }}
                onReload={() => void router.invalidate()}
              />
            ) : (
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Project name</dt>
                  <dd className="mt-1 font-medium">{record.name}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Status</dt>
                  <dd className="mt-1 capitalize">{record.status}</dd>
                </div>
              </dl>
            )}
            <RecordMetadata record={record} displayActorNames />
            {assets && (
              <ProjectAssetsSection
                key={record.id}
                organisationId={organisationId}
                project={record}
                initialPage={assets}
                projects={page}
                canWrite={canWrite}
              />
            )}
            {revisions && (
              <RecordHistory
                key={`project-history-${record.id}-${record.version}`}
                initial={revisions}
                path={`${base}/${record.id}/revisions`}
                displayActorNames
              />
            )}
            {canDelete && (
              <Dialog
                open={confirmDelete}
                onOpenChange={(open) => !deleting && setConfirmDelete(open)}
              >
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Delete project?</DialogTitle>
                    <DialogDescription>
                      Delete this project from the active register? Its revision history will be
                      retained. Move or delete all linked asset records before deleting a project.
                    </DialogDescription>
                  </DialogHeader>
                  {deleteError && (
                    <p role="alert" className="mt-3 text-sm text-destructive">
                      {deleteError}
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      variant="destructive"
                      disabled={deleting}
                      onClick={async () => {
                        if (deletePending.current) return;
                        deletePending.current = true;
                        setDeleting(true);
                        setDeleteError("");
                        try {
                          await workspaceRequest(`${base}/${record.id}`, emptyResponse, "DELETE", {
                            expectedVersion: record.version,
                          });
                          setConfirmDelete(false);
                          feedback.success(
                            "project-delete",
                            "Project deleted. Revision history is retained.",
                          );
                          try {
                            await navigate({ search: { after: search.after } });
                            await router.invalidate();
                          } catch {
                            feedback.warning(
                              "project-delete",
                              "Project deleted, but the register could not refresh. Reload to view it.",
                            );
                          }
                        } catch (cause) {
                          setDeleteError(
                            cause instanceof WorkspaceError
                              ? cause.message
                              : "Unable to delete project.",
                          );
                        } finally {
                          deletePending.current = false;
                          setDeleting(false);
                        }
                      }}
                    >
                      {deleting ? "Deleting…" : "Confirm deletion"}
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={deleting}
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            )}
          </DialogContent>
        </Dialog>
      ) : (
        <>
          <section className="engineering-register-panel" aria-label="Project register">
            <div className="engineering-register-heading">
              <h2>All projects</h2>
              <span className="engineering-record-count">
                {page.items.length} {page.items.length === 1 ? "project" : "projects"}
                {page.nextCursor ? " on this page" : ""}
              </span>
            </div>
            {page.items.length === 0 ? (
              <EngineeringEmpty
                title="No projects yet"
                icon="projects-briefcase.png"
                page
                className="is-compact-register-empty"
              >
                {canWrite
                  ? "Your saved engineering projects will appear here."
                  : "Projects created by your engineering team will appear here."}
                {canWrite && (
                  <Button
                    className="mt-4"
                    variant="outline"
                    size="sm"
                    onClick={(event) => openProjectCreate(event.currentTarget)}
                  >
                    Create project
                  </Button>
                )}
              </EngineeringEmpty>
            ) : (
              <ul className="engineering-project-register-list">
                {page.items.map((project) => (
                  <li key={project.id} className="engineering-project-register-row">
                    <img
                      src="/icons/fluent-emoji-3d/projects-briefcase.png"
                      alt=""
                      aria-hidden="true"
                      width={44}
                      height={44}
                      className="shrink-0 object-contain"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="break-words text-sm font-semibold">{project.name}</h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                        {project.description || "No description entered."}
                      </p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Updated {dateTime(project.updatedAt)} · Revision {project.version}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                      <span className="rounded-md bg-surface-alt px-2.5 py-1 text-xs capitalize">
                        {project.status}
                      </span>
                      <Button asChild size="sm" variant="outline">
                        <Link
                          data-project-details-trigger={project.id}
                          to="/app/workspaces/$organisationId/projects"
                          params={{ organisationId }}
                          search={{ id: project.id }}
                        >
                          Details
                        </Link>
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {page.nextCursor && (
            <Button asChild variant="outline" className="mt-5">
              <Link
                to="/app/workspaces/$organisationId/projects"
                params={{ organisationId }}
                search={{ after: page.nextCursor }}
              >
                Next page
              </Link>
            </Button>
          )}
          {search.after && (
            <Button asChild variant="ghost" className="mt-5">
              <Link
                to="/app/workspaces/$organisationId/projects"
                params={{ organisationId }}
                search={{}}
              >
                First page
              </Link>
            </Button>
          )}
        </>
      )}
    </>
  );
}

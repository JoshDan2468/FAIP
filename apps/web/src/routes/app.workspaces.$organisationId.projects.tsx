import { useRef, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Plus, ArrowUpRight, Trash2 } from "lucide-react";
import { projectSchema, type ProjectInput } from "@faip/contracts";
import { getProjects, engineeringSearchSchema, dateTime } from "@/lib/engineering";
import { workspaceRequest, emptyResponse, WorkspaceError } from "@/lib/workspace-client";
import { feedback } from "@/lib/feedback";
import { Route as WorkspaceRoute } from "./app.workspaces.$organisationId";
import { Button } from "@/components/ui/button";
import { ProjectForm } from "@/components/app/ProjectForm";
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
  BackButton,
} from "@/components/app/Engineering";

export const Route = createFileRoute("/app/workspaces/$organisationId/projects")({
  validateSearch: engineeringSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ params, deps }) =>
    getProjects({ data: { organisationId: params.organisationId, ...deps } }),
  staleTime: 0,
  gcTime: 0,
  head: () => ({ meta: [{ title: "Projects — FAIP" }] }),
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
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deletePending = useRef(false);
  const [deleteError, setDeleteError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const canWrite = workspace.permissions.includes("engineering.write");
  const canDelete = workspace.permissions.includes("engineering.delete");
  const base = `/organisations/${organisationId}/projects`;

  async function save(input: ProjectInput) {
    const saved = await workspaceRequest(
      record && !creating ? `${base}/${record.id}` : base,
      projectSchema,
      record && !creating ? "PATCH" : "POST",
      record && !creating ? { ...input, expectedVersion: record.version } : input,
    );
    setCreating(false);
    setNotice("");
    feedback.success("project-save", `Project saved as revision ${saved.version}.`);
    try {
      await navigate({ search: { id: saved.id } });
      await router.invalidate();
    } catch {
      feedback.warning(
        "project-save",
        "Project saved, but the page could not refresh. Reload to view it.",
      );
    }
  }

  return (
    <>
      <EngineeringHeader
        title="Projects"
        description="Organise pipeline assets into engineering projects. Every saved change creates a revision."
      >
        {canWrite && !creating && (
          <Button
            onClick={() => {
              setCreating(true);
              setConfirmDelete(false);
              setNotice("");
            }}
          >
            <Plus aria-hidden="true" /> New project
          </Button>
        )}
      </EngineeringHeader>
      {notice && (
        <p role="status" className="mb-5 rounded-lg border border-teal/30 bg-teal/5 p-3 text-sm">
          {notice}
        </p>
      )}
      {!canWrite && (
        <p className="mb-5 text-sm text-muted-foreground">
          Your workspace role provides read-only access to engineering records.
        </p>
      )}
      {creating || record ? (
        <>
          <BackButton
            onClick={() => {
              setCreating(false);
              setConfirmDelete(false);
              setDeleteError("");
              void navigate({ search: {} });
            }}
          />
          <section className="rounded-xl border border-border bg-background p-5 sm:p-8">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <h3 className="break-words text-lg font-semibold">
                {creating ? "Create project" : record?.name}
              </h3>
              {record && !creating && (
                <span className="rounded-md border border-border bg-surface-alt px-2.5 py-1 text-xs capitalize">
                  {record.status} · Revision {record.version}
                </span>
              )}
            </div>
            {canWrite ? (
              <ProjectForm
                key={creating ? "new" : `${record?.id}-${record?.version}-${reloadKey}`}
                {...(!creating && record ? { project: record } : {})}
                onSave={save}
                onReload={() => {
                  void router.invalidate().then(() => setReloadKey((value) => value + 1));
                }}
              />
            ) : (
              record && (
                <dl className="grid gap-4 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Project name</dt>
                    <dd className="mt-1 font-medium">{record.name}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Description</dt>
                    <dd className="mt-1 whitespace-pre-wrap">
                      {record.description || "No description entered."}
                    </dd>
                  </div>
                </dl>
              )
            )}
            {record && !creating && (
              <>
                <RecordMetadata record={record} displayActorNames />
              </>
            )}
          </section>
          {record && assets && !creating && (
            <ProjectAssetsSection
              key={record.id}
              organisationId={organisationId}
              project={record}
              initialPage={assets}
              canWrite={canWrite}
            />
          )}
          {record && revisions && !creating && (
            <RecordHistory
              key={`${record.id}-${record.version}`}
              initial={revisions}
              path={`${base}/${record.id}/revisions`}
              displayActorNames
            />
          )}
          {record && canDelete && !creating && (
            <section className="mt-6 border-t border-border pt-5">
              <Button variant="outline" onClick={() => setConfirmDelete(true)}>
                <Trash2 aria-hidden="true" /> Delete project
              </Button>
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
                          setNotice("Project deleted. Revision history is retained.");
                          try {
                            await navigate({ search: {} });
                            await router.invalidate();
                          } catch {
                            feedback.warning(
                              "project-delete",
                              "Project deleted, but the page could not refresh. Reload to view the register.",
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
            </section>
          )}
        </>
      ) : (
        <>
          {page.items.length === 0 ? (
            <EngineeringEmpty title="No projects yet">
              {canWrite
                ? "Create a project to begin organising your pipeline assets and their engineering specifications."
                : "Projects created by your engineering team will appear here."}
            </EngineeringEmpty>
          ) : (
            <section
              className="overflow-hidden rounded-xl border border-border bg-background"
              aria-label="Project register"
            >
              <div className="flex items-center justify-between border-b border-border bg-surface-alt px-5 py-3 text-xs text-muted-foreground">
                <span>Project register</span>
                <span>{page.items.length} on this page</span>
              </div>
              <ul className="divide-y divide-border">
                {page.items.map((project) => (
                  <li key={project.id}>
                    <Link
                      to="/app/workspaces/$organisationId/projects"
                      params={{ organisationId }}
                      search={{ id: project.id }}
                      className="flex items-center justify-between gap-4 px-5 py-5 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                    >
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold">{project.name}</p>
                        <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                          {project.description || "No description entered."}
                        </p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Updated {dateTime(project.updatedAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="hidden text-xs text-muted-foreground sm:block">
                          Rev {project.version}
                        </span>
                        <span className="rounded-md bg-surface-alt px-2 py-1 text-xs capitalize">
                          {project.status}
                        </span>
                        <ArrowUpRight className="size-4 text-primary" aria-hidden="true" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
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

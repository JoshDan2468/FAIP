import { useContext, useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import {
  pipelineAssetSchema,
  type EngineeringAsset,
  type PipelineAssetInput,
} from "@faip/contracts";
import { getAssets, engineeringSearchSchema } from "@/lib/engineering";
import { workspaceRequest, emptyResponse, WorkspaceError } from "@/lib/workspace-client";
import { feedback } from "@/lib/feedback";
import { AssetCreateContext } from "@/components/app/AssetCreateContext";
import { Route as WorkspaceRoute } from "./app.workspaces.$organisationId";
import { Button } from "@/components/ui/button";
import { AssetForm } from "@/components/app/AssetForm";
import { OperatingScenarioWorkspace } from "@/components/app/OperatingScenarioWorkspace";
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
  RecordMetadata,
  RecordHistory,
} from "@/components/app/Engineering";

export const Route = createFileRoute("/app/workspaces/$organisationId/assets")({
  validateSearch: engineeringSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ params, deps }) =>
    getAssets({ data: { organisationId: params.organisationId, ...deps } }),
  staleTime: 0,
  gcTime: 0,
  head: () => ({ meta: [{ title: "Pipeline Assets: FAIP" }] }),
  pendingComponent: () => (
    <p role="status" className="py-8 text-sm text-muted-foreground">
      Loading pipeline assets…
    </p>
  ),
  errorComponent: EngineeringError,
  component: Assets,
});

function Assets() {
  const { page, record, revisions, projects, selectedProject, assetProjects } =
    Route.useLoaderData();
  const { workspace } = WorkspaceRoute.useLoaderData();
  const { organisationId } = Route.useParams();
  const search = Route.useSearch();
  const router = useRouter();
  const navigate = useNavigate({ from: Route.fullPath });
  const assetCreate = useContext(AssetCreateContext);
  const [editing, setEditing] = useState(false);
  const [refreshAfterEdit, setRefreshAfterEdit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deletePending = useRef(false);
  const [deleteError, setDeleteError] = useState("");
  const legacyCreateKey = useRef("");
  const canWrite = workspace.permissions.includes("engineering.write");
  const canDelete = workspace.permissions.includes("engineering.delete");
  const canPreparePrediction = workspace.permissions.includes("engineering.read") && canWrite;
  const base = "/organisations/" + organisationId + "/assets";
  const assetSection = search.section ?? "configuration";

  useEffect(() => {
    if (!refreshAfterEdit) return;
    setRefreshAfterEdit(false);
    void router.invalidate().catch(() => {
      feedback.warning(
        "asset-edit",
        "Asset saved, but the page could not refresh. Reload to view it.",
      );
    });
  }, [refreshAfterEdit, router]);

  useEffect(() => {
    if (!search.create || !canWrite || projects.items.length === 0 || !assetCreate) return;
    const key = organisationId + ":" + (search.projectId ?? "all");
    if (legacyCreateKey.current === key) return;
    legacyCreateKey.current = key;
    assetCreate.openAssetCreate({ projects, selectedProject });
    void navigate({
      search: {
        ...(search.after ? { after: search.after } : {}),
        ...(search.projectId ? { projectId: search.projectId } : {}),
      },
    });
  }, [
    assetCreate,
    canWrite,
    navigate,
    organisationId,
    projects,
    search.after,
    search.create,
    search.projectId,
    selectedProject,
  ]);

  async function save(input: PipelineAssetInput): Promise<EngineeringAsset> {
    if (!record) throw new Error("The asset to edit is no longer available.");
    const saved = await workspaceRequest(base + "/" + record.id, pipelineAssetSchema, "PATCH", {
      ...input,
      expectedVersion: record.version,
    });
    feedback.success("asset-edit", "Asset saved as revision " + saved.version + ".");
    return saved;
  }

  function closeDetails() {
    setEditing(false);
    setConfirmDelete(false);
    setDeleteError("");
    void navigate({
      search: {
        ...(search.after ? { after: search.after } : {}),
        ...(search.projectId ? { projectId: search.projectId } : {}),
      },
    });
  }

  return (
    <>
      <EngineeringHeader
        title="Pipeline assets"
        description="Manage pipeline specifications within a project."
      >
        {canWrite && assetCreate && (
          <Button
            disabled={projects.items.length === 0}
            onClick={(event) =>
              assetCreate.openAssetCreate({
                projects,
                selectedProject,
                trigger: event.currentTarget,
              })
            }
          >
            <Plus aria-hidden="true" /> Add pipeline asset
          </Button>
        )}
      </EngineeringHeader>

      {!canWrite && (
        <p className="mb-5 text-sm text-muted-foreground">
          Your workspace role provides read-only access to engineering records.
        </p>
      )}

      {projects.items.length === 0 ? (
        <EngineeringEmpty title="Create a project first" icon="pipeline-flow.svg" page>
          <span>
            Assets belong to a project.{" "}
            {canWrite
              ? "Create a project to begin organising its pipeline specifications."
              : "A project must be created by your engineering team before assets can be registered."}
          </span>
          {canWrite && (
            <Button asChild className="mt-4" variant="outline" size="sm">
              <Link
                to="/app/workspaces/$organisationId/projects"
                params={{ organisationId }}
                search={{}}
              >
                View projects
              </Link>
            </Button>
          )}
        </EngineeringEmpty>
      ) : page.items.length === 0 ? (
        <EngineeringEmpty title="No pipeline assets yet" icon="pipeline-flow.svg" page>
          {canWrite
            ? "Add a pipeline asset to a project to keep its specifications and engineering records together."
            : "Pipeline assets registered by your engineering team will appear here."}
        </EngineeringEmpty>
      ) : (
        <section className="space-y-3" aria-label="Pipeline asset register">
          {page.items.map((asset) => {
            const projectName =
              asset.projectId === selectedProject?.id
                ? selectedProject.name
                : (assetProjects.find((project) => project.id === asset.projectId)?.name ??
                  "Project details unavailable");
            return (
              <article
                key={asset.id}
                className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-background p-4 sm:flex-row sm:items-center sm:gap-5 sm:px-5"
              >
                <img
                  src="/icons/fluent-emoji-3d/pipeline-flow.svg"
                  alt=""
                  aria-hidden="true"
                  width={44}
                  height={44}
                  className="shrink-0 object-contain"
                />
                <div className="min-w-0 flex-1">
                  <p className="break-all font-mono text-xs font-medium text-primary">
                    {asset.identifier}
                  </p>
                  <h3 className="mt-1 break-words text-sm font-semibold">{asset.name}</h3>
                  <p className="mt-1 break-words text-xs text-muted-foreground">
                    {projectName} ·{" "}
                    <span className="capitalize">{asset.assetType.replaceAll("_", " ")}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                  <span className="rounded-md bg-surface-alt px-2.5 py-1 text-xs capitalize">
                    {asset.status}
                  </span>
                  <span className="text-xs text-muted-foreground">Revision {asset.version}</span>
                  <Button asChild size="sm" variant="outline">
                    <Link
                      data-asset-details-trigger={asset.id}
                      to="/app/workspaces/$organisationId/assets"
                      params={{ organisationId }}
                      search={{
                        id: asset.id,
                        projectId: asset.projectId,
                        ...(search.after ? { after: search.after } : {}),
                      }}
                    >
                      Details
                    </Link>
                  </Button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {page.nextCursor && (
        <Button asChild variant="outline" className="mt-5">
          <Link
            to="/app/workspaces/$organisationId/assets"
            params={{ organisationId }}
            search={{
              after: page.nextCursor,
              ...(search.projectId ? { projectId: search.projectId } : {}),
            }}
          >
            Next page
          </Link>
        </Button>
      )}
      {search.after && (
        <Button asChild variant="ghost" className="mt-5">
          <Link
            to="/app/workspaces/$organisationId/assets"
            params={{ organisationId }}
            search={search.projectId ? { projectId: search.projectId } : {}}
          >
            First page
          </Link>
        </Button>
      )}

      <Dialog open={Boolean(record)} onOpenChange={(open) => !open && closeDetails()}>
        {record && (
          <DialogContent
            className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[900px] flex-col overflow-hidden rounded-2xl p-0"
            onCloseAutoFocus={(event) => {
              const trigger = document.querySelector<HTMLElement>(
                '[data-asset-details-trigger="' + record.id + '"]',
              );
              if (!trigger?.isConnected) return;
              event.preventDefault();
              trigger.focus();
            }}
          >
            <DialogHeader className="shrink-0 border-b border-border bg-background px-6 py-5 pr-12">
              <DialogTitle>Pipeline asset details</DialogTitle>
              <DialogDescription>
                Saved specifications and revision history for {record.name}.
              </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-border pb-5">
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src="/icons/fluent-emoji-3d/pipeline-flow.svg"
                    alt=""
                    aria-hidden="true"
                    width={48}
                    height={48}
                    className="shrink-0 object-contain"
                  />
                  <div className="min-w-0">
                    <p className="break-all font-mono text-xs font-medium text-primary">
                      {record.identifier}
                    </p>
                    <h2 className="mt-1 break-words text-lg font-semibold">{record.name}</h2>
                    <p className="mt-1 text-sm capitalize text-muted-foreground">
                      {record.assetType.replaceAll("_", " ")} · {record.status} · Revision{" "}
                      {record.version}
                    </p>
                  </div>
                </div>
              </div>

              {assetSection === "scenarios" ? (
                <OperatingScenarioWorkspace
                  organisationId={organisationId}
                  asset={record}
                  canWrite={canWrite}
                  initialScenarioId={search.scenarioId}
                />
              ) : editing && canWrite ? (
                <AssetForm
                  key={"asset-form-" + record.id + "-" + record.version}
                  asset={record}
                  initialProjects={projects}
                  selectedProject={
                    selectedProject?.id === record.projectId ? selectedProject : null
                  }
                  organisationId={organisationId}
                  onSave={save}
                  onSaved={() => {
                    setEditing(false);
                    setRefreshAfterEdit(true);
                  }}
                  onCancel={() => setEditing(false)}
                  onReload={() => void router.invalidate()}
                />
              ) : (
                <>
                  <div className="mb-5 grid gap-4 rounded-xl border border-border bg-surface-alt/50 p-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-muted-foreground">Project</p>
                      <Link
                        to="/app/workspaces/$organisationId/projects"
                        params={{ organisationId }}
                        search={{ id: record.projectId }}
                        className="mt-1 inline-block break-words text-sm font-medium text-primary"
                      >
                        {selectedProject?.id === record.projectId
                          ? selectedProject.name
                          : (assetProjects.find((project) => project.id === record.projectId)
                              ?.name ?? "Open project")}
                      </Link>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Material specification</p>
                      <p className="mt-1 break-words text-sm font-medium">{record.material}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Insulation specification</p>
                      <p className="mt-1 break-words text-sm font-medium">
                        {record.insulation || "Not specified"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Description</p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                        {record.description || "No description entered."}
                      </p>
                    </div>
                  </div>

                  <section aria-labelledby="asset-specifications-heading">
                    <h3 id="asset-specifications-heading" className="mb-3 font-semibold">
                      Engineering specifications
                    </h3>
                    <dl className="grid gap-3 sm:grid-cols-2">
                      {[
                        ["Length", record.specifications.lengthM + " m"],
                        ["Outer diameter", record.specifications.outerDiameterMm + " mm"],
                        ["Wall thickness", record.specifications.wallThicknessMm + " mm"],
                        [
                          "Design pressure",
                          record.specifications.designPressureBarg + " bar gauge",
                        ],
                        ["Design temperature", record.specifications.designTemperatureC + " °C"],
                        ["Water depth", record.specifications.waterDepthM + " m"],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-lg border border-border px-4 py-3">
                          <dt className="text-xs text-muted-foreground">{label}</dt>
                          <dd className="mt-1 text-sm font-medium">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                </>
              )}

              <RecordMetadata record={record} />
              {revisions && (
                <RecordHistory
                  key={"asset-history-" + record.id + "-" + record.version}
                  initial={revisions}
                  path={base + "/" + record.id + "/revisions"}
                />
              )}
            </div>
            <div className="sticky bottom-0 flex shrink-0 flex-wrap gap-2 border-t border-border bg-background px-6 py-4">
              {assetSection === "configuration" && canWrite && !editing && (
                <Button onClick={() => setEditing(true)}>Edit asset</Button>
              )}
              {assetSection === "configuration" && (
                <Button asChild variant="outline">
                  <Link
                    to="/app/workspaces/$organisationId/explorer"
                    params={{ organisationId }}
                    search={{ id: record.id }}
                  >
                    View 3D asset
                  </Link>
                </Button>
              )}
              {assetSection === "configuration" && canPreparePrediction && (
                <Button asChild variant="outline">
                  <Link
                    to="/app/workspaces/$organisationId/assessments"
                    params={{ organisationId }}
                    search={{ mode: "project", projectId: record.projectId, assetId: record.id }}
                  >
                    Prepare prediction
                  </Link>
                </Button>
              )}
              {canDelete && assetSection === "configuration" && !editing && (
                <Button variant="outline" onClick={() => setConfirmDelete(true)}>
                  <Trash2 aria-hidden="true" /> Delete asset
                </Button>
              )}
              {assetSection === "configuration" && !editing && (
                <Button asChild variant="ghost" className="ml-auto">
                  <Link
                    to="/app/workspaces/$organisationId/assets"
                    params={{ organisationId }}
                    search={{ id: record.id, projectId: record.projectId, section: "scenarios" }}
                  >
                    Operating scenarios
                  </Link>
                </Button>
              )}
              {assetSection === "scenarios" && (
                <Button asChild variant="outline">
                  <Link
                    to="/app/workspaces/$organisationId/assets"
                    params={{ organisationId }}
                    search={{
                      id: record.id,
                      projectId: record.projectId,
                      section: "configuration",
                    }}
                  >
                    Asset details
                  </Link>
                </Button>
              )}
            </div>
            {canDelete && (
              <Dialog
                open={confirmDelete}
                onOpenChange={(open) => !deleting && setConfirmDelete(open)}
              >
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Delete asset?</DialogTitle>
                    <DialogDescription>
                      Delete {record.identifier} from the active register? Its revision history will
                      be retained.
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
                        let deleted = false;
                        try {
                          await workspaceRequest(base + "/" + record.id, emptyResponse, "DELETE", {
                            expectedVersion: record.version,
                          });
                          deleted = true;
                          setConfirmDelete(false);
                          feedback.success(
                            "asset-delete",
                            "Asset deleted. Revision history is retained.",
                          );
                          closeDetails();
                          try {
                            await router.invalidate();
                          } catch {
                            feedback.warning(
                              "asset-delete",
                              "Asset deleted, but the register could not refresh. Reload to view it.",
                            );
                          }
                        } catch (cause) {
                          if (deleted) {
                            feedback.warning(
                              "asset-delete",
                              "Asset deleted, but the register could not refresh. Reload to view it.",
                            );
                          } else if (cause instanceof WorkspaceError) {
                            setDeleteError(cause.message);
                          } else {
                            setDeleteError("Unable to delete asset.");
                          }
                        } finally {
                          deletePending.current = false;
                          setDeleting(false);
                        }
                      }}
                    >
                      {deleting ? "Deleting…" : "Confirm deletion"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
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
        )}
      </Dialog>
    </>
  );
}

import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowUpRight, Plus, Trash2 } from "lucide-react";
import { pipelineAssetSchema, type PipelineAssetInput } from "@faip/contracts";
import { getAssets, engineeringSearchSchema, dateTime } from "@/lib/engineering";
import { workspaceRequest, emptyResponse, WorkspaceError } from "@/lib/workspace-client";
import { feedback } from "@/lib/feedback";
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
  BackButton,
} from "@/components/app/Engineering";

export const Route = createFileRoute("/app/workspaces/$organisationId/assets")({
  validateSearch: engineeringSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ params, deps }) =>
    getAssets({ data: { organisationId: params.organisationId, ...deps } }),
  staleTime: 0,
  gcTime: 0,
  head: () => ({ meta: [{ title: "Pipeline Assets — FAIP" }] }),
  pendingComponent: () => (
    <p role="status" className="py-8 text-sm text-muted-foreground">
      Loading pipeline assets…
    </p>
  ),
  errorComponent: EngineeringError,
  component: Assets,
});

function Assets() {
  const { page, record, revisions, projects, selectedProject } = Route.useLoaderData();
  const { workspace } = WorkspaceRoute.useLoaderData();
  const { organisationId } = Route.useParams();
  const search = Route.useSearch();
  const assetSection = search.section ?? "configuration";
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
  const base = `/organisations/${organisationId}/assets`;

  useEffect(() => {
    setCreating(
      Boolean(
        search.create && !record && canWrite && (projects.items.length > 0 || selectedProject),
      ),
    );
  }, [search.create, record, canWrite, projects.items.length, selectedProject]);

  async function save(input: PipelineAssetInput) {
    const saved = await workspaceRequest(
      record && !creating ? `${base}/${record.id}` : base,
      pipelineAssetSchema,
      record && !creating ? "PATCH" : "POST",
      record && !creating ? { ...input, expectedVersion: record.version } : input,
    );
    setCreating(false);
    setNotice("");
    feedback.success("asset-save", `Asset saved as revision ${saved.version}.`);
    try {
      await navigate({ search: { id: saved.id, projectId: saved.projectId } });
      await router.invalidate();
    } catch {
      feedback.warning(
        "asset-save",
        "Asset saved, but the page could not refresh. Reload to view it.",
      );
    }
  }

  return (
    <>
      <EngineeringHeader
        title="Pipeline assets"
        description="Maintain pipeline identification, material and design specifications with explicit units and a saved revision history."
      >
        {canWrite && !creating && (
          <Button
            disabled={projects.items.length === 0}
            onClick={() => {
              setCreating(true);
              setConfirmDelete(false);
              setNotice("");
            }}
          >
            <Plus aria-hidden="true" /> New asset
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
              void navigate({ search: search.projectId ? { projectId: search.projectId } : {} });
            }}
          />
          {selectedProject && (
            <p className="-mt-2 mb-5 text-xs text-muted-foreground">
              Project:{" "}
              <Link
                to="/app/workspaces/$organisationId/projects"
                params={{ organisationId }}
                search={{ id: selectedProject.id }}
                className="font-medium text-primary underline underline-offset-4"
              >
                {selectedProject.name}
              </Link>
            </p>
          )}
          {!creating && record && (
            <nav
              className="mb-5 flex flex-wrap gap-2 border-b border-border pb-3"
              aria-label="Pipeline asset workflow"
            >
              <Button
                asChild
                size="sm"
                variant={assetSection === "configuration" ? "secondary" : "ghost"}
              >
                <Link
                  to="/app/workspaces/$organisationId/assets"
                  params={{ organisationId }}
                  search={{ id: record.id, projectId: record.projectId, section: "configuration" }}
                  aria-current={assetSection === "configuration" ? "page" : undefined}
                >
                  Configuration
                </Link>
              </Button>
              <Button
                asChild
                size="sm"
                variant={assetSection === "scenarios" ? "secondary" : "ghost"}
              >
                <Link
                  to="/app/workspaces/$organisationId/assets"
                  params={{ organisationId }}
                  search={{ id: record.id, projectId: record.projectId, section: "scenarios" }}
                  aria-current={assetSection === "scenarios" ? "page" : undefined}
                >
                  Operating scenarios
                </Link>
              </Button>
            </nav>
          )}
          {assetSection === "scenarios" && record && !creating ? (
            <OperatingScenarioWorkspace
              organisationId={organisationId}
              asset={record}
              canWrite={canWrite}
              initialScenarioId={search.scenarioId}
            />
          ) : (
            <section className="rounded-xl border border-border bg-background p-5 sm:p-8">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="mb-1 break-all text-xs font-mono text-primary">
                    {!creating && record ? record.identifier : "Pipeline specification"}
                  </p>
                  <h3 className="break-words text-lg font-semibold">
                    {creating ? "Create pipeline asset" : record?.name}
                  </h3>
                </div>
                {record && !creating && (
                  <span className="rounded-md border border-border bg-surface-alt px-2.5 py-1 text-xs capitalize">
                    {record.status} · Revision {record.version}
                  </span>
                )}
              </div>
              {canWrite ? (
                <AssetForm
                  key={creating ? "new" : `${record?.id}-${record?.version}-${reloadKey}`}
                  {...(!creating && record ? { asset: record } : {})}
                  initialProjects={projects}
                  selectedProject={selectedProject}
                  pinnedProject={Boolean(creating && search.projectId)}
                  organisationId={organisationId}
                  onSave={save}
                  onReload={() => {
                    void router.invalidate().then(() => setReloadKey((value) => value + 1));
                  }}
                />
              ) : (
                record && (
                  <>
                    <dl className="grid gap-5 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-muted-foreground">Project</dt>
                        <dd className="mt-1">
                          <Link
                            to="/app/workspaces/$organisationId/projects"
                            params={{ organisationId }}
                            search={{ id: record.projectId }}
                            className="text-primary underline underline-offset-4"
                          >
                            {selectedProject?.name ??
                              projects.items.find((project) => project.id === record.projectId)
                                ?.name ??
                              "Open project"}
                          </Link>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Asset type</dt>
                        <dd className="mt-1 capitalize">{record.assetType.replaceAll("_", " ")}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Material specification</dt>
                        <dd className="mt-1">{record.material}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Insulation specification</dt>
                        <dd className="mt-1">{record.insulation || "Not specified"}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Length</dt>
                        <dd className="mt-1">{record.specifications.lengthM} m</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Outer diameter</dt>
                        <dd className="mt-1">{record.specifications.outerDiameterMm} mm</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Wall thickness</dt>
                        <dd className="mt-1">{record.specifications.wallThicknessMm} mm</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Design pressure</dt>
                        <dd className="mt-1">
                          {record.specifications.designPressureBarg} bar gauge
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Design temperature</dt>
                        <dd className="mt-1">{record.specifications.designTemperatureC} °C</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Water depth</dt>
                        <dd className="mt-1">{record.specifications.waterDepthM} m</dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-muted-foreground">Description</dt>
                        <dd className="mt-1 whitespace-pre-wrap">
                          {record.description || "No description entered."}
                        </dd>
                      </div>
                    </dl>
                  </>
                )
              )}
              {record && !creating && <RecordMetadata record={record} />}
            </section>
          )}
          {record && revisions && !creating && (
            <RecordHistory
              key={`${record.id}-${record.version}`}
              initial={revisions}
              path={`${base}/${record.id}/revisions`}
            />
          )}
          {record && canDelete && !creating && (
            <section className="mt-6 border-t border-border pt-5">
              <Button variant="outline" onClick={() => setConfirmDelete(true)}>
                <Trash2 aria-hidden="true" /> Delete asset
              </Button>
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
                        try {
                          await workspaceRequest(`${base}/${record.id}`, emptyResponse, "DELETE", {
                            expectedVersion: record.version,
                          });
                          setConfirmDelete(false);
                          setNotice("Asset deleted. Revision history is retained.");
                          try {
                            await navigate({
                              search: search.projectId ? { projectId: search.projectId } : {},
                            });
                            await router.invalidate();
                          } catch {
                            feedback.warning(
                              "asset-delete",
                              "Asset deleted, but the page could not refresh. Reload to view the register.",
                            );
                          }
                        } catch (cause) {
                          setDeleteError(
                            cause instanceof WorkspaceError
                              ? cause.message
                              : "Unable to delete asset.",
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
          {projects.items.length === 0 ? (
            <EngineeringEmpty title="Create a project first">
              Assets belong to a project.{" "}
              {canWrite ? (
                <Link
                  to="/app/workspaces/$organisationId/projects"
                  params={{ organisationId }}
                  search={{}}
                  className="font-medium text-primary underline underline-offset-4"
                >
                  Open Projects to create one.
                </Link>
              ) : (
                "A project must be created by your engineering team before assets can be registered."
              )}
            </EngineeringEmpty>
          ) : page.items.length === 0 ? (
            <EngineeringEmpty title="No pipeline assets yet">
              {canWrite
                ? "Register your first pipeline asset with its project, dimensions and design specifications."
                : "Pipeline assets registered by your engineering team will appear here."}
            </EngineeringEmpty>
          ) : (
            <section
              className="overflow-hidden rounded-xl border border-border bg-background"
              aria-label="Pipeline asset register"
            >
              <div className="flex items-center justify-between border-b border-border bg-surface-alt px-5 py-3 text-xs text-muted-foreground">
                <span>Pipeline asset register</span>
                <span>{page.items.length} on this page</span>
              </div>
              <ul className="divide-y divide-border">
                {page.items.map((asset) => (
                  <li key={asset.id}>
                    <Link
                      to="/app/workspaces/$organisationId/assets"
                      params={{ organisationId }}
                      search={{ id: asset.id, projectId: asset.projectId }}
                      className="flex items-center justify-between gap-4 px-5 py-5 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                    >
                      <div className="min-w-0">
                        <p className="break-all font-mono text-xs font-medium text-primary">
                          {asset.identifier}
                        </p>
                        <p className="mt-1 break-words text-sm font-semibold">{asset.name}</p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          <span className="capitalize">{asset.assetType.replaceAll("_", " ")}</span>{" "}
                          · {asset.specifications.lengthM} m · OD{" "}
                          {asset.specifications.outerDiameterMm} mm
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Updated {dateTime(asset.updatedAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="hidden text-xs text-muted-foreground sm:block">
                          Rev {asset.version}
                        </span>
                        <span className="rounded-md bg-surface-alt px-2 py-1 text-xs capitalize">
                          {asset.status}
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
        </>
      )}
    </>
  );
}

import { useContext, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Plus } from "lucide-react";
import {
  pipelineAssetListSchema,
  projectListSchema,
  type EngineeringProject,
} from "@faip/contracts";
import { z } from "zod";
import { dateTime } from "@/lib/engineering";
import { workspaceRequest } from "@/lib/workspace-client";
import { Button } from "@/components/ui/button";
import { EngineeringEmpty } from "@/components/app/Engineering";
import { AssetCreateContext } from "@/components/app/AssetCreateContext";

type AssetPage = z.infer<typeof pipelineAssetListSchema>;

export function ProjectAssetsSection({
  organisationId,
  project,
  initialPage,
  projects,
  canWrite,
}: {
  organisationId: string;
  project: EngineeringProject;
  initialPage: AssetPage;
  projects: z.infer<typeof projectListSchema>;
  canWrite: boolean;
}) {
  const assetCreate = useContext(AssetCreateContext);
  const [page, setPage] = useState(initialPage);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setPage(initialPage);
    setError("");
  }, [initialPage]);

  async function loadMore() {
    if (!page.nextCursor || loading) return;
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({
        projectId: project.id,
        after: page.nextCursor,
        limit: "50",
      });
      const next = await workspaceRequest(
        `/organisations/${organisationId}/assets?${query}`,
        pipelineAssetListSchema,
      );
      setPage((current) => ({
        items: [...current.items, ...next.items],
        nextCursor: next.nextCursor,
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load more pipeline assets.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      className="mt-6 overflow-hidden rounded-xl border border-border bg-background"
      aria-labelledby="project-assets-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-surface-alt px-5 py-4 sm:px-6">
        <div>
          <h3 id="project-assets-heading" className="font-semibold">
            Associated pipeline assets
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Assets registered under this engineering project.
          </p>
        </div>
        {canWrite && assetCreate && (
          <Button
            size="sm"
            onClick={(event) =>
              assetCreate.openAssetCreate({
                projects,
                selectedProject: project,
                trigger: event.currentTarget,
              })
            }
          >
            <Plus aria-hidden="true" /> Add pipeline asset
          </Button>
        )}
      </div>

      {page.items.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EngineeringEmpty title="No pipeline assets linked yet" icon="pipeline-flow.svg">
            {canWrite
              ? "Add a pipeline asset to keep this project’s engineering records together."
              : "Pipeline assets associated with this project will appear here."}
          </EngineeringEmpty>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {page.items.map((asset) => (
            <li key={asset.id}>
              <Link
                to="/app/workspaces/$organisationId/assets"
                params={{ organisationId }}
                search={{ id: asset.id, projectId: project.id }}
                className="grid min-w-0 gap-3 px-5 py-4 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-6 sm:px-6"
              >
                <div className="min-w-0">
                  <p className="break-all font-mono text-xs font-medium text-primary">
                    {asset.identifier}
                  </p>
                  <p className="mt-1 break-words text-sm font-semibold text-foreground">
                    {asset.name}
                  </p>
                  <p className="mt-1 text-xs capitalize text-muted-foreground">
                    {asset.assetType.replaceAll("_", " ")}
                  </p>
                </div>
                <span className="w-fit rounded-md bg-surface-alt px-2 py-1 text-xs capitalize text-muted-foreground">
                  {asset.status}
                </span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground sm:text-right">
                  Updated {dateTime(asset.updatedAt)}
                  <ArrowUpRight className="size-4 shrink-0 text-primary" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p role="alert" className="border-t border-border px-5 py-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {page.nextCursor && (
        <div className="border-t border-border px-5 py-4 sm:px-6">
          <Button variant="outline" size="sm" disabled={loading} onClick={() => void loadMore()}>
            {loading ? "Loading assets…" : "Load more project assets"}
          </Button>
        </div>
      )}
    </section>
  );
}

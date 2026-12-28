import { useEffect, useState } from "react";
import { Expand, Box, Crosshair, PanelTopOpen, Info } from "lucide-react";
import {
  pipelineAssetSchema,
  type EngineeringAsset,
  type PersistentAssessment,
} from "@faip/contracts";
import { PipelineViewport, AssetSpecification } from "./PipelineAssetExplorer";
import { hasDisplayDimensions } from "./pipeline-display-geometry";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { workspaceRequest } from "@/lib/workspace-client";
import { dateTime } from "@/lib/engineering";
export function AnalysisPipelinePanel({ assessment }: { assessment: PersistentAssessment }) {
  const scope = `${assessment.organisationId}:${assessment.projectId}:${assessment.assetId}`;
  const [loaded, setLoaded] = useState<{ scope: string; asset: EngineeringAsset } | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [mode, setMode] = useState<"external" | "cutaway" | "cross-section">("cutaway");
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    let current = true;
    setLoaded(null);
    setError("");
    setMode("cutaway");
    setExpanded(false);
    void workspaceRequest(
      `/organisations/${assessment.organisationId}/assets/${assessment.assetId}`,
      pipelineAssetSchema,
    )
      .then((asset) => {
        if (!current) return;
        if (
          asset.id !== assessment.assetId ||
          asset.organisationId !== assessment.organisationId ||
          asset.projectId !== assessment.projectId ||
          asset.deletedAt
        )
          throw new Error("Associated asset unavailable");
        setLoaded({ scope, asset });
      })
      .catch(() => {
        if (current)
          setError(
            "The associated pipeline asset is unavailable or access is no longer authorized. Saved analysis results and submitted inputs remain available.",
          );
      });
    return () => {
      current = false;
    };
  }, [scope, assessment.organisationId, assessment.projectId, assessment.assetId, retry]);
  const asset = loaded?.scope === scope ? loaded.asset : null;
  if (error)
    return (
      <section role="alert" className="rounded-md border border-border p-4">
        <h4 className="font-semibold">Pipeline visualization unavailable</h4>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{error}</p>
        <Button variant="outline" className="mt-3" onClick={() => setRetry((value) => value + 1)}>
          Retry asset loading
        </Button>
      </section>
    );
  if (!asset)
    return (
      <p role="status" className="py-10 text-sm text-muted-foreground">
        Loading the analysis pipeline asset...
      </p>
    );
  const dimensions = hasDisplayDimensions(asset)
    ? {
        lengthM: asset.specifications.lengthM,
        outerDiameterMm: asset.specifications.outerDiameterMm,
        ...(typeof asset.specifications.wallThicknessMm === "number"
          ? { wallThicknessMm: asset.specifications.wallThicknessMm }
          : {}),
      }
    : null;
  function view(expandedView = false) {
    return (
      <PipelineViewport
        asset={asset!}
        mode={mode}
        selectedSection={1}
        hydrateStage="none"
        savedDimensions={dimensions}
        onSelectSection={() => {}}
        analysis
        expanded={expandedView}
        toolbar={
          <>
            <div role="group" aria-label="Analysis pipeline display mode" className="flex gap-1">
              {(
                [
                  ["external", "External view", Box],
                  ["cutaway", "Cutaway view", PanelTopOpen],
                  ["cross-section", "Cross section", Crosshair],
                ] as const
              ).map(([value, label, Icon]) => (
                <Button
                  key={value}
                  variant={mode === value ? "secondary" : "ghost"}
                  size="sm"
                  aria-label={label}
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span className="hidden sm:inline">{label}</span>
                  <span className="sm:hidden">
                    {value === "external"
                      ? "External"
                      : value === "cutaway"
                        ? "Cutaway"
                        : "Section"}
                  </span>
                </Button>
              ))}
            </div>
            {!expandedView && (
              <DialogTrigger asChild>
                <Button variant="ghost" size="icon" title="Fullscreen" aria-label="Fullscreen">
                  <Expand size={17} aria-hidden="true" />
                </Button>
              </DialogTrigger>
            )}
          </>
        }
      />
    );
  }
  return (
    <section aria-label="Associated pipeline visualization" className="space-y-2">
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <div className="relative">{!expanded && view()}</div>
        <DialogContent className="engineering-shell max-h-[97dvh] w-[98vw] max-w-[1600px] overflow-y-auto p-3 sm:p-4">
          <DialogTitle className="pr-8 text-sm">{asset.name}: pipeline inspection</DialogTitle>
          <DialogDescription className="sr-only">
            Expanded schematic pipeline inspection. Geometry and sample structural layers are
            illustrative, not a spatial prediction.
          </DialogDescription>
          {expanded && view(true)}
        </DialogContent>
      </Dialog>
      <div className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
        <Info size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
        <p>
          Illustrative industrial assembly and environment, not surveyed geometry or a spatial
          prediction.{" "}
        </p>
      </div>
      <details className="border-t border-border pt-3">
        <summary className="cursor-pointer text-sm font-medium">
          Pipeline properties and visualization information
        </summary>
        <aside
          aria-label="Layer structure legend"
          className="mt-3 grid gap-3 rounded-lg border border-border bg-slate-50 p-3 text-xs text-slate-800 sm:grid-cols-2"
        >
          <h5 className="font-semibold">Layer structure</h5>
          <p className="text-[10px] leading-4 text-slate-600">
            Sample layers: illustrative, not asset specifications
          </p>
          <div className="flex gap-2">
            <span className="mt-0.5 size-4 shrink-0 rounded bg-slate-700" />
            <span>
              Protective jacket
              <br />
              <small className="text-slate-500">Illustrative</small>
            </span>
          </div>
          <div className="flex gap-2">
            <span className="mt-0.5 size-4 shrink-0 rounded bg-slate-400" />
            <span>
              Armour sample
              <br />
              <small className="text-slate-500">Illustrative</small>
            </span>
          </div>
          <div className="flex gap-2">
            <span className="mt-0.5 size-4 shrink-0 rounded bg-amber-300" />
            <span>
              Insulation sample
              <br />
              <small className="text-slate-500">Illustrative</small>
            </span>
          </div>
          <div className="flex gap-2">
            <span className="mt-0.5 size-4 shrink-0 rounded bg-slate-300" />
            <span>
              Steel wall & bore
              <br />
              <small className="text-slate-500">Saved dimensions, scaled for display</small>
            </span>
          </div>
        </aside>

        <div className="mt-3 grid gap-5 lg:grid-cols-2">
          <section aria-label="Associated saved pipeline properties">
            <h5 className="text-sm font-semibold">Current saved pipeline properties</h5>
            <p className="mt-1 text-xs text-muted-foreground">
              Revision {asset.version} · Updated {dateTime(asset.updatedAt)}
            </p>
            <AssetSpecification asset={asset} />
            <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Material</dt>
                <dd className="mt-1">{asset.material || "Not recorded"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Insulation specification</dt>
                <dd className="mt-1">{asset.insulation || "Not recorded"}</dd>
              </div>
            </dl>
          </section>
          <section className="space-y-3 text-xs leading-6 text-muted-foreground">
            <h5 className="text-sm font-semibold text-foreground">Display information</h5>
            <p>
              Asset properties are from the current saved revision; they were not frozen with the
              assessment. Submitted model inputs remain the immutable assessment snapshot. No
              diameter conversion or mapping from D_pipe is applied.
            </p>
            <p>
              The straight length and diameter are compressed for display. Metal finish, lighting
              terrain, equipment, supports and sample structural layers are illustrative. Sample
              layer thicknesses and materials are not saved asset measurements. When wall dimensions
              are missing, the bore is a generic display approximation.
            </p>
            <p>
              The model returns no spatial temperature profile, hydrate distribution or blockage
              location. Pipe color and lighting do not encode risk.
            </p>
            <p>
              Choose Rotate, Pan or Zoom to change the primary drag action. Scroll or pinch also
              zooms. Drag with the right mouse button to pan. Reset camera restores framing. Cross
              section shows a short transverse wall slice. Cutaway opens the length to inspect the
              bore.
            </p>
          </section>
        </div>
      </details>
    </section>
  );
}

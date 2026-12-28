import {
  Component,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
} from "react";
import {
  Box,
  BoxSelect,
  CircleHelp,
  Crosshair,
  RotateCcw,
  Waves,
  Move,
  Rotate3d,
  ZoomIn,
} from "lucide-react";
import { pipelineAssetListSchema, type EngineeringAsset } from "@faip/contracts";
import { Button } from "@/components/ui/button";
import { EngineeringEmpty, EngineeringHeader } from "@/components/app/Engineering";
import { workspaceRequest } from "@/lib/workspace-client";
import { hasDisplayDimensions, type SavedPipelineDimensions } from "./pipeline-display-geometry";
import type { PipelineSceneProps } from "./PipelineScene";
import { supportsWebGL } from "./pipeline-webgl";

const SECTION_COUNT = 6;
const HYDRATE_STAGES = [
  { id: "none", label: "No deposit", compactLabel: "None" },
  { id: "early", label: "Early deposition", compactLabel: "Early" },
  { id: "progressive", label: "Progressive buildup", compactLabel: "Progressive" },
  { id: "severe", label: "Severe restriction", compactLabel: "Severe" },
] as const;
type DisplayMode = PipelineSceneProps["mode"];
type HydrateStage = (typeof HYDRATE_STAGES)[number]["id"];
type PipelineSceneComponent = ComponentType<PipelineSceneProps>;

class ViewportErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Keep the engineering information and HTML controls available when WebGL fails.
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function SchematicFallback({ mode }: { mode: DisplayMode }) {
  const modeLabel =
    mode === "external"
      ? "external view"
      : mode === "cross-section"
        ? "cross-section"
        : mode === "cutaway"
          ? "longitudinal cutaway"
          : "hydrate illustration";
  return (
    <div
      className="flex h-[220px] flex-col items-center justify-center gap-5 overflow-hidden rounded-lg border border-border bg-[#091622] text-slate-100 px-4 py-6 sm:h-[390px] sm:gap-7 sm:px-5 sm:py-10"
      role="img"
      aria-label={`Schematic pipeline ${modeLabel}. Display geometry is not to scale.`}
    >
      <div
        className="relative flex w-full max-w-2xl items-center justify-center py-6"
        aria-hidden="true"
      >
        <div className="absolute h-px w-full bg-[#36505f]" />
        <div className="relative flex w-full items-center justify-between">
          {Array.from({ length: SECTION_COUNT }, (_, index) => (
            <span
              key={index}
              className="h-12 flex-1 border-y-2 border-r border-[#8aa1ae] bg-[#183243] first:rounded-l-full first:border-l last:rounded-r-full"
            />
          ))}
        </div>
      </div>
      <div className="max-w-md text-center">
        <p className="text-sm font-medium">3D view unavailable</p>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          This browser or device could not create a WebGL context. Use the asset values and section
          controls below. The schematic is for display only.
        </p>
      </div>
    </div>
  );
}

export function PipelineViewport({
  asset,
  mode,
  selectedSection,
  hydrateStage,
  savedDimensions,
  onSelectSection,
  analysis = false,
  expanded = false,
  toolbar,
}: {
  analysis?: boolean;
  expanded?: boolean;
  toolbar?: ReactNode;
  asset: EngineeringAsset;
  mode: DisplayMode;
  selectedSection: number;
  hydrateStage: HydrateStage;
  savedDimensions: SavedPipelineDimensions | null;
  onSelectSection(section: number): void;
}) {
  const [Scene, setScene] = useState<PipelineSceneComponent | null>(null);
  const [availability, setAvailability] = useState<"checking" | "ready" | "unavailable">(
    "checking",
  );
  const [resetVersion, setResetVersion] = useState(0);
  const [interactionMode, setInteractionMode] = useState<"rotate" | "pan" | "zoom">("rotate");

  useEffect(() => {
    let cancelled = false;
    if (!supportsWebGL()) {
      setAvailability("unavailable");
      return () => {
        cancelled = true;
      };
    }
    void import("./PipelineScene")
      .then((module) => {
        if (cancelled) return;
        setScene(() => module.PipelineScene);
        setAvailability("ready");
      })
      .catch(() => {
        if (!cancelled) setAvailability("unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const fallback = <SchematicFallback mode={mode} />;
  return (
    <section
      aria-label="Pipeline visualization"
      className="overflow-hidden rounded-xl border border-border bg-background"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-white px-3 py-2">
        <div className="flex flex-wrap gap-1">{toolbar}</div>
        <div className="flex gap-1" role="group" aria-label="Camera tools">
          {(
            [
              ["rotate", "Rotate", Rotate3d],
              ["pan", "Pan", Move],
              ["zoom", "Zoom", ZoomIn],
            ] as const
          ).map(([value, label, Icon]) => (
            <Button
              key={value}
              variant={interactionMode === value ? "secondary" : "ghost"}
              size="icon"
              title={label}
              aria-label={label}
              aria-pressed={interactionMode === value}
              onClick={() => setInteractionMode(value)}
            >
              <Icon size={17} aria-hidden="true" />
            </Button>
          ))}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            title="Reset camera"
            aria-label="Reset camera"
            onClick={() => setResetVersion((version) => version + 1)}
          >
            <RotateCcw size={17} aria-hidden="true" />
          </Button>
        </div>
      </header>
      <div
        className={
          expanded
            ? "relative h-[calc(100dvh-150px)] min-h-[340px] bg-[#e9edf0]"
            : "analysis-pipeline-viewport relative h-[340px] bg-[#e9edf0] sm:h-[490px] lg:h-[540px]"
        }
      >
        {availability === "checking" ? (
          <div className="flex h-full items-center justify-center px-4" role="status">
            <span className="text-sm text-muted-foreground">
              Preparing interactive pipeline view…
            </span>
          </div>
        ) : availability === "unavailable" || !Scene ? (
          fallback
        ) : (
          <ViewportErrorBoundary fallback={fallback}>
            <Scene
              analysis={analysis}
              interactionMode={interactionMode}
              mode={mode}
              selectedSection={selectedSection}
              hydrateStage={hydrateStage}
              savedDimensions={savedDimensions}
              cameraResetVersion={resetVersion}
              onSelectSection={onSelectSection}
              ariaLabel={`Display-only pipeline schematic for ${asset.identifier}; select sections using the controls below.`}
            />
          </ViewportErrorBoundary>
        )}
      </div>
      {!analysis && (
        <p className="border-t border-border px-4 py-3 text-xs leading-5 text-muted-foreground">
          Schematic representation. Display geometry is scaled for viewing and is not to scale; no
          surveyed alignment or saved segment topology is available.
        </p>
      )}
    </section>
  );
}

function formatValue(value: number | undefined, unit: string) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "Not recorded";
  return `${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(value)} ${unit}`;
}

export function AssetSpecification({ asset }: { asset: EngineeringAsset }) {
  const specifications = asset.specifications as Partial<EngineeringAsset["specifications"]> | null;
  const rows = [
    ["Length", formatValue(specifications?.lengthM, "m")],
    ["Outer diameter", formatValue(specifications?.outerDiameterMm, "mm")],
    ["Wall thickness", formatValue(specifications?.wallThicknessMm, "mm")],
    ["Design pressure", formatValue(specifications?.designPressureBarg, "bar gauge")],
    ["Design temperature", formatValue(specifications?.designTemperatureC, "°C")],
    ["Water depth", formatValue(specifications?.waterDepthM, "m")],
  ];
  return (
    <dl className="mt-4 divide-y divide-border border-t border-border text-xs">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-start justify-between gap-4 py-2.5">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-right font-mono text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PipelineAssetExplorer({
  organisationId,
  initialPage,
  projectNames,
  initialRecord = null,
  initialAssetId,
}: {
  organisationId: string;
  initialPage: ReturnType<typeof pipelineAssetListSchema.parse>;
  projectNames: ReadonlyMap<string, string>;
  initialRecord?: EngineeringAsset | null;
  initialAssetId?: string | undefined;
}) {
  const loadedAssets = initialPage.items.filter((asset) => asset.organisationId === organisationId);
  const scopedInitialAssets =
    initialRecord?.organisationId === organisationId &&
    !loadedAssets.some((asset) => asset.id === initialRecord.id)
      ? [initialRecord, ...loadedAssets]
      : loadedAssets;
  const [assets, setAssets] = useState(scopedInitialAssets);
  const [nextCursor, setNextCursor] = useState(initialPage.nextCursor);
  const [selectedAssetId, setSelectedAssetId] = useState(
    (initialAssetId && scopedInitialAssets.some((asset) => asset.id === initialAssetId)
      ? initialAssetId
      : scopedInitialAssets[0]?.id) ?? "",
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [mode, setMode] = useState<DisplayMode>("external");
  const [selectedSection, setSelectedSection] = useState(1);
  const [hydrateStage, setHydrateStage] = useState<HydrateStage>("none");
  const selectedAsset = assets.find((asset) => asset.id === selectedAssetId) ?? assets[0];
  const dimensionsAvailable = selectedAsset ? hasDisplayDimensions(selectedAsset) : false;
  const projectName = useMemo(
    () => (selectedAsset ? projectNames.get(selectedAsset.projectId) : undefined),
    [projectNames, selectedAsset],
  );

  async function loadMoreAssets() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadError("");
    try {
      const nextPage = await workspaceRequest(
        `/organisations/${organisationId}/assets?limit=50&after=${nextCursor}`,
        pipelineAssetListSchema,
      );
      const workspaceAssets = nextPage.items.filter(
        (asset) => asset.organisationId === organisationId,
      );
      setAssets((current) => {
        const known = new Set(current.map((asset) => asset.id));
        return [...current, ...workspaceAssets.filter((asset) => !known.has(asset.id))];
      });
      setNextCursor(nextPage.nextCursor);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load more assets.");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <div>
      <EngineeringHeader
        title="3D Asset Explorer"
        description="Inspect saved pipeline asset specifications in an interactive schematic view. The workspace does not yet contain surveyed route geometry."
      />

      {assets.length === 0 ? (
        <EngineeringEmpty title="No pipeline assets in this workspace" icon="pipeline-flow.svg">
          Add an asset from Pipeline assets to inspect its saved specifications here.
        </EngineeringEmpty>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1.5 sm:max-w-xl">
              <label htmlFor="explorer-asset" className="text-xs font-medium text-muted-foreground">
                Workspace pipeline asset
              </label>
              <select
                id="explorer-asset"
                value={selectedAsset?.id ?? ""}
                onChange={(event) => {
                  setSelectedAssetId(event.target.value);
                  setSelectedSection(1);
                  setMode("external");
                  setHydrateStage("none");
                }}
                className="h-10 w-full rounded-md border border-input bg-surface-alt px-3 text-sm text-foreground"
              >
                {assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.identifier} · {asset.name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Choices are loaded from the active workspace only.
              </p>
            </div>
            {selectedAsset && (
              <a
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                href={`/app/workspaces/${organisationId}/assets?id=${encodeURIComponent(selectedAsset.id)}&projectId=${encodeURIComponent(selectedAsset.projectId)}`}
              >
                <BoxSelect size={15} aria-hidden="true" /> Open asset record
              </a>
            )}
          </div>

          {nextCursor && (
            <div className="-mt-3 flex flex-wrap items-center gap-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void loadMoreAssets()}
                disabled={loadingMore}
              >
                {loadingMore ? "Loading assets…" : "Load more workspace assets"}
              </Button>
              <span className="text-xs text-muted-foreground">
                Showing {assets.length} assets from this workspace
              </span>
              {loadError && (
                <p role="alert" className="text-xs text-destructive">
                  {loadError}
                </p>
              )}
            </div>
          )}

          {selectedAsset && (
            <>
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(290px,0.8fr)]">
                <div className="min-w-0 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs text-primary">{selectedAsset.identifier}</p>
                      <h3 className="mt-1 text-lg font-semibold tracking-tight">
                        {selectedAsset.name}
                      </h3>
                    </div>
                    <span className="rounded-md border border-border px-2.5 py-1 text-xs capitalize text-muted-foreground">
                      {selectedAsset.assetType.replaceAll("_", " ")} · {selectedAsset.status}
                    </span>
                  </div>

                  <div
                    className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-2"
                    role="group"
                    aria-label="Display mode"
                  >
                    {(
                      [
                        ["external", "External view", "External", Box],
                        ["cross-section", "Cross section", "Cutaway", Crosshair],
                        ["hydrate", "Hydrate illustration", "Hydrate", Waves],
                      ] as const
                    ).map(([value, label, compactLabel, Icon]) => (
                      <Button
                        key={value}
                        type="button"
                        size="sm"
                        variant={mode === value ? "secondary" : "outline"}
                        aria-pressed={mode === value}
                        aria-label={label}
                        className="min-w-0 whitespace-nowrap px-2 text-[11px] sm:px-3 sm:text-xs"
                        onClick={() => setMode(value)}
                      >
                        <Icon aria-hidden="true" className="size-3.5 shrink-0 sm:size-4" />
                        <span className="sm:hidden">{compactLabel}</span>
                        <span className="hidden sm:inline">{label}</span>
                      </Button>
                    ))}
                  </div>

                  {mode === "cross-section" && (
                    <p className="rounded-md border border-border bg-background px-3 py-2 text-xs leading-5 text-muted-foreground">
                      Schematic cutaway only. The interior is not a measured condition and does not
                      represent flow.
                    </p>
                  )}
                  {mode === "hydrate" && (
                    <div className="space-y-3 rounded-md border border-[#36505f] bg-[#112432] p-3">
                      <p className="text-xs font-medium text-primary">
                        Illustrative visualization: not a calculated prediction.
                      </p>
                      <p className="text-xs leading-5 text-muted-foreground">
                        Conceptual buildup stages are for explanation only; they are not derived
                        from this asset or its operating data.
                      </p>
                      <div
                        className="grid grid-cols-2 gap-2 xl:grid-cols-4"
                        role="group"
                        aria-label="Illustration stage"
                      >
                        {HYDRATE_STAGES.map((stage) => (
                          <Button
                            key={stage.id}
                            type="button"
                            size="sm"
                            variant={hydrateStage === stage.id ? "secondary" : "outline"}
                            aria-pressed={hydrateStage === stage.id}
                            aria-label={stage.label}
                            className="min-w-0 whitespace-nowrap px-2 text-[11px] sm:px-3 sm:text-xs"
                            onClick={() => setHydrateStage(stage.id)}
                          >
                            <span className="xl:hidden">{stage.compactLabel}</span>
                            <span className="hidden xl:inline">{stage.label}</span>
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}

                  <PipelineViewport
                    asset={selectedAsset}
                    mode={mode}
                    selectedSection={selectedSection}
                    hydrateStage={hydrateStage}
                    savedDimensions={
                      dimensionsAvailable
                        ? {
                            lengthM: Number(selectedAsset.specifications.lengthM),
                            outerDiameterMm: Number(selectedAsset.specifications.outerDiameterMm),
                            ...(typeof selectedAsset.specifications.wallThicknessMm === "number"
                              ? { wallThicknessMm: selectedAsset.specifications.wallThicknessMm }
                              : {}),
                          }
                        : null
                    }
                    onSelectSection={setSelectedSection}
                  />
                </div>

                <aside className="min-w-0 space-y-4" aria-label="Asset inspection">
                  <section className="rounded-xl border border-border bg-background p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                      <Box size={16} className="text-primary" aria-hidden="true" />
                      <h3 className="text-sm font-semibold">Saved asset specifications</h3>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      Values below are stored engineering fields. The 3D drawing is a separate
                      display schematic.
                    </p>
                    <AssetSpecification asset={selectedAsset} />
                    {!dimensionsAvailable && (
                      <p
                        role="status"
                        className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs leading-5 text-amber-100"
                      >
                        Length or outer diameter is unavailable. The view uses a generic schematic;
                        no missing dimensions have been filled in.
                      </p>
                    )}
                  </section>

                  <section className="rounded-xl border border-border bg-background p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                      <Crosshair size={16} className="text-primary" aria-hidden="true" />
                      <h3 className="text-sm font-semibold">Section inspection</h3>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      These six display sections are interaction targets only. They are not
                      persisted pipeline segments and have no records for each segment.
                    </p>
                    <div
                      className="mt-4 grid grid-cols-3 gap-2"
                      role="group"
                      aria-label="Select display section"
                    >
                      {Array.from({ length: SECTION_COUNT }, (_, index) => index + 1).map(
                        (section) => (
                          <Button
                            key={section}
                            type="button"
                            size="sm"
                            variant={selectedSection === section ? "secondary" : "outline"}
                            aria-pressed={selectedSection === section}
                            onClick={() => setSelectedSection(section)}
                          >
                            Section {section}
                          </Button>
                        ),
                      )}
                    </div>
                    <p
                      className="mt-4 rounded-md bg-surface-alt px-3 py-2 text-xs"
                      role="status"
                      aria-live="polite"
                    >
                      Selected display section{" "}
                      <span className="font-semibold">{selectedSection}</span> of {SECTION_COUNT}
                    </p>
                  </section>

                  <section className="rounded-xl border border-border bg-background p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                      <CircleHelp size={16} className="text-primary" aria-hidden="true" />
                      <h3 className="text-sm font-semibold">Asset context</h3>
                    </div>
                    <dl className="mt-3 space-y-3 text-xs">
                      <div>
                        <dt className="text-muted-foreground">Project</dt>
                        <dd className="mt-1">{projectName ?? "Project association saved"}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Material</dt>
                        <dd className="mt-1">{selectedAsset.material || "Not provided"}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Insulation specification</dt>
                        <dd className="mt-1">{selectedAsset.insulation || "Not provided"}</dd>
                      </div>
                      {selectedAsset.description && (
                        <div>
                          <dt className="text-muted-foreground">Description</dt>
                          <dd className="mt-1 whitespace-pre-wrap">{selectedAsset.description}</dd>
                        </div>
                      )}
                    </dl>
                  </section>
                </aside>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

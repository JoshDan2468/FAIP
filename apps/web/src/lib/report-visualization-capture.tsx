import { Component, type ErrorInfo, type ReactNode } from "react";
import type { EngineeringAsset } from "@faip/contracts";
import { hasDisplayDimensions } from "@/components/app/pipeline-display-geometry";
import { supportsWebGL } from "@/components/app/pipeline-webgl";

export type ReportVisualizationMode = "external" | "cutaway" | "cross-section";
export type ReportVisualizations = Partial<Record<ReportVisualizationMode, string>>;

class CaptureBoundary extends Component<
  { children: ReactNode; onFailure: () => void },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(_error: Error, _info: ErrorInfo) {
    this.props.onFailure();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Capture the existing viewer, with a bounded optional fallback for each mode. */
export async function captureAnalysisVisualizations(
  asset: EngineeringAsset | null,
  signal?: AbortSignal,
): Promise<ReportVisualizations> {
  if (!asset || signal?.aborted || !supportsWebGL()) return {};
  const [{ createRoot }, { PipelineScene }] = await Promise.all([
    import("react-dom/client"),
    import("@/components/app/PipelineScene"),
  ]);
  const dimensions = hasDisplayDimensions(asset)
    ? {
        lengthM: asset.specifications.lengthM,
        outerDiameterMm: asset.specifications.outerDiameterMm,
        ...(typeof asset.specifications.wallThicknessMm === "number"
          ? { wallThicknessMm: asset.specifications.wallThicknessMm }
          : {}),
      }
    : null;
  const images: ReportVisualizations = {};
  for (const mode of ["external", "cutaway", "cross-section"] as const) {
    if (signal?.aborted) break;
    const container = document.createElement("div");
    container.setAttribute("aria-hidden", "true");
    container.inert = true;
    Object.assign(container.style, {
      position: "fixed",
      left: "-10000px",
      top: "0",
      width: "1400px",
      height: "800px",
      pointerEvents: "none",
    });
    document.body.append(container);
    const root = createRoot(container);
    try {
      const image = await new Promise<string | null>((resolve) => {
        let settled = false;
        const finish = (value: string | null) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          signal?.removeEventListener("abort", aborted);
          resolve(value);
        };
        const aborted = () => finish(null);
        const timer = window.setTimeout(() => finish(null), 8000);
        signal?.addEventListener("abort", aborted, { once: true });
        root.render(
          <CaptureBoundary onFailure={() => finish(null)}>
            <PipelineScene
              analysis
              mode={mode}
              selectedSection={1}
              hydrateStage="none"
              savedDimensions={dimensions}
              cameraResetVersion={0}
              onSelectSection={() => {}}
              ariaLabel="Report pipeline capture"
              onReportCapture={finish}
            />
          </CaptureBoundary>,
        );
      });
      if (image) images[mode] = image;
    } finally {
      root.unmount();
      container.remove();
    }
  }
  return images;
}

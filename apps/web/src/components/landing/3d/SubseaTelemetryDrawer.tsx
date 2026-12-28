import { type TelemetryPoint } from "./types";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Droplets,
  Gauge,
  ShieldCheck,
  Thermometer,
  Timer,
  Waves,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";

interface SubseaTelemetryDrawerProps {
  station: TelemetryPoint | null;
  onClose: () => void;
}

export function SubseaTelemetryDrawer({ station, onClose }: SubseaTelemetryDrawerProps) {
  if (!station) return null;

  const isSafe = station.status === "safe";
  const isAdvisory = station.status === "advisory";
  const isCritical = station.status === "critical";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detailed Flow Assurance Telemetry for ${station.name}`}
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col bg-[#071827]/95 border-l border-white/10 backdrop-blur-xl shadow-2xl transition-all duration-300 overflow-y-auto"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-lg border font-mono text-xs font-bold ${
              isSafe
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                : isAdvisory
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                  : "bg-rose-500/10 border-rose-500/30 text-rose-400"
            }`}
          >
            {station.kp}
          </div>
          <div>
            <h3 className="text-base font-semibold text-white tracking-tight">{station.name}</h3>
            <p className="text-xs font-mono text-white/50">{station.subseaLocation}</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white transition-colors"
          aria-label="Close telemetry panel"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Status Banner */}
      <div
        className={`px-6 py-3 border-b text-xs flex items-center gap-2.5 font-medium ${
          isSafe
            ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300"
            : isAdvisory
              ? "bg-amber-500/10 border-amber-500/20 text-amber-300"
              : "bg-rose-500/10 border-rose-500/20 text-rose-300"
        }`}
      >
        {isSafe && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
        {isAdvisory && <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />}
        {isCritical && <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 animate-pulse" />}
        <span>{station.statusLabel}</span>
      </div>

      {/* Main Telemetry Grid */}
      <div className="space-y-6 p-6">
        {/* Core Thermodynamics Card */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-teal flex items-center gap-2 mb-3">
            <Thermometer className="h-3.5 w-3.5" />
            Thermodynamic & Pressure State
          </h4>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg bg-black/20 p-2.5 border border-white/5">
              <span className="text-white/50 text-[11px] block">In situ fluid temperature</span>
              <span className="font-mono text-base font-semibold text-white">
                {station.fluidTempC} °C
              </span>
            </div>
            <div className="rounded-lg bg-black/20 p-2.5 border border-white/5">
              <span className="text-white/50 text-[11px] block">Fluid Pressure</span>
              <span className="font-mono text-base font-semibold text-white">
                {station.fluidPressureBarg} barg
              </span>
            </div>
            <div className="rounded-lg bg-black/20 p-2.5 border border-white/5">
              <span className="text-white/50 text-[11px] block">Hydrate Eq. Temp</span>
              <span className="font-mono text-base font-semibold text-white/80">
                {station.hydrateDissociationTempC} °C
              </span>
            </div>
            <div className="rounded-lg bg-black/20 p-2.5 border border-white/5">
              <span className="text-white/50 text-[11px] block">Hydrate Safety Margin</span>
              <span
                className={`font-mono text-base font-bold ${
                  station.hydrateMarginC > 5
                    ? "text-emerald-400"
                    : station.hydrateMarginC > 0
                      ? "text-amber-400"
                      : "text-rose-400"
                }`}
              >
                {station.hydrateMarginC > 0 ? `+${station.hydrateMarginC}` : station.hydrateMarginC}{" "}
                °C
              </span>
            </div>
          </div>
        </div>

        {/* Multiphase Fluid Characteristics */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-teal flex items-center gap-2 mb-3">
            <Waves className="h-3.5 w-3.5" />
            Multiphase Flow Regime
          </h4>
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between items-center py-1.5 border-b border-white/5">
              <span className="text-white/60">Flow Regime Classification</span>
              <span className="font-mono font-medium text-white">{station.flowRegime}</span>
            </div>
            <div className="flex justify-between items-center py-1.5 border-b border-white/5">
              <span className="text-white/60">Water Cut (WC)</span>
              <span className="font-mono font-medium text-white">{station.waterCutPercent} %</span>
            </div>
            <div className="flex justify-between items-center py-1.5 border-b border-white/5">
              <span className="text-white/60">Gas to oil ratio (GOR)</span>
              <span className="font-mono font-medium text-white">
                {station.gasOilRatioSm3} Sm³/Sm³
              </span>
            </div>
            <div className="flex justify-between items-center py-1.5">
              <span className="text-white/60">Seabed Bathymetry Depth</span>
              <span className="font-mono font-medium text-white">-{station.depthM} m (LAT)</span>
            </div>
          </div>
        </div>

        {/* Cathodic Protection & Integrity */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-teal flex items-center gap-2 mb-3">
            <ShieldCheck className="h-3.5 w-3.5" />
            Subsea Integrity & Asset Specs
          </h4>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg bg-black/20 p-2.5 border border-white/5">
              <span className="text-white/50 text-[11px] block">CP Potential</span>
              <span className="font-mono text-sm font-semibold text-emerald-400">
                {station.cathodicPotentialMv} mV (Ag/AgCl)
              </span>
            </div>
            <div className="rounded-lg bg-black/20 p-2.5 border border-white/5">
              <span className="text-white/50 text-[11px] block">Seabed Ambient Temp</span>
              <span className="font-mono text-sm font-semibold text-white">
                {station.seabedTempC} °C
              </span>
            </div>
          </div>
        </div>

        {/* Engineering Observations */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-white/50 block">
              Condition Summary
            </span>
            <p className="mt-1 text-xs text-white/80 leading-relaxed">{station.description}</p>
          </div>
          <div className="pt-2 border-t border-white/5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-teal block">
              Recommended Engineering Protocol
            </span>
            <p className="mt-1 text-xs text-white/90 leading-relaxed font-mono">
              {station.recommendedAction}
            </p>
          </div>
        </div>

        {/* CTA to live workspace */}
        <div className="pt-2">
          <Button
            asChild
            className="w-full bg-teal hover:bg-teal/90 text-navy-deep font-semibold"
            size="lg"
          >
            <Link to="/app">
              Open Assessment Workspace
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <p className="mt-2 text-center text-[10px] text-white/40 font-mono">
            Peng Robinson thermodynamic models are available in the platform workspace
          </p>
        </div>
      </div>
    </div>
  );
}

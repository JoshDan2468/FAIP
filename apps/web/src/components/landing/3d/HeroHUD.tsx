import {
  Activity,
  Box,
  Compass,
  Cpu,
  Eye,
  Info,
  Maximize2,
  RefreshCw,
  Sliders,
  Sparkles,
} from "lucide-react";
import { type SceneMode, type TelemetryPoint, TELEMETRY_STATIONS } from "./types";
import { Button } from "@/components/ui/button";

interface HeroHUDProps {
  mode: SceneMode;
  onSetMode: (mode: SceneMode) => void;
  activeStation: TelemetryPoint | null;
  onSelectStation: (station: TelemetryPoint | null) => void;
  onOpenDetails: () => void;
}

export function HeroHUD({
  mode,
  onSetMode,
  activeStation,
  onSelectStation,
  onOpenDetails,
}: HeroHUDProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row items-end sm:items-center justify-between gap-4">
        {/* Left: Mode Switcher & Telemetry Station Selectors */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl bg-navy-deep/85 p-1.5 border border-white/10 backdrop-blur-md shadow-2xl">
          {/* Mode Selector */}
          <div className="flex items-center rounded-lg bg-black/40 p-1 border border-white/5">
            <button
              onClick={() => onSetMode("story")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                mode === "story"
                  ? "bg-teal text-navy-deep font-semibold shadow-sm"
                  : "text-white/70 hover:text-white hover:bg-white/5"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Inspection Story</span>
            </button>

            <button
              onClick={() => onSetMode("digital-twin")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                mode === "digital-twin"
                  ? "bg-teal text-navy-deep font-semibold shadow-sm"
                  : "text-white/70 hover:text-white hover:bg-white/5"
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>Digital Twin Scan</span>
            </button>

            <button
              onClick={() => onSetMode("inspect")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                mode === "inspect"
                  ? "bg-teal text-navy-deep font-semibold shadow-sm"
                  : "text-white/70 hover:text-white hover:bg-white/5"
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Free Orbit</span>
            </button>
          </div>

          <div className="hidden h-5 w-px bg-white/10 sm:block" />

          {/* Quick Station Jumper */}
          <div className="flex items-center gap-1">
            {TELEMETRY_STATIONS.map((station) => {
              const isSelected = activeStation?.id === station.id;
              return (
                <button
                  key={station.id}
                  onClick={() => onSelectStation(isSelected ? null : station)}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-mono transition-all border ${
                    isSelected
                      ? "bg-teal/20 border-teal text-teal font-bold shadow-inner"
                      : "bg-white/[0.04] border-white/5 text-white/60 hover:text-white hover:border-white/20"
                  }`}
                  aria-label={`Jump to telemetry station ${station.kp}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      station.status === "safe"
                        ? "bg-emerald-400"
                        : station.status === "advisory"
                          ? "bg-amber-400"
                          : "bg-rose-400 animate-pulse"
                    }`}
                  />
                  <span>{station.kp}</span>
                </button>
              );
            })}

            {activeStation && (
              <button
                onClick={() => onSelectStation(null)}
                className="rounded-lg p-1.5 text-white/40 hover:text-white hover:bg-white/10 transition-colors"
                title="Reset Camera Target"
                aria-label="Reset Camera Target"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Right: Active Station Telemetry Pill / Details trigger */}
        {activeStation ? (
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl bg-navy-deep/90 border border-teal/40 p-2 pl-3 backdrop-blur-md shadow-2xl">
            <div className="flex flex-col text-left">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-bold text-teal">{activeStation.kp}</span>
                <span className="text-xs text-white/80 font-medium">{activeStation.name}</span>
              </div>
              <div className="text-[11px] font-mono text-white/50">
                T: {activeStation.fluidTempC}°C · P: {activeStation.fluidPressureBarg} bar · ΔT:{" "}
                <span
                  className={
                    activeStation.status === "safe"
                      ? "text-emerald-400"
                      : activeStation.status === "advisory"
                        ? "text-amber-400"
                        : "text-rose-400"
                  }
                >
                  {activeStation.hydrateMarginC > 0
                    ? `+${activeStation.hydrateMarginC}`
                    : activeStation.hydrateMarginC}
                  °C
                </span>
              </div>
            </div>
            <Button
              size="sm"
              onClick={onOpenDetails}
              className="bg-teal hover:bg-teal/90 text-navy-deep text-xs font-semibold h-8"
            >
              <Info className="h-3.5 w-3.5 mr-1" />
              Telemetry
            </Button>
          </div>
        ) : (
          <div className="hidden md:flex pointer-events-auto items-center gap-3 rounded-xl bg-navy-deep/80 border border-white/10 px-3.5 py-2 backdrop-blur-md text-[11px] font-mono text-white/60">
            <span className="flex items-center gap-1.5 text-teal">
              <Activity className="h-3 w-3 animate-pulse" />
              SYSTEM NORMAL
            </span>
            <span>•</span>
            <span>DEPTH: -1,240m</span>
            <span>•</span>
            <span>SEABED: 4.1°C</span>
            <span>•</span>
            <span>TRUNKLINE: 28" 5LPP</span>
          </div>
        )}
      </div>
    </div>
  );
}

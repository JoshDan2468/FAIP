import { Html } from "@react-three/drei";
import { type TelemetryPoint, TELEMETRY_STATIONS } from "./types";
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronRight } from "lucide-react";

interface SubseaAnnotationsProps {
  activeStationId?: string | undefined;
  onSelectStation: (station: TelemetryPoint) => void;
}

export function SubseaAnnotations({ activeStationId, onSelectStation }: SubseaAnnotationsProps) {
  return (
    <group name="subsea-spatial-annotations">
      {TELEMETRY_STATIONS.map((station) => {
        const isActive = activeStationId === station.id;
        const [x, y, z] = station.position;

        return (
          <group key={`annotation-${station.id}`} position={[x, y + 1.2, z]}>
            <Html center distanceFactor={16} zIndexRange={[100, 0]}>
              <div
                role="button"
                tabIndex={0}
                aria-label={`Inspect ${station.name} at ${station.kp}. Status: ${station.statusLabel}`}
                onClick={() => onSelectStation(station)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectStation(station);
                  }
                }}
                className={`group flex items-center gap-2 cursor-pointer rounded-lg border px-2.5 py-1.5 backdrop-blur-md transition-all duration-300 select-none shadow-xl ${
                  isActive
                    ? "bg-navy-deep/95 border-teal text-white ring-2 ring-teal/40 scale-105"
                    : "bg-navy-deep/80 border-white/20 text-slate-200 hover:border-teal/60 hover:bg-navy-deep/90 hover:scale-102"
                }`}
              >
                {/* Status indicator icon */}
                {station.status === "safe" && (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                )}
                {station.status === "advisory" && (
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                )}
                {station.status === "critical" && (
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 animate-pulse" />
                )}

                {/* Telemetry snippet */}
                <div className="flex flex-col text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold tracking-wider text-teal">
                      {station.kp}
                    </span>
                    <span className="text-xs font-medium text-white/90 truncate max-w-[140px]">
                      {station.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-white/60 font-mono">
                    <span>T: {station.fluidTempC}°C</span>
                    <span>•</span>
                    <span>P: {station.fluidPressureBarg} bar</span>
                    <span>•</span>
                    <span
                      className={`font-semibold ${
                        station.status === "safe"
                          ? "text-emerald-400"
                          : station.status === "advisory"
                            ? "text-amber-400"
                            : "text-rose-400"
                      }`}
                    >
                      ΔT:{" "}
                      {station.hydrateMarginC > 0
                        ? `+${station.hydrateMarginC}`
                        : station.hydrateMarginC}
                      °C
                    </span>
                  </div>
                </div>

                <ChevronRight className="h-3.5 w-3.5 text-white/40 group-hover:text-teal group-hover:translate-x-0.5 transition-all shrink-0 ml-1" />
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
}

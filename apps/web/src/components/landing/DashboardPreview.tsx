import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

/**
 * Static, SSR-safe SVG visualisation used in marketing previews of the
 * engineering workspace. Hand-rolled so it renders identically during SSR
 * and hydration.
 */

type Series = { label: string; color: string; points: number[] };

function buildPath(points: number[], width: number, height: number, max: number) {
  const step = width / (points.length - 1);
  const y = (v: number) => height - (v / max) * height;
  return points
    .map((v, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)},${y(v).toFixed(1)}`)
    .join(" ");
}

export function Sparkline({
  series,
  width = 320,
  height = 96,
  className,
}: {
  series: Series[];
  width?: number;
  height?: number;
  className?: string;
}) {
  const max = Math.max(...series.flatMap((s) => s.points)) * 1.15;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn("w-full", className)}
      role="img"
      aria-label="Demonstration data chart"
    >
      {[0.25, 0.5, 0.75].map((f) => (
        <line
          key={f}
          x1="0"
          x2={width}
          y1={height * f}
          y2={height * f}
          className="stroke-hairline"
          strokeDasharray="3 4"
        />
      ))}
      {series.map((s) => (
        <path
          key={s.label}
          d={buildPath(s.points, width, height, max)}
          fill="none"
          stroke={s.color}
          strokeWidth="2"
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}

export function AreaPreview({ className }: { className?: string }) {
  const series: Series[] = [
    {
      label: "Pressure",
      color: "oklch(0.657 0.112 194.8)",
      points: [42, 46, 44, 52, 58, 55, 61, 66, 63, 70, 72, 76],
    },
    {
      label: "Temperature",
      color: "oklch(0.75 0.14 80)",
      points: [30, 32, 28, 34, 31, 36, 33, 38, 35, 40, 37, 42],
    },
    {
      label: "Hydrate margin",
      color: "oklch(0.58 0.22 25)",
      points: [12, 10, 14, 9, 12, 8, 10, 7, 9, 6, 8, 5],
    },
  ];
  const legend = [
    { label: "Pipeline pressure (barg)", color: "oklch(0.657 0.112 194.8)" },
    { label: "Temperature (°C)", color: "oklch(0.75 0.14 80)" },
    { label: "Hydrate formation margin", color: "oklch(0.58 0.22 25)" },
  ];
  return (
    <div className={className}>
      <Sparkline series={series} height={120} />
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
        {legend.map((l) => (
          <span key={l.label} className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-block h-0.5 w-4 rounded-full" style={{ background: l.color }} />
            {l.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Compact fake "risk distribution" bars for the marketing preview. */
export function RiskBars({ className }: { className?: string }) {
  const rows = [
    { label: "Low", pct: 62, tone: "bg-risk-low" },
    { label: "Medium", pct: 24, tone: "bg-risk-medium" },
    { label: "High", pct: 10, tone: "bg-risk-high" },
    { label: "Critical", pct: 4, tone: "bg-risk-critical" },
  ];
  return (
    <div className={cn("space-y-2.5", className)}>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-3">
          <span className="w-16 font-mono text-[11px] text-muted-foreground">{r.label}</span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div className={cn("h-full rounded-full", r.tone)} style={{ width: `${r.pct}%` }} />
          </div>
          <span className="w-9 text-right font-mono text-[11px] text-muted-foreground">
            {r.pct}%
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * A believable, static preview of the engineering workspace used on the
 * landing page. Clearly labelled as demonstration data.
 */
export function DashboardPreview() {
  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-navy text-primary-foreground shadow-2xl">
      {/* Window bar */}
      <div className="flex items-center justify-between border-b border-white/10 bg-slate-deep px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="ml-3 font-mono text-[11px] text-primary-foreground/50">
            faip · workspace · hydrate-risk-overview
          </span>
        </div>
        <Badge variant="outline" className="border-teal/40 text-teal">
          Demo data
        </Badge>
      </div>

      <div className="grid gap-4 p-5 sm:grid-cols-[1fr_240px]">
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {[
              { k: "Active assets", v: "12" },
              { k: "Assessments (30d)", v: "48" },
              { k: "High-risk flags", v: "3" },
            ].map((kpi) => (
              <div key={kpi.k} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                <p className="text-[11px] uppercase tracking-wider text-primary-foreground/50">
                  {kpi.k}
                </p>
                <p className="mt-1 font-mono text-xl font-medium text-teal">{kpi.v}</p>
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-medium text-primary-foreground/70">
                Operating conditions — NWP-204 (demo)
              </p>
              <span className="font-mono text-[10px] text-primary-foreground/40">Last 12 h</span>
            </div>
            <AreaPreview />
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
            <p className="mb-3 text-xs font-medium text-primary-foreground/70">
              Risk classification
            </p>
            <RiskBars />
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
            <p className="mb-3 text-xs font-medium text-primary-foreground/70">Latest assessment</p>
            <div className="space-y-2 font-mono text-[11px] text-primary-foreground/60">
              <div className="flex justify-between">
                <span>Asset</span>
                <span className="text-primary-foreground/85">NWP-204</span>
              </div>
              <div className="flex justify-between">
                <span>Model</span>
                <span className="text-primary-foreground/85">v0.9 (demo)</span>
              </div>
              <div className="flex justify-between">
                <span>Score</span>
                <span className="text-risk-medium">0.42</span>
              </div>
              <div className="flex justify-between">
                <span>Class</span>
                <span className="text-risk-medium">Medium</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <p className="border-t border-white/10 px-5 py-2.5 text-[10px] text-primary-foreground/40">
        Simulated demonstration output — not a validated blockage probability. Engineering review
        required before operational decisions.
      </p>
    </div>
  );
}

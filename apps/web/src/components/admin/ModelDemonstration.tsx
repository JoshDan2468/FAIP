import { useMemo, useRef, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, Download, Play, ShieldCheck } from "lucide-react";
import type { InternalModelDemoBaseline, InternalModelDemoResponse } from "@faip/contracts";
import { Button } from "@/components/ui/button";
import { runServerAdminModelDemo } from "@/lib/admin";
import { downloadInternalModelDemoPdf } from "@/lib/internal-model-demo-pdf";
import { feedback } from "@/lib/feedback";

export function ModelDemonstration({
  enabled,
  baseline,
}: {
  enabled: boolean;
  baseline: InternalModelDemoBaseline;
}) {
  const [result, setResult] = useState<InternalModelDemoResponse>();
  const [busy, setBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [error, setError] = useState("");
  const runPending = useRef(false);
  const exportPending = useRef(false);
  const trace = useMemo(
    () =>
      result?.prediction.transient.time.map((time, index) => ({
        time,
        temperature: result.prediction.transient.temperature_profile[index],
      })) ?? [],
    [result],
  );

  async function run() {
    if (runPending.current) return;
    runPending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await runServerAdminModelDemo({ data: {} });
      setResult(response);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The internal model demonstration failed.");
    } finally {
      runPending.current = false;
      setBusy(false);
    }
  }

  async function exportPdf() {
    if (!result || exportPending.current) return;
    exportPending.current = true;
    setExportBusy(true);
    setError("");
    try {
      await downloadInternalModelDemoPdf(result);
      feedback.success("internal-demo-download", "PDF download started.");
    } catch {
      setError("The internal PDF could not be generated. Please try again.");
    } finally {
      exportPending.current = false;
      setExportBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-teal-strong">
          Restricted operator tool
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-navy">Model Demonstration</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
          Runs the verified server-controlled baseline through the private model service. Customer
          scenario execution and prediction entitlements remain disabled.
        </p>
      </header>

      <section
        className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950"
        aria-label="Scientific limitations"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Internal demonstration only - scientifically unvalidated
            </p>
            <p className="mt-1 text-sm leading-5">
              Do not use these outputs for operating decisions. Input units and scientific
              acceptance ranges have not been approved. This screen shows actual model output and
              does not provide operational recommendations.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-background p-5 lg:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-navy">Verified baseline inputs</h2>
            <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
              SHA-256 {baseline.inputSha256}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Model bundle {baseline.modelVersion}. Units are unresolved for all inputs.
            </p>
          </div>
          <Button onClick={() => void run()} disabled={!enabled || busy} className="shrink-0">
            <Play className="mr-2 h-4 w-4" aria-hidden="true" />
            {busy ? "Running verified model…" : "Run Demonstration"}
          </Button>
        </div>
        {!enabled && (
          <p
            className="mt-4 rounded-md border border-border bg-surface-alt p-3 text-sm text-muted-foreground"
            role="status"
          >
            Internal model demonstration is disabled by server configuration. It is also blocked in
            production.
          </p>
        )}
        <div className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {Object.entries(baseline.inputs).map(([name, value]) => (
            <div
              key={name}
              className="min-w-0 rounded-md border border-border bg-surface-alt px-3 py-2"
            >
              <p className="font-mono text-[11px] text-muted-foreground">{name}</p>
              <p className="mt-1 break-all text-sm font-medium tabular-nums text-foreground">
                {value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {error && (
        <p
          className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
          role="alert"
        >
          {error}
        </p>
      )}
      {busy && (
        <p className="text-sm text-muted-foreground" role="status">
          The private inference service is processing the baseline input. Please keep this page
          open.
        </p>
      )}

      {result && (
        <div className="space-y-4" aria-live="polite">
          <section className="overflow-hidden rounded-xl border border-[#24404f] bg-[#07141e] text-slate-100 shadow-lg">
            <header className="flex flex-col gap-4 border-b border-[#24404f] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-teal-300" aria-hidden="true" />
                  <p className="text-sm font-semibold text-teal-200">
                    Actual model response received
                  </p>
                  <span className="rounded-sm border border-amber-400/40 bg-amber-400/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-200">
                    Internal · unvalidated
                  </span>
                </div>
                <h2 className="mt-2 text-xl font-semibold tracking-tight text-white sm:text-2xl">
                  Engineering response
                </h2>
                <p className="mt-1 break-words text-xs leading-5 text-slate-300">
                  Executed {new Date(result.executedAt).toLocaleString()} · Model{" "}
                  {result.modelVersion}
                </p>
              </div>
              <Button
                variant="outline"
                className="shrink-0 border-slate-500 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white"
                onClick={() => void exportPdf()}
                disabled={exportBusy}
              >
                <Download className="mr-2 h-4 w-4" aria-hidden="true" />
                {exportBusy ? "Preparing PDF…" : "Download internal PDF"}
              </Button>
            </header>

            <div className="grid min-w-0 lg:grid-cols-[minmax(190px,0.72fr)_minmax(0,1.9fr)_minmax(220px,0.82fr)]">
              <aside className="border-b border-[#24404f] bg-[#0a202c] p-5 lg:border-b-0 lg:border-r">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-300">
                  Model-returned risk label
                </p>
                <p className="mt-3 break-words text-3xl font-semibold tracking-tight text-white">
                  {result.prediction.risk_level}
                </p>
                <p className="mt-1 text-xs text-slate-300">Classification code</p>
                <p className="mt-0.5 font-mono text-xl tabular-nums text-teal-200">
                  {result.prediction.classification}
                </p>
                <div className="mt-5 border-t border-[#294655] pt-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-300">
                    Model hydrate flag
                  </p>
                  <p className="mt-2 flex items-center gap-2 text-sm font-medium text-white">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${result.prediction.physics.hydrate_flag ? "bg-amber-400" : "bg-teal-300"}`}
                      aria-hidden="true"
                    />
                    {result.prediction.physics.hydrate_flag ? "True" : "False"}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-slate-300">
                    This is the model's returned flag, not a confirmed pipeline condition.
                  </p>
                </div>
              </aside>

              <section className="min-w-0 border-b border-[#24404f] p-5 sm:p-6 lg:border-b-0 lg:border-r">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal-200">
                      Returned model data
                    </p>
                    <h3 className="mt-1 text-lg font-semibold text-white">
                      Transient temperature profile
                    </h3>
                    <p className="mt-1 text-xs text-slate-300">
                      {trace.length} service samples · time and temperature units unresolved
                    </p>
                  </div>
                  <p className="shrink-0 text-xs text-slate-300">
                    Dashed reference: returned hydrate equilibrium output
                  </p>
                </div>
                {trace.length > 0 ? (
                  <div
                    className="mt-5 h-64 w-full min-w-0 sm:h-72"
                    role="img"
                    aria-label="Actual returned model temperature profile over model time, with the returned hydrate equilibrium value shown as a reference. Units are unresolved."
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={trace} margin={{ top: 8, right: 10, left: -18, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 5" stroke="#28404c" />
                        <XAxis
                          dataKey="time"
                          tick={{ fontSize: 10, fill: "#b8c9d0" }}
                          tickLine={{ stroke: "#58717c" }}
                          axisLine={{ stroke: "#58717c" }}
                          tickFormatter={(value) =>
                            Number(value).toLocaleString("en", { maximumFractionDigits: 2 })
                          }
                        />
                        <YAxis
                          tick={{ fontSize: 10, fill: "#b8c9d0" }}
                          tickLine={{ stroke: "#58717c" }}
                          axisLine={{ stroke: "#58717c" }}
                          width={48}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0b202b",
                            border: "1px solid #42606e",
                            borderRadius: 4,
                            color: "#f1f7f8",
                          }}
                          labelStyle={{ color: "#b8c9d0" }}
                          formatter={(value) => [String(value), "Returned temperature"]}
                          labelFormatter={(value) => `Model time: ${value} (unit unresolved)`}
                        />
                        <ReferenceLine
                          y={result.prediction.transient.hydrate_equilibrium}
                          stroke="#f4b860"
                          strokeDasharray="5 5"
                          ifOverflow="extendDomain"
                        />
                        <Line
                          type="monotone"
                          dataKey="temperature"
                          name="Returned temperature"
                          stroke="#54d4ca"
                          strokeWidth={2.5}
                          dot={false}
                          activeDot={{ r: 4, fill: "#54d4ca", stroke: "#07141e", strokeWidth: 2 }}
                          isAnimationActive={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p
                    className="mt-5 rounded border border-[#42606e] bg-[#0a202c] p-4 text-sm text-slate-200"
                    role="status"
                  >
                    The service returned no transient samples for this response.
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[11px] text-slate-300">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-0.5 w-4 bg-teal-300" aria-hidden="true" />
                    Returned temperature
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span
                      className="h-0.5 w-4 border-t border-dashed border-amber-300"
                      aria-hidden="true"
                    />
                    Hydrate equilibrium output · unit unresolved
                  </span>
                </div>
              </section>

              <aside className="min-w-0 p-5 sm:p-6">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal-200">
                  Additional outputs
                </p>
                <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                  <Output
                    label="Severity output"
                    value={String(result.prediction.severity)}
                    note="Raw model output; not a percentage or probability."
                  />
                  <Output
                    label="Maximum subcooling"
                    value={String(result.prediction.physics.max_subcooling)}
                    note="Unit unresolved."
                  />
                  <Output
                    label="Hydrate equilibrium"
                    value={String(result.prediction.transient.hydrate_equilibrium)}
                    note="Transient output; unit unresolved."
                  />
                  <Output
                    label="Minimum temperature"
                    value={String(result.prediction.transient.min_temperature)}
                    note="Transient output; unit unresolved."
                  />
                </dl>
              </aside>
            </div>

            <footer className="border-t border-[#24404f] bg-[#091923] px-5 py-4 sm:px-6">
              <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-start">
                <div>
                  <p className="text-xs font-semibold text-amber-200">
                    Internal demonstration only · scientifically unvalidated
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-300">
                    Do not use these outputs for operating decisions. Input definitions, units and
                    acceptance ranges have not been approved. No operational recommendation is
                    generated.
                  </p>
                </div>
                <p className="break-all font-mono text-[10px] leading-5 text-slate-300">
                  Input SHA-256 {result.inputSha256}
                </p>
              </div>
            </footer>
          </section>

          <section className="rounded-lg border border-border bg-background p-5">
            <h2 className="font-semibold text-navy">Shutdown analysis</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              A separate shutdown-analysis result is not exposed by the private FAIP inference
              service. No shutdown recommendation is generated here.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

function Output({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0 rounded border border-[#294655] bg-[#0a202c] p-3">
      <dt className="text-[11px] leading-4 text-slate-300">{label}</dt>
      <dd className="mt-1 break-words text-lg font-semibold tabular-nums text-white">{value}</dd>
      {note && <p className="mt-1 text-[10px] leading-4 text-slate-300">{note}</p>}
    </div>
  );
}

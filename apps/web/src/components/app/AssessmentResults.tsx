import { useState } from "react";
import { modelInputSpecification, type PersistentAssessment } from "@faip/contracts";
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
import { AnalysisPipelinePanel } from "./AnalysisPipelinePanel";
import { fieldLabels } from "./ScenarioInputEditor";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { dateTime } from "@/lib/engineering";
export function AssessmentResults({ assessment }: { assessment: PersistentAssessment }) {
  const [tab, setTab] = useState("overview");
  const output = assessment.modelOutputSnapshot;
  if (assessment.status !== "completed" || !output) return null;
  const trace = output.transient.time.map((time, index) => ({
    time,
    temperature: output.transient.temperatureProfile[index],
  }));
  return (
    <section
      aria-labelledby="analysis-results-title"
      className="space-y-5 rounded-lg border border-border bg-background p-4 sm:p-6"
    >
      <header>
        <p className="engineering-eyebrow">Saved analysis</p>
        <h3 id="analysis-results-title" className="text-xl font-semibold">
          Research-model results
        </h3>
        <p className="mt-2 text-sm text-muted-foreground">
          Completed{" "}
          {assessment.completedAt
            ? dateTime(assessment.completedAt)
            : "completion time unavailable"}
          . Original FAIP research model, version 2.1.
        </p>
      </header>
      <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm leading-6 text-amber-950">
        Internal demonstration only. These research-model outputs are scientifically unvalidated and
        must not be used for operational engineering decisions. Input definitions, units and
        operating ranges remain unapproved.
      </p>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList
          aria-label="Completed analysis views"
          className="h-auto w-full flex-wrap justify-start gap-1 bg-surface-alt p-1"
        >
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="charts">Technical charts</TabsTrigger>
          <TabsTrigger value="pipeline">3D pipeline</TabsTrigger>
          <TabsTrigger value="inputs">Submitted inputs</TabsTrigger>
          <TabsTrigger value="limitations">Model limitations</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="space-y-5 pt-4">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Output
              label="Model-returned hydrate risk"
              value={output.riskLabel}
              note={`Classification code: ${output.classification}. This is the model's classification, not a verified pipeline condition.`}
            />
            <Output
              label="Raw severity score"
              value={String(output.severity)}
              note="Raw model output; not a percentage, probability or confidence score."
            />
            <Output
              label="Hydrate detection flag"
              value={output.hydrateFlag ? "True" : "False"}
              note="Model-returned flag; not field confirmation."
            />
            <Output
              label="Maximum subcooling"
              value={String(output.maxSubcooling)}
              note="Scientific unit unresolved."
            />
          </dl>
          <p className="text-sm leading-6 text-muted-foreground">
            These are the saved model outputs for the selected immutable engineering snapshot. Open
            Technical charts to inspect returned samples, or 3D pipeline to inspect the associated
            asset schematic.
          </p>
          <a
            href={`/app/workspaces/${assessment.organisationId}/reports`}
            className="inline-flex min-h-10 items-center text-sm font-medium text-primary underline underline-offset-4"
          >
            Open input-review PDF exports
          </a>
          <p className="text-xs text-muted-foreground">
            Existing exports contain saved input and provenance review only. Prediction-result PDF
            reporting is not available here.
          </p>
        </TabsContent>
        <TabsContent value="charts" className="space-y-5 pt-4">
          <section aria-labelledby="transient-results-title">
            <h4 id="transient-results-title" className="font-semibold">
              Transient temperature profile
            </h4>
            <p className="mt-1 text-xs text-muted-foreground">
              {trace.length} persisted model samples. Horizontal axis: model time (unit unresolved).
              Vertical axis: temperature (unit unresolved). Dashed line: model-returned hydrate
              equilibrium.
            </p>
            <div
              className="mt-4 h-64 min-w-0 sm:h-80"
              role="img"
              aria-label="Actual persisted model temperature profile and hydrate equilibrium reference. Time and temperature units are unresolved."
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trace} margin={{ top: 10, right: 15, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 4" stroke="#dbe2ea" />
                  <XAxis
                    dataKey="time"
                    type="number"
                    domain={["dataMin", "dataMax"]}
                    tick={{ fontSize: 11, fill: "#536579" }}
                    tickFormatter={(value) =>
                      Number(value).toLocaleString("en", { maximumFractionDigits: 2 })
                    }
                  />
                  <YAxis tick={{ fontSize: 11, fill: "#536579" }} width={48} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#fff",
                      border: "1px solid #bbc8d5",
                      color: "#172b41",
                    }}
                    formatter={(value) => [String(value), "Returned temperature"]}
                    labelFormatter={(value) => `Model time: ${value} (unit unresolved)`}
                  />
                  <ReferenceLine
                    y={output.transient.hydrateEquilibrium}
                    stroke="#9b6418"
                    strokeDasharray="5 5"
                    ifOverflow="extendDomain"
                  />
                  <Line
                    type="linear"
                    dataKey="temperature"
                    name="Returned temperature"
                    stroke="#163c62"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Output
              label="Hydrate equilibrium output"
              value={String(output.transient.hydrateEquilibrium)}
              note="Transient output; unit unresolved."
            />
            <Output
              label="Minimum temperature output"
              value={String(output.transient.minTemperature)}
              note="Transient output; unit unresolved."
            />
          </dl>
        </TabsContent>
        <TabsContent value="pipeline" className="pt-4">
          <AnalysisPipelinePanel
            key={`${assessment.organisationId}:${assessment.id}:${assessment.assetId}`}
            assessment={assessment}
          />
        </TabsContent>
        <TabsContent value="inputs" className="space-y-4 pt-4">
          <h4 className="font-semibold">Submitted engineering inputs</h4>
          <p className="text-sm text-muted-foreground">
            Exact persisted immutable values and source notes used for this analysis. Model input
            units and definitions remain unresolved; current asset properties do not replace these
            submitted values.
          </p>
          <dl className="grid gap-3 sm:grid-cols-2">
            {modelInputSpecification.map((field) => (
              <div key={field.name} className="min-w-0 border-b border-border py-3">
                <dt className="text-sm font-medium">
                  {fieldLabels[field.name]}{" "}
                  <code className="text-xs text-muted-foreground">{field.name}</code>
                </dt>
                <dd className="mt-2 break-words text-sm">
                  {String(assessment.inputSnapshot[field.name])}
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Source: {assessment.inputProvenanceSnapshot[field.name]}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </TabsContent>
        <TabsContent value="limitations" className="space-y-4 pt-4">
          <h4 className="font-semibold">Model information and scientific limitations</h4>
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Model identification</dt>
              <dd className="mt-1">Original FAIP research model, version 2.1</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Execution status</dt>
              <dd className="mt-1">Completed internal demonstration</dd>
            </div>
          </dl>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-muted-foreground">
            <li>Research-model outputs are not validated for operational engineering decisions.</li>
            <li>
              Input definitions, units, operating ranges and acceptance thresholds remain
              unapproved.
            </li>
            <li>Raw severity is not a probability, percentage or confidence score.</li>
            <li>
              Transient series are returned model samples; their time and temperature units remain
              unresolved.
            </li>
            <li>
              The model does not provide pipeline routes, blockage locations, spatial temperatures
              or hydrate distributions.
            </li>
            <li>
              The 3D view is a schematic based on current saved asset properties. It is not a frozen
              asset snapshot or a physical simulation.
            </li>
          </ul>
        </TabsContent>
      </Tabs>
      {tab !== "pipeline" && (
        <p className="text-xs leading-5 text-muted-foreground">
          Results above come from the persisted execution record. The reviewed immutable input
          snapshot and source notes are available in Submitted inputs. No operational
          recommendations or validated physical simulation are provided.
        </p>
      )}
    </section>
  );
}
function Output({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="min-w-0 border-b border-border pb-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-2 break-words text-2xl font-semibold">{value}</dd>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{note}</p>
    </div>
  );
}

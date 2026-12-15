import type { PersistentAssessment } from "@faip/contracts";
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

export function TransientAnalysisChart({ assessment }: { assessment: PersistentAssessment }) {
  const output = assessment.modelOutputSnapshot;
  if (!output || assessment.status !== "completed") return null;
  const trace = output.transient.time.map((time, index) => ({
    time,
    temperature: output.transient.temperatureProfile[index],
  }));
  return (
    <div
      className="transient-analysis-chart"
      role="img"
      aria-label="Actual persisted model temperature profile and hydrate equilibrium reference. Time and temperature units are unresolved."
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={trace} margin={{ top: 12, right: 20, left: -12, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 4" stroke="#e0e7ee" vertical={false} />
          <XAxis
            dataKey="time"
            type="number"
            domain={["dataMin", "dataMax"]}
            tick={{ fontSize: 10, fill: "#64748b" }}
            tickFormatter={(value) =>
              Number(value).toLocaleString("en", { maximumFractionDigits: 1 })
            }
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 10, fill: "#64748b" }}
            width={48}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#fff",
              border: "1px solid #c9d5e1",
              borderRadius: 8,
              color: "#172b41",
            }}
            formatter={(value) => [String(value), "Returned temperature"]}
            labelFormatter={(value) => `Model time: ${value} (unit unresolved)`}
          />
          <ReferenceLine
            y={output.transient.hydrateEquilibrium}
            stroke="#b47a19"
            strokeDasharray="5 5"
            ifOverflow="extendDomain"
          />
          <Line
            type="linear"
            dataKey="temperature"
            name="Returned temperature"
            stroke="#1d65a4"
            strokeWidth={2.5}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

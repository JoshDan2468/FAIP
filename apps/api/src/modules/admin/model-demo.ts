import { createHash } from "node:crypto";
import {
  inferenceInputSchema,
  internalModelDemoResponseSchema,
  type InferenceInput,
  type InferenceResponse,
  type InternalModelDemoResponse,
} from "@faip/contracts";

// This immutable fixture is the exact baseline from Salim's source sample and
// the private service regression capture. Never accept scenario data here.
const baseline = inferenceInputSchema.parse({
  T_inlet: 40.0,
  P_inlet: 220.0,
  Q_gas: 55.0,
  Q_oil: 8000.0,
  Q_water: 6500.0,
  D_pipe: 0.2,
  T_seawater: 4.0,
  gas_gravity: 0.74,
  oil_API: 31.0,
  salinity: 1.0,
  H2S: 0.03,
  CO2: 2.5,
  wax_content: 4.0,
  asphaltene_index: 1.2,
  insulation: 0,
  chemical_injection: 0.0,
  age_days: 1500.0,
  shutdown_time: 48.0,
});
export const MODEL_DEMO_BASELINE: Readonly<InferenceInput> = Object.freeze(baseline);
export const MODEL_DEMO_BASELINE_SHA256 = "3376a07a8c52e570c8e925477609acb8531e8a316e48e8a4283e0a0cb0a60044";
export const MODEL_DEMO_MODEL_VERSION = "legacy-v2.1-6dd24a11d145";

const actualBaselineHash = createHash("sha256").update(JSON.stringify(baseline)).digest("hex");
if (actualBaselineHash !== MODEL_DEMO_BASELINE_SHA256)
  throw new Error("Internal model demonstration fixture integrity check failed");

export function projectInternalModelDemo(
  output: InferenceResponse,
  executedAt = new Date(),
): InternalModelDemoResponse {
  if (output.modelVersion !== MODEL_DEMO_MODEL_VERSION)
    throw new Error("MODEL_VERSION_UNEXPECTED");
  const { prediction } = output;
  // Do not return the upstream operational-status or recommendation fields.
  return internalModelDemoResponseSchema.parse({
    demoOnly: true,
    scientificStatus: "unvalidated",
    executedAt: executedAt.toISOString(),
    modelVersion: output.modelVersion,
    inputSha256: MODEL_DEMO_BASELINE_SHA256,
    inputs: MODEL_DEMO_BASELINE,
    prediction: {
      classification: prediction.classification,
      severity: prediction.severity,
      risk_level: prediction.risk_level,
      physics: prediction.physics,
      transient: prediction.transient,
    },
  });
}

import { z } from "zod";

// Raw legacy model values. Units/envelope require owner confirmation before UI mapping.
const finite = z.number().finite();
export const inferenceInputSchema = z
  .object({
    T_inlet: finite,
    P_inlet: finite,
    Q_gas: finite,
    Q_oil: finite,
    Q_water: finite,
    D_pipe: finite,
    T_seawater: finite,
    gas_gravity: finite,
    oil_API: finite,
    salinity: finite,
    H2S: finite,
    CO2: finite,
    wax_content: finite,
    asphaltene_index: finite,
    insulation: finite.int(),
    chemical_injection: finite,
    age_days: finite,
    shutdown_time: finite,
  })
  .strict();
export const inferenceResponseSchema = z
  .object({
    modelVersion: z.string().regex(/^legacy-v2\.1-[a-f0-9]{12}$/),
    prediction: z
      .object({
        classification: z.union([z.literal(0), z.literal(1), z.literal(2)]),
        severity: finite,
        risk_level: z.enum(["LOW", "MEDIUM", "HIGH"]),
        operational_status: z.string().max(1000),
        physics: z.object({ max_subcooling: finite, hydrate_flag: z.boolean() }).strict(),
        transient: z
          .object({
            time: z.array(finite).length(100),
            temperature_profile: z.array(finite).length(100),
            hydrate_equilibrium: finite,
            max_subcooling: finite,
            min_temperature: finite,
          })
          .strict(),
        insights: z.array(z.string().max(2000)).max(20),
        observations: z.array(z.string().max(2000)).max(20),
        recommendations: z.array(z.string().max(2000)).max(20),
      })
      .strict(),
  })
  .strict();

// Narrow projection for the internal demonstration. Operational guidance and
// unreviewed model commentary are deliberately excluded from the browser/API.
export const internalModelDemoResponseSchema = z.object({
  demoOnly: z.literal(true),
  scientificStatus: z.literal("unvalidated"),
  executedAt: z.string().datetime({ offset: true }),
  modelVersion: z.string().regex(/^legacy-v2\.1-[a-f0-9]{12}$/),
  inputSha256: z.string().regex(/^[a-f0-9]{64}$/),
  inputs: inferenceInputSchema,
  prediction: z.object({
    classification: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    severity: finite,
    risk_level: z.enum(["LOW", "MEDIUM", "HIGH"]),
    physics: z.object({ max_subcooling: finite, hydrate_flag: z.boolean() }).strict(),
    transient: z.object({
      time: z.array(finite).length(100),
      temperature_profile: z.array(finite).length(100),
      hydrate_equilibrium: finite,
      max_subcooling: finite,
      min_temperature: finite,
    }).strict(),
  }).strict(),
}).strict();
export const internalModelDemoBaselineSchema = z.object({
  modelVersion: z.string().regex(/^legacy-v2\.1-[a-f0-9]{12}$/),
  inputSha256: z.string().regex(/^[a-f0-9]{64}$/),
  inputs: inferenceInputSchema,
}).strict();
export type InferenceInput = z.infer<typeof inferenceInputSchema>;
export type InferenceResponse = z.infer<typeof inferenceResponseSchema>;
export type InternalModelDemoResponse = z.infer<typeof internalModelDemoResponseSchema>;
export type InternalModelDemoBaseline = z.infer<typeof internalModelDemoBaselineSchema>;

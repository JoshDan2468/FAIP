import { z } from "zod";

const finite = z.number().finite();
const sourceNote = z.string().trim().min(1).max(500);

// Draft values keep the model's exact raw field names. This is not the complete
// prediction request: a draft may omit any number of inputs while being prepared.
export const scenarioModelInputsSchema = z
  .object({
    T_inlet: finite.optional(),
    P_inlet: finite.optional(),
    Q_gas: finite.optional(),
    Q_oil: finite.optional(),
    Q_water: finite.optional(),
    D_pipe: finite.optional(),
    T_seawater: finite.optional(),
    gas_gravity: finite.optional(),
    oil_API: finite.optional(),
    salinity: finite.optional(),
    H2S: finite.optional(),
    CO2: finite.optional(),
    wax_content: finite.optional(),
    asphaltene_index: finite.optional(),
    insulation: z.number().int().optional(),
    chemical_injection: finite.optional(),
    age_days: finite.optional(),
    shutdown_time: finite.optional(),
  })
  .strict();

export const scenarioInputSourcesSchema = z
  .object({
    T_inlet: sourceNote.optional(),
    P_inlet: sourceNote.optional(),
    Q_gas: sourceNote.optional(),
    Q_oil: sourceNote.optional(),
    Q_water: sourceNote.optional(),
    D_pipe: sourceNote.optional(),
    T_seawater: sourceNote.optional(),
    gas_gravity: sourceNote.optional(),
    oil_API: sourceNote.optional(),
    salinity: sourceNote.optional(),
    H2S: sourceNote.optional(),
    CO2: sourceNote.optional(),
    wax_content: sourceNote.optional(),
    asphaltene_index: sourceNote.optional(),
    insulation: sourceNote.optional(),
    chemical_injection: sourceNote.optional(),
    age_days: sourceNote.optional(),
    shutdown_time: sourceNote.optional(),
  })
  .strict();

export const modelInputSpecification = [
  {
    name: "T_inlet",
    expectedType: "finite number",
    required: true,
    meaning: "Temperature at an input point named inlet; measurement point and basis are not defined.",
    candidateUnit: "°C appears in legacy labels; owner confirmation is pending.",
    dataOwner: "scenario",
    ownershipStatus: "candidate",
    source: "Original InputData declaration in apps/api/flowassurance_modelv2_1-main/app/main.py; strict migrated schema in services/inference/faip_inference/schemas.py.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm the inlet measurement point, phase/basis, unit, and training envelope.",
  },
  {
    name: "P_inlet",
    expectedType: "finite number",
    required: true,
    meaning: "Pressure at an input point named inlet; absolute versus gauge reference is unresolved.",
    candidateUnit: "bar appears in legacy labels; reference and training unit are unconfirmed.",
    dataOwner: "scenario",
    ownershipStatus: "candidate",
    source: "Original InputData declaration and active prediction code; docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm pressure reference (absolute/gauge), unit, source measurement and valid envelope.",
  },
  {
    name: "Q_gas",
    expectedType: "finite number",
    required: true,
    meaning: "Gas flow input; rate basis and reference conditions are unresolved.",
    candidateUnit: "Legacy UI uses MMscfd while the model report labels m³/s; no confirmed conversion.",
    dataOwner: "scenario",
    ownershipStatus: "unresolved",
    source: "Original InputData declaration; legacy UI/report and mapping audit in docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Resolve unit, standard conditions and rate basis before use.",
  },
  {
    name: "Q_oil",
    expectedType: "finite number",
    required: true,
    meaning: "Oil flow input; standard versus flowing volume basis is unresolved.",
    candidateUnit: "bbl/day is a candidate legacy unit; not confirmed against training data.",
    dataOwner: "scenario",
    ownershipStatus: "candidate",
    source: "Original InputData declaration; docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm unit, standard/flowing basis and valid operating envelope.",
  },
  {
    name: "Q_water",
    expectedType: "finite number",
    required: true,
    meaning: "Water flow input; standard versus flowing volume basis is unresolved.",
    candidateUnit: "bbl/day is a candidate legacy unit; not confirmed against training data.",
    dataOwner: "scenario",
    ownershipStatus: "candidate",
    source: "Original InputData declaration; docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm unit, standard/flowing basis and valid operating envelope.",
  },
  {
    name: "D_pipe",
    expectedType: "finite number",
    required: true,
    meaning: "Pipeline diameter input; inner/outer/nominal basis is unresolved.",
    candidateUnit: "Active report uses metres and legacy UI used inches with an explicit conversion; training basis is unconfirmed.",
    dataOwner: "asset",
    ownershipStatus: "candidate",
    source: "Original InputData declaration and active conversion in main.py; docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm diameter definition, unit and whether it maps to existing asset geometry. No automatic mapping is made.",
  },
  {
    name: "T_seawater",
    expectedType: "finite number",
    required: true,
    meaning: "Temperature of seawater in the model input; measurement depth and basis are not defined.",
    candidateUnit: "°C appears in legacy labels; owner confirmation is pending.",
    dataOwner: "scenario",
    ownershipStatus: "candidate",
    source: "Original InputData declaration; docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm measurement depth/source, unit and operating envelope.",
  },
  {
    name: "gas_gravity",
    expectedType: "finite number",
    required: true,
    meaning: "Gas gravity input; reference gas and conditions are unresolved.",
    candidateUnit: "Specific gravity is suggested by legacy labels; reference basis is not established.",
    dataOwner: "assessment",
    ownershipStatus: "unresolved",
    source: "Original InputData declaration and docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm reference gas, composition basis, conditions and whether value is stable per asset or per assessment.",
  },
  {
    name: "oil_API",
    expectedType: "finite number",
    required: true,
    meaning: "Oil API gravity input; measurement/reference conditions are unresolved.",
    candidateUnit: "Degrees API appear in legacy labels; owner confirmation is pending.",
    dataOwner: "assessment",
    ownershipStatus: "candidate",
    source: "Original InputData declaration and docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm measurement method/conditions and whether value is stable per asset or per assessment.",
  },
  {
    name: "salinity",
    expectedType: "finite number",
    required: true,
    meaning: "Salinity input; chemical basis and scale are unresolved.",
    candidateUnit: "Legacy UI uses ppt while the report uses percent; no conversion is implemented.",
    dataOwner: "assessment",
    ownershipStatus: "unresolved",
    source: "Original InputData declaration, active calculation and docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm salinity basis, percent/ppt scale, source and ownership scope.",
  },
  {
    name: "H2S",
    expectedType: "finite number",
    required: true,
    meaning: "H₂S composition input; phase and composition basis are unresolved.",
    candidateUnit: "Legacy UI uses ppm while the report uses percent; no conversion is implemented.",
    dataOwner: "assessment",
    ownershipStatus: "unresolved",
    source: "Original InputData declaration and docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm ppm/percent scale, gas/liquid basis and measurement conditions.",
  },
  {
    name: "CO2",
    expectedType: "finite number",
    required: true,
    meaning: "CO₂ composition input; fraction versus percent is unresolved.",
    candidateUnit: "Legacy UI labels mol% and report labels percent; no confirmed training scale.",
    dataOwner: "assessment",
    ownershipStatus: "unresolved",
    source: "Original InputData declaration, active calculation and docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm fraction/percent scale, composition basis and measurement conditions.",
  },
  {
    name: "wax_content",
    expectedType: "finite number",
    required: true,
    meaning: "Wax content input; sample and percentage basis are unresolved.",
    candidateUnit: "Legacy UI labels wt%; report labels percent; no confirmed training scale.",
    dataOwner: "assessment",
    ownershipStatus: "unresolved",
    source: "Original InputData declaration and docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm sample method, wt% versus fraction and measurement conditions.",
  },
  {
    name: "asphaltene_index",
    expectedType: "finite number",
    required: true,
    meaning: "Asphaltene index input; definition, method and scale are unresolved.",
    candidateUnit: "No unit or index scale is established.",
    dataOwner: "assessment",
    ownershipStatus: "unresolved",
    source: "Original InputData declaration and docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Define index calculation, method, scale and ownership scope.",
  },
  {
    name: "insulation",
    expectedType: "integer",
    required: true,
    meaning: "Integer consumed by the model; exactly 1 selects the 24-hour time constant and every other integer selects 3.5 hours. This is observed code behavior, not a validated insulation classification.",
    candidateUnit: "No unit for the integer is established; legacy UI percentage/threshold mapping is unapproved.",
    dataOwner: "asset",
    ownershipStatus: "unresolved",
    source: "Original strict InputData type and branch in main.py; docs/model-owner-validation.md.",
    range: "No scientifically approved range established; non-binary integer acceptance is a transport behavior only.",
    unresolved: "Confirm integer code meaning and approved values. No percent-to-integer mapping is made.",
  },
  {
    name: "chemical_injection",
    expectedType: "finite number",
    required: true,
    meaning: "Chemical injection input; chemical identity, concentration and effectiveness basis are unresolved.",
    candidateUnit: "L/hour appears in legacy labels; not confirmed against training data.",
    dataOwner: "scenario",
    ownershipStatus: "candidate",
    source: "Original InputData declaration, active calculation and docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm chemical, active concentration, injection basis and constant/effectiveness assumptions.",
  },
  {
    name: "age_days",
    expectedType: "finite number",
    required: true,
    meaning: "Age value in days; the event from which age is measured is unresolved.",
    candidateUnit: "Days are suggested by the field name; reference event is not defined.",
    dataOwner: "assessment",
    ownershipStatus: "unresolved",
    source: "Original InputData declaration and docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Define the reference event and decide asset-level versus per-assessment ownership.",
  },
  {
    name: "shutdown_time",
    expectedType: "finite number",
    required: true,
    meaning: "Shutdown duration input; supported operating regime is unresolved.",
    candidateUnit: "Hours are suggested by legacy labels and model time handling; owner confirmation is pending.",
    dataOwner: "scenario",
    ownershipStatus: "candidate",
    source: "Original InputData declaration and active transient code; docs/model-owner-validation.md.",
    range: "No scientifically approved range established.",
    unresolved: "Confirm time unit, whether zero/negative values are meaningful, and applicable shutdown/restart regimes.",
  },
] as const;

const modelInputNames = modelInputSpecification.map((item) => item.name) as [
  (typeof modelInputSpecification)[number]["name"],
  ...(typeof modelInputSpecification)[number]["name"][],
];

const scenarioName = z.string().trim().min(1).max(160);
const scenarioDescription = z.string().trim().max(2000).default("");

export const operatingScenarioCreateSchema = z
  .object({
    name: scenarioName,
    description: scenarioDescription,
    modelInputs: scenarioModelInputsSchema.default({}),
    inputSources: scenarioInputSourcesSchema.default({}),
  })
  .strict();

export const operatingScenarioUpdateSchema = operatingScenarioCreateSchema
  .extend({ expectedVersion: z.number().int().positive() })
  .strict();

export const operatingScenarioReadinessSchema = z
  .object({
    contractVersion: z.literal("legacy-v2.1"),
    executionEnabled: z.literal(false),
    status: z.literal("blocked"),
    requiredInputCount: z.literal(18),
    providedInputCount: z.number().int().min(0).max(18),
    missingFields: z.array(z.enum(modelInputNames)),
    invalidFields: z.array(z.enum(modelInputNames)),
    unresolvedUnitOrDefinitionFields: z.array(z.enum(modelInputNames)),
    unapprovedRangeFields: z.array(z.enum(modelInputNames)),
    sourceNotesMissing: z.array(z.enum(modelInputNames)),
    explanation: z.string().max(500),
  })
  .strict();

const scenarioMetadata = {
  id: z.string().uuid(),
  organisationId: z.string().uuid(),
  assetId: z.string().uuid(),
  name: scenarioName,
  description: z.string().max(2000),
  status: z.literal("draft"),
  version: z.number().int().positive(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  createdByUserId: z.string().uuid(),
  updatedByUserId: z.string().uuid(),
};

export const operatingScenarioSummarySchema = z
  .object({
    ...scenarioMetadata,
    providedInputCount: z.number().int().min(0).max(18),
  })
  .strict();

export const operatingScenarioDetailSchema = z
  .object({
    ...scenarioMetadata,
    modelInputs: scenarioModelInputsSchema,
    inputSources: scenarioInputSourcesSchema,
    readiness: operatingScenarioReadinessSchema,
  })
  .strict();

const page = <T extends z.ZodType>(item: T) =>
  z
    .object({ items: z.array(item), nextCursor: z.string().uuid().nullable() })
    .strict();

export const operatingScenarioListSchema = page(operatingScenarioSummarySchema);

export const operatingScenarioRevisionSchema = z
  .object({
    id: z.string().uuid(),
    organisationId: z.string().uuid(),
    scenarioId: z.string().uuid(),
    version: z.number().int().positive(),
    action: z.enum(["created", "updated"]),
    snapshot: operatingScenarioDetailSchema,
    changedAt: z.string().datetime(),
    changedByUserId: z.string().uuid(),
  })
  .strict();

export const operatingScenarioRevisionListSchema = page(operatingScenarioRevisionSchema);

export const operatingScenarioCollectionParamsSchema = z
  .object({ organisationId: z.string().uuid(), assetId: z.string().uuid() })
  .strict();
export const operatingScenarioParamsSchema = operatingScenarioCollectionParamsSchema
  .extend({ scenarioId: z.string().uuid() })
  .strict();
export const operatingScenarioQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    after: z.string().uuid().optional(),
  })
  .strict();

export type OperatingScenario = z.infer<typeof operatingScenarioDetailSchema>;
export type OperatingScenarioSummary = z.infer<typeof operatingScenarioSummarySchema>;
export type OperatingScenarioCreate = z.infer<typeof operatingScenarioCreateSchema>;
export type OperatingScenarioUpdate = z.infer<typeof operatingScenarioUpdateSchema>;
export type ScenarioModelInputs = z.infer<typeof scenarioModelInputsSchema>;

import { z } from "zod";
import { inferenceInputSchema } from "./inference";
import { scenarioInputSourcesSchema } from "./scenarios";

export const assessmentStatusSchema = z.enum([
  "draft",
  "awaiting_scientific_authorization",
  "queued",
  "running",
  "completed",
  "failed",
]);

export const assessmentExecutionMetadataSchema = z
  .object({
    attemptCount: z.number().int().nonnegative(),
    queuedAt: z.string().datetime({ offset: true }).nullable(),
    startedAt: z.string().datetime({ offset: true }).nullable(),
    finishedAt: z.string().datetime({ offset: true }).nullable(),
    demoOnly: z.literal(true).optional(),
  })
  .strict()
  .nullable();

export const assessmentFailureCodeSchema = z.enum([
  "MODEL_UNAVAILABLE",
  "MODEL_TIMEOUT",
  "INVALID_MODEL_RESPONSE",
  "EXECUTION_FAILED",
]);

export const assessmentFailureMessageSchema = z
  .literal("The assessment could not be completed.")
  .nullable();

// Persisted model results are a deliberately reduced projection of the private
// inference response. Operational recommendations and unreviewed narrative are
// not copied into the engineering assessment record.
const transientSeriesSchema = z.array(z.number().finite()).length(100);
export const assessmentExecutionResultSchema = z
  .object({
    modelVersion: z.string().regex(/^legacy-v2\.1-[a-f0-9]{12}$/),
    classification: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    severity: z.number().finite(),
    riskLabel: z.enum(["LOW", "MEDIUM", "HIGH"]),
    hydrateFlag: z.boolean(),
    maxSubcooling: z.number().finite(),
    transient: z
      .object({
        time: transientSeriesSchema,
        temperatureProfile: transientSeriesSchema,
        hydrateEquilibrium: z.number().finite(),
        maxSubcooling: z.number().finite(),
        minTemperature: z.number().finite(),
      })
      .strict(),
  })
  .strict();

// Provenance is required for every input in a prepared assessment.
export const assessmentProvenanceSnapshotSchema = scenarioInputSourcesSchema.required();

export const assessmentSchema = z
  .object({
    id: z.string().uuid(),
    organisationId: z.string().uuid(),
    projectId: z.string().uuid(),
    assetId: z.string().uuid(),
    scenarioId: z.string().uuid(),
    sourceScenarioRevision: z.number().int().positive(),
    inputSnapshot: inferenceInputSchema,
    inputProvenanceSnapshot: assessmentProvenanceSnapshotSchema,
    inputSnapshotSha256: z.string().regex(/^[a-f0-9]{64}$/),
    modelVersion: z.string().regex(/^legacy-v2\.1-[a-f0-9]{12}$/),
    status: assessmentStatusSchema,
    createdAt: z.string().datetime({ offset: true }),
    completedAt: z.string().datetime({ offset: true }).nullable(),
    executionMetadata: assessmentExecutionMetadataSchema,
    modelOutputSnapshot: assessmentExecutionResultSchema.nullable(),
    failureCode: assessmentFailureCodeSchema.nullable(),
    failureMessage: assessmentFailureMessageSchema,
  })
  .strict();

export const assessmentSummarySchema = z
  .object({
    id: z.string().uuid(),
    organisationId: z.string().uuid(),
    projectId: z.string().uuid(),
    assetId: z.string().uuid(),
    scenarioId: z.string().uuid(),
    sourceScenarioRevision: z.number().int().positive(),
    inputSnapshotSha256: z.string().regex(/^[a-f0-9]{64}$/),
    modelVersion: z.string().regex(/^legacy-v2\.1-[a-f0-9]{12}$/),
    status: assessmentStatusSchema,
    createdAt: z.string().datetime({ offset: true }),
    completedAt: z.string().datetime({ offset: true }).nullable(),
  })
  .strict();

export const assessmentListSchema = z
  .object({
    items: z.array(assessmentSummarySchema),
    nextCursor: z.string().uuid().nullable(),
  })
  .strict();

export const assessmentPreparationParamsSchema = z
  .object({
    organisationId: z.string().uuid(),
    projectId: z.string().uuid(),
    assetId: z.string().uuid(),
    scenarioId: z.string().uuid(),
  })
  .strict();

export const assessmentParamsSchema = z
  .object({ organisationId: z.string().uuid(), assessmentId: z.string().uuid() })
  .strict();

export const assessmentListQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    after: z.string().uuid().optional(),
  })
  .strict();

export const assessmentPreparationRequestSchema = z
  .object({
    expectedScenarioRevision: z.number().int().positive(),
    idempotencyKey: z.string().uuid(),
  })
  .strict();

export const assessmentPreparationResponseSchema = z
  .object({ assessment: assessmentSchema, created: z.boolean() })
  .strict();

export const assessmentDemoDiscoverySchema = z.discriminatedUnion("available", [
  z.object({ available: z.literal(false), limitation: z.string().max(500) }).strict(),
  z.object({
    available: z.literal(true),
    limitation: z.string().max(500),
    inputs: inferenceInputSchema,
    sources: assessmentProvenanceSnapshotSchema,
  }).strict(),
]);
export const assessmentExecutionRequestSchema = z.object({ idempotencyKey: z.string().uuid() }).strict();
export const assessmentExecutionResponseSchema = z.object({
  assessmentId: z.string().uuid(), status: assessmentStatusSchema, queued: z.boolean(),
}).strict();

export type PersistentAssessment = z.infer<typeof assessmentSchema>;
export type AssessmentSummary = z.infer<typeof assessmentSummarySchema>;

import { z } from "zod";
import { operatingScenarioSummarySchema } from "./scenarios.js";
import { assessmentSummarySchema } from "./assessments.js";

export const projectStatusSchema = z.enum(["draft", "active", "archived"]);
export const assetTypeSchema = z.enum(["flowline", "export_pipeline", "riser", "jumper"]);
export const assetStatusSchema = z.enum(["draft", "active", "retired"]);
const description = z.string().trim().max(2000).default("");
const name = z.string().trim().min(1).max(200);
const positive = z.number().finite().positive().max(Number.MAX_SAFE_INTEGER);

export const projectInputSchema = z
  .object({
    name,
    description,
    status: projectStatusSchema,
  })
  .strict();

// Units are part of the stored contract. These are dimensional checks, not a design envelope.
export const pipelineSpecificationsSchema = z
  .object({
    lengthM: positive,
    outerDiameterMm: positive,
    wallThicknessMm: positive,
    designPressureBarg: positive,
    designTemperatureC: z.number().finite().min(-273.15).max(Number.MAX_SAFE_INTEGER),
    waterDepthM: z.number().finite().nonnegative().max(Number.MAX_SAFE_INTEGER),
  })
  .strict()
  .refine((value) => value.wallThicknessMm * 2 < value.outerDiameterMm, {
    path: ["wallThicknessMm"],
    message: "Twice the wall thickness must be less than the outer diameter.",
  });

export const pipelineAssetInputSchema = z
  .object({
    projectId: z.string().uuid(),
    identifier: z
      .string()
      .trim()
      .toUpperCase()
      .min(1)
      .max(80)
      .regex(/^[A-Z0-9][A-Z0-9._/-]*$/),
    name,
    description,
    assetType: assetTypeSchema,
    status: assetStatusSchema,
    material: z.string().trim().min(1).max(200),
    insulation: z.string().trim().max(200).default(""),
    specifications: pipelineSpecificationsSchema,
  })
  .strict();

const metadata = {
  id: z.string().uuid(),
  organisationId: z.string().uuid(),
  version: z.number().int().positive(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  createdByUserId: z.string().uuid(),
  updatedByUserId: z.string().uuid(),
  deletedAt: z.string().datetime().nullable(),
};
export const projectSchema = projectInputSchema
  .extend(metadata)
  .extend({
    createdByDisplayName: z.string().trim().min(1).max(200).optional(),
    updatedByDisplayName: z.string().trim().min(1).max(200).optional(),
  })
  .strict();
export const pipelineAssetSchema = pipelineAssetInputSchema.extend(metadata).strict();
export const engineeringVersionSchema = z
  .object({ expectedVersion: z.number().int().positive() })
  .strict();
export const projectUpdateSchema = projectInputSchema
  .extend(engineeringVersionSchema.shape)
  .strict();
export const pipelineAssetUpdateSchema = pipelineAssetInputSchema
  .extend(engineeringVersionSchema.shape)
  .strict();
export const engineeringQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    after: z.string().uuid().optional(),
    projectId: z.string().uuid().optional(),
  })
  .strict();
export const engineeringParamsSchema = z
  .object({
    organisationId: z.string().uuid(),
    id: z.string().uuid(),
  })
  .strict();
const page = <T extends z.ZodType>(item: T) =>
  z
    .object({
      items: z.array(item),
      nextCursor: z.string().uuid().nullable(),
    })
    .strict();
export const projectListSchema = page(projectSchema);
export const pipelineAssetListSchema = page(pipelineAssetSchema);
export const engineeringSummarySchema = z
  .object({
    projects: z
      .object({ count: z.number().int().nonnegative(), recent: z.array(projectSchema).max(4) })
      .strict(),
    assets: z
      .object({
        count: z.number().int().nonnegative(),
        recent: z.array(pipelineAssetSchema).max(4),
      })
      .strict(),
    scenarios: z
      .object({
        count: z.number().int().nonnegative(),
        recent: z.array(operatingScenarioSummarySchema).max(4),
      })
      .strict(),
    assessments: z
      .object({
        count: z.number().int().nonnegative(),
        recent: z.array(assessmentSummarySchema).max(4),
      })
      .strict(),
  })
  .strict();
const revisionMetadata = {
  id: z.string().uuid(),
  organisationId: z.string().uuid(),
  recordId: z.string().uuid(),
  version: z.number().int().positive(),
  action: z.enum(["created", "updated", "deleted"]),
  changedAt: z.string().datetime(),
  changedByUserId: z.string().uuid(),
  changedByDisplayName: z.string().trim().min(1).max(200).optional(),
};
export const projectRevisionListSchema = page(
  z
    .object({
      ...revisionMetadata,
      snapshot: projectSchema,
    })
    .strict(),
);
export const pipelineAssetRevisionListSchema = page(
  z
    .object({
      ...revisionMetadata,
      snapshot: pipelineAssetSchema,
    })
    .strict(),
);
export type EngineeringProject = z.infer<typeof projectSchema>;
export type EngineeringAsset = z.infer<typeof pipelineAssetSchema>;
export type ProjectInput = z.infer<typeof projectInputSchema>;
export type PipelineAssetInput = z.infer<typeof pipelineAssetInputSchema>;
export type EngineeringSummary = z.infer<typeof engineeringSummarySchema>;

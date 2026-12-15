import { z } from "zod";

export const experienceRangeSchema = z.enum(["", "0-2", "3-5", "6-10", "11-20", "20+"]);
export const intendedUseSchema = z.enum(["", "engineering", "research", "training", "other"]);

export const professionalProfileInputSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  jobTitle: z.string().trim().max(120),
  discipline: z.string().trim().max(100),
  country: z.string().trim().max(100),
  experienceRange: experienceRangeSchema,
  intendedUse: intendedUseSchema,
  companyName: z.string().trim().max(200),
  professionalMembership: z.string().trim().max(500),
  expectedVersion: z.number().int().positive(),
}).strict();

export const professionalProfileSchema = professionalProfileInputSchema.omit({ expectedVersion: true }).extend({
  version: z.number().int().positive(),
  required: z.boolean(),
  completedAt: z.string().datetime().nullable(),
});

export type ProfessionalProfile = z.infer<typeof professionalProfileSchema>;

import { z } from "zod";

export const organisationRoleSchema = z.enum(["owner", "admin", "engineer", "viewer"]);
export const accountStatusSchema = z.enum(["active", "suspended", "disabled"]);
export const organisationStatusSchema = z.enum(["active", "suspended", "archived"]);
export const membershipStatusSchema = z.enum(["invited", "active", "suspended", "removed"]);
export const organisationParamsSchema = z.object({ organisationId: z.string().uuid() }).strict();
export const membershipQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(25),
    after: z.string().uuid().optional(),
  })
  .strict();
export const currentUserSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    displayName: z.string(),
    status: accountStatusSchema,
    emailVerified: z.boolean(),
    registration: z
      .object({
        discipline: z.string(),
        jobTitle: z.string(),
        companyName: z.string(),
        onboardingKind: z.enum(["individual", "new-company", "existing-project"]),
        projectName: z.string(),
        projectId: z.string().uuid().nullable(),
        required: z.boolean(),
        profileComplete: z.boolean().optional(),
      })
      .strict(),
  })
  .strict();
export const registrationInputSchema = z
  .object({
    discipline: z.string().trim().min(1).max(100),
    jobTitle: z.string().trim().min(1).max(120),
    companyName: z.string().trim().min(1).max(200),
    onboardingKind: z.enum(["individual", "new-company", "existing-project"]),
    projectName: z.string().trim().max(200).optional(),
    projectId: z.string().uuid().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.onboardingKind === "existing-project" && !value.projectId)
      ctx.addIssue({ code: "custom", path: ["projectId"], message: "Project ID required" });
    if (value.onboardingKind !== "existing-project" && !value.projectName)
      ctx.addIssue({ code: "custom", path: ["projectName"], message: "Project name required" });
  });
export const organisationSummarySchema = z
  .object({
    id: z.string().uuid(),
    name: z.string(),
    status: organisationStatusSchema,
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();
export const membershipSummarySchema = z
  .object({
    id: z.string().uuid(),
    organisationId: z.string().uuid(),
    userId: z.string().uuid(),
    role: organisationRoleSchema,
    status: membershipStatusSchema,
    acceptedAt: z.string().datetime().nullable(),
  })
  .strict();
export const membershipsResponseSchema = z
  .object({ items: z.array(membershipSummarySchema), nextCursor: z.string().uuid().nullable() })
  .strict();
export const healthResponseSchema = z
  .object({
    status: z.enum(["ok", "unavailable"]),
    service: z.literal("faip-api"),
    database: z.enum(["not_checked", "ok", "unavailable"]),
  })
  .strict();
// Internal adapter result; never accept it directly from a browser/header.
export const authenticatedIdentitySchema = z
  .object({
    userId: z.string().uuid(),
    sessionId: z.string().min(1).max(512),
    expiresAt: z.string().datetime(),
    authenticatedAt: z.string().datetime().optional(),
    mfaVerifiedAt: z.string().datetime().optional(),
    mfaEnabled: z.boolean().optional(),
  })
  .strict();
export type AuthenticatedIdentity = z.infer<typeof authenticatedIdentitySchema>;
export type CurrentUser = z.infer<typeof currentUserSchema>;
export type OrganisationSummary = z.infer<typeof organisationSummarySchema>;
export type MembershipSummary = z.infer<typeof membershipSummarySchema>;

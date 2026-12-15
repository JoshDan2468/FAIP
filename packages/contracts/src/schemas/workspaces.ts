import { z } from "zod";
import {
  organisationRoleSchema,
  organisationSummarySchema,
  membershipSummarySchema,
} from "./foundation";
export const permissionMatrix = {
  owner: [
    "organisation.read",
    "organisation.manage",
    "team.read",
    "members.manage",
    "invitations.manage",
    "ownership.transfer",
    "assessments.write",
    "subscription.manage",
    "engineering.read",
    "engineering.write",
    "engineering.delete",
  ],
  admin: [
    "organisation.read",
    "organisation.manage",
    "team.read",
    "members.manage",
    "invitations.manage",
    "assessments.write",
    "engineering.read",
    "engineering.write",
    "engineering.delete",
  ],
  engineer: [
    "organisation.read",
    "team.read",
    "assessments.write",
    "engineering.read",
    "engineering.write",
  ],
  viewer: ["organisation.read", "team.read", "engineering.read"],
} as const;
export type OrganisationPermission = (typeof permissionMatrix.owner)[number];
export function hasOrganisationPermission(
  role: z.infer<typeof organisationRoleSchema>,
  permission: OrganisationPermission,
) {
  return (permissionMatrix[role] as readonly string[]).includes(permission);
}
export const organisationInputSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    industry: z.string().trim().max(100).default(""),
    country: z.string().trim().max(100).default(""),
    description: z.string().trim().max(500).default(""),
  })
  .strict();
export const workspaceKindSchema = z.enum(["legacy", "personal", "company"]);
export const companyVerificationSchema = z.enum([
  "not_applicable", "not_requested", "pending", "verified", "needs_information", "rejected",
]);
export const organisationSizeSchema = z.enum(["solo", "2-10", "11-50", "51-200", "201+"]);
export const workspaceCreateSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("personal"), name: z.string().trim().min(1).max(200) }).strict(),
  z.object({
    kind: z.literal("company"),
    name: z.string().trim().min(1).max(200),
    country: z.string().trim().min(2).max(100),
    industry: z.string().trim().min(2).max(100),
    organisationSize: organisationSizeSchema,
    website: z.union([z.literal(""), z.url().regex(/^https:\/\//).max(300)]).default(""),
    registrationNumber: z.string().trim().max(120).default(""),
    emailDomain: z.union([z.literal(""), z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/).max(253)]).default(""),
  }).strict(),
]);
export const organisationUpdateSchema = organisationInputSchema.extend({
  version: z.number().int().positive(),
  organisationSize: organisationSizeSchema.optional(),
  website: z.union([z.literal(""), z.url().regex(/^https:\/\//).max(300)]).optional(),
  registrationNumber: z.string().trim().max(120).optional(),
  emailDomain: z.union([z.literal(""), z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/).max(253)]).optional(),
});
export const organisationProfileSchema = organisationSummarySchema.extend({
  industry: z.string(),
  country: z.string(),
  description: z.string(),
  version: z.number().int().positive(),
  workspaceKind: workspaceKindSchema.default("legacy"),
  organisationSize: z.union([organisationSizeSchema, z.literal("")]).default(""),
  website: z.string().default(""),
  registrationNumber: z.string().default(""),
  emailDomain: z.string().default(""),
  verificationStatus: companyVerificationSchema.default("not_requested"),
});
export const workspaceSchema = z
  .object({
    organisation: organisationProfileSchema,
    membership: membershipSummarySchema,
    permissions: z.array(z.string()),
  })
  .strict();
export const workspaceListSchema = z
  .object({
    items: z.array(organisationProfileSchema.extend({ role: organisationRoleSchema })),
    nextCursor: z.string().uuid().nullable(),
  })
  .strict();
export const directoryMemberSchema = membershipSummarySchema.extend({
  displayName: z.string(),
  email: z.string().email(),
});
export const memberListSchema = z
  .object({ items: z.array(directoryMemberSchema), nextCursor: z.string().uuid().nullable() })
  .strict();
export const assignableRoleSchema = z.enum(["admin", "engineer", "viewer"]);
export const invitationInputSchema = z
  .object({ email: z.string().trim().toLowerCase().email().max(320), role: assignableRoleSchema })
  .strict();
export const invitationSummarySchema = z
  .object({
    id: z.string().uuid(),
    organisationId: z.string().uuid(),
    email: z.string().email(),
    role: assignableRoleSchema,
    status: z.enum(["pending", "accepted", "revoked", "expired"]),
    expiresAt: z.string().datetime(),
    createdAt: z.string().datetime(),
  })
  .strict();
export const invitationListSchema = z
  .object({ items: z.array(invitationSummarySchema), nextCursor: z.string().uuid().nullable() })
  .strict();
export const invitationAcceptanceSchema = z
  .object({ organisationId: z.string().uuid(), token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) })
  .strict();
export const memberRoleInputSchema = z.object({ role: assignableRoleSchema }).strict();
export const ownershipInputSchema = z.object({ membershipId: z.string().uuid() }).strict();
export type Workspace = z.infer<typeof workspaceSchema>;
export type WorkspaceList = z.infer<typeof workspaceListSchema>;
export type DirectoryMember = z.infer<typeof directoryMemberSchema>;
export type InvitationSummary = z.infer<typeof invitationSummarySchema>;

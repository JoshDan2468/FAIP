import { z } from "zod";
const time = z.string().datetime({ offset: true });
const count = z.number().int().nonnegative();
export const adminAccessSchema = z.object({
  platformAdministrator: z.literal(true),
  capabilities: z.array(z.enum(["reporting.read", "model.demonstration"])),
  mfaImplemented: z.literal(true),
  mutationsEnabled: z.literal(false),
});
const paging = {
  page: z.coerce.number().int().min(1).max(10000).default(1),
  size: z.coerce.number().int().min(1).max(50).default(25),
};
const directory = {
  ...paging,
  q: z.string().trim().max(100).default(""),
  status: z.string().default("all"),
  sort: z.enum(["createdAt", "name", "email", "status"]).default("createdAt"),
  direction: z.enum(["asc", "desc"]).default("desc"),
};
export const adminUserQuerySchema = z
  .object({
    ...directory,
    status: z.enum(["all", "active", "suspended", "disabled"]).default("all"),
    verified: z.enum(["all", "yes", "no"]).default("all"),
  })
  .strict();
export const adminOrganisationQuerySchema = z
  .object({
    ...directory,
    sort: z.enum(["createdAt", "name", "status"]).default("createdAt"),
    status: z.enum(["all", "active", "suspended", "archived"]).default("all"),
  })
  .strict();
export const adminAuditQuerySchema = z
  .object({
    ...paging,
    action: z
      .string()
      .regex(/^[a-z0-9_.]*$/)
      .max(100)
      .default(""),
    scope: z.enum(["all", "platform", "organisation"]).default("all"),
    organisationId: z.string().uuid().optional(),
  })
  .strict();
const page = { asOf: time, page: count, size: count, total: count };
export const adminUsersSchema = z.object({
  ...page,
  items: z.array(
    z.object({
      id: z.string().uuid(),
      displayName: z.string(),
      email: z.string(),
      verified: z.boolean(),
      status: z.enum(["active", "suspended", "disabled"]),
      createdAt: time,
      lastActivityAt: z.null(),
    }),
  ),
});
export const adminOrganisationsSchema = z.object({
  ...page,
  items: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      status: z.enum(["active", "suspended", "archived"]),
      createdAt: time,
      memberCount: count,
      ownerCount: count,
      ownerSummary: z.string().nullable(),
    }),
  ),
});
export const adminAuditSchema = z.object({
  ...page,
  items: z.array(
    z.object({
      id: z.string().uuid(),
      action: z.string(),
      scope: z.enum(["platform", "organisation"]),
      actorUserId: z.string().uuid().nullable(),
      organisationId: z.string().uuid().nullable(),
      targetType: z.string(),
      targetId: z.string().uuid().nullable(),
      occurredAt: time,
      requestId: z.string().uuid().nullable(),
    }),
  ),
});
export const adminOverviewSchema = z.object({
  asOf: time,
  windowStart: time,
  totalUsers: count,
  verifiedUsers: count,
  totalOrganisations: count,
  activeOrganisations: count,
  memberships: count,
  activeMemberships: count,
  newRegistrations: count,
  recentActivity: z.array(
    z.object({
      id: z.string().uuid(),
      action: z.string(),
      organisationId: z.string().uuid(),
      occurredAt: time,
    }),
  ),
});
export const adminHealthSchema = z.object({
  asOf: time,
  api: z.literal("ok"),
  database: z.enum(["ok", "unavailable"]),
  applicationVersion: z.string(),
  monitoring: z.literal("not_configured"),
  recentErrorCount: z.null(),
  mfaImplemented: z.literal(true),
  mutationsEnabled: z.literal(false),
});
export type AdminAccess = z.infer<typeof adminAccessSchema>;
export type AdminOverview = z.infer<typeof adminOverviewSchema>;
export type AdminUsers = z.infer<typeof adminUsersSchema>;
export type AdminOrganisations = z.infer<typeof adminOrganisationsSchema>;
export type AdminAudit = z.infer<typeof adminAuditSchema>;
export type AdminHealth = z.infer<typeof adminHealthSchema>;

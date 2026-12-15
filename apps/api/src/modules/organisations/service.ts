import { and, eq, sql, asc, gt } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import {
  hasOrganisationPermission,
  permissionMatrix,
  workspaceSchema,
  workspaceListSchema,
  memberListSchema,
  invitationListSchema,
  invitationSummarySchema,
  type AuthenticatedIdentity,
  type OrganisationPermission,
  type organisationInputSchema,
  type organisationUpdateSchema,
  type workspaceCreateSchema,
  type invitationInputSchema,
} from "@faip/contracts";
import type { Database } from "../../database/client.js";
import { withIdentity, withOrganisation, type ScopedDatabase } from "../../database/context.js";
import { organisations, memberships, invitations, users } from "../../database/schema.js";
import { appendOrganisationAudit } from "../audit/repository.js";
import { ApiError } from "../../shared/errors.js";
import type { Mailer } from "../../integrations/mail.js";

const iso = (value: unknown) => (value === null ? null : new Date(String(value)).toISOString());
const notFound = () => new ApiError(404, "RESOURCE_NOT_FOUND", "Workspace resource not found");
async function requireProfile(db: ScopedDatabase, userId: string) {
  const [user] = await db
    .select({ required: users.onboardingRequired })
    .from(users)
    .where(eq(users.id, userId));
  if (!user || user.required)
    throw new ApiError(403, "PROFILE_REQUIRED", "Complete your account setup first");
}
export function requireFreshIdentity(identity: AuthenticatedIdentity) {
  const age = Date.now() - Date.parse(identity.authenticatedAt ?? "");
  const mfaAge = Date.now() - Date.parse(identity.mfaVerifiedAt ?? "");
  if (
    !Number.isFinite(age) ||
    age < 0 ||
    age > 300000 ||
    (identity.mfaEnabled && (!Number.isFinite(mfaAge) || mfaAge < 0 || mfaAge > 300000))
  )
    throw new ApiError(
      403,
      "REAUTHENTICATION_REQUIRED",
      "Sign in again before this sensitive change",
    );
}
export const invitationDigest = (token: string) => createHash("sha256").update(token).digest("hex");
async function actor(
  db: ScopedDatabase,
  identity: AuthenticatedIdentity,
  org: string,
  permission: OrganisationPermission,
  lock = false,
) {
  if (lock) await db.execute(sql`select id from organisations where id=${org}::uuid for update`);
  const [member] = await db
    .select()
    .from(memberships)
    .where(
      and(
        eq(memberships.organisationId, org),
        eq(memberships.userId, identity.userId),
        eq(memberships.status, "active"),
      ),
    );
  const [organisation] = await db
    .select()
    .from(organisations)
    .where(and(eq(organisations.id, org), eq(organisations.status, "active")));
  if (!member || !organisation) throw notFound();
  if (!hasOrganisationPermission(member.role, permission))
    throw new ApiError(403, "PERMISSION_DENIED", "Workspace permission required");
  return { member, organisation };
}
async function audit(
  db: ScopedDatabase,
  identity: AuthenticatedIdentity,
  org: string,
  action: string,
  targetType: string,
  targetId: string,
) {
  await appendOrganisationAudit(db, {
    actorUserId: identity.userId,
    organisationId: org,
    action,
    targetType,
    targetId,
    metadata: { outcome: "success" },
  });
}
function invitationDto(row: typeof invitations.$inferSelect) {
  return invitationSummarySchema.parse({
    id: row.id,
    organisationId: row.organisationId,
    email: row.email,
    role: row.role,
    status:
      row.status === "pending" && row.expiresAt.getTime() <= Date.now() ? "expired" : row.status,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  });
}
// Explicit projection: runtime has no SELECT privilege on token_digest.
const inviteColumns = {
  id: invitations.id,
  organisationId: invitations.organisationId,
  email: invitations.email,
  role: invitations.role,
  status: invitations.status,
  expiresAt: invitations.expiresAt,
  createdAt: invitations.createdAt,
};
export function organisationService(database: Database, mailer: Mailer, frontendOrigin: string) {
  const workspace = (identity: AuthenticatedIdentity, org: string) =>
    withOrganisation(database, identity, org, async (db) => {
      const { member, organisation } = await actor(db, identity, org, "organisation.read");
      return workspaceSchema.parse({
        organisation: {
          id: organisation.id,
          name: organisation.name,
          status: organisation.status,
          industry: organisation.industry,
          country: organisation.country,
          description: organisation.description,
          workspaceKind: organisation.workspaceKind,
          organisationSize: organisation.organisationSize,
          website: organisation.website,
          registrationNumber: organisation.registrationNumber,
          emailDomain: organisation.emailDomain,
          verificationStatus: organisation.verificationStatus,
          version: organisation.version,
          createdAt: organisation.createdAt.toISOString(),
          updatedAt: organisation.updatedAt.toISOString(),
        },
        membership: {
          id: member.id,
          organisationId: member.organisationId,
          userId: member.userId,
          role: member.role,
          status: member.status,
          acceptedAt: member.acceptedAt?.toISOString() ?? null,
        },
        permissions: permissionMatrix[member.role],
      });
    });
  return {
    workspace,
    async list(identity: AuthenticatedIdentity, limit: number, after?: string) {
      return withIdentity(database, identity, async (db) => {
        const rows = (
          await db.execute(
            sql`select * from public.faip_my_workspaces(${limit + 1},${after ?? null}::uuid)`,
          )
        ).rows;
        const items = rows
          .slice(0, limit)
          .map((row) => ({ ...row, createdAt: iso(row.createdAt), updatedAt: iso(row.updatedAt) }));
        return workspaceListSchema.parse({
          items,
          nextCursor: rows.length > limit ? rows[limit - 1]!.id : null,
        });
      });
    },
    async create(identity: AuthenticatedIdentity, input: z.infer<typeof organisationInputSchema>) {
      return withIdentity(
        database,
        identity,
        async (db) => {
          await requireProfile(db, identity.userId);
          const result = await db.execute(
            sql`select public.faip_create_organisation(${input.name},${input.industry},${input.country},${input.description}) as id`,
          );
          return { organisationId: z.string().uuid().parse(result.rows[0]?.id) };
        },
        true,
      );
    },
    async createWorkspace(
      identity: AuthenticatedIdentity,
      input: z.infer<typeof workspaceCreateSchema>,
    ) {
      return withIdentity(
        database,
        identity,
        async (db) => {
          await requireProfile(db, identity.userId);
          const company = input.kind === "company" ? input : null;
          await db.execute(
            sql`select pg_advisory_xact_lock(hashtextextended(${identity.userId},419))`,
          );
          let cursor: string | null = null;
          for (;;) {
            // The existing listing function exposes only this actor's active memberships.
            const recent = await db.execute(
              sql`select * from public.faip_my_workspaces(101,${cursor}::uuid)`,
            );
            for (const row of recent.rows) {
              if (
                row.role !== "owner" ||
                row.name !== input.name ||
                row.workspaceKind !== input.kind ||
                row.industry !== (company?.industry ?? "") ||
                row.country !== (company?.country ?? "") ||
                row.organisationSize !== (company?.organisationSize ?? "") ||
                row.website !== (company?.website ?? "") ||
                row.registrationNumber !== (company?.registrationNumber ?? "") ||
                row.emailDomain !== (company?.emailDomain ?? "") ||
                Date.now() - new Date(String(row.createdAt)).getTime() >= 300_000
              )
                continue;
              const id = z.string().uuid().parse(row.id);
              await db.execute(sql`select set_config('app.organisation_id',${id},true)`);
              const created = await db
                .select({ id: organisations.id })
                .from(organisations)
                .where(
                  and(eq(organisations.id, id), eq(organisations.createdByUserId, identity.userId)),
                );
              if (created[0]) return { organisationId: id };
            }
            if (recent.rows.length < 101) break;
            cursor = z.string().uuid().parse(recent.rows.at(-1)?.id);
          }
          await db.execute(sql`select set_config('app.organisation_id','',true)`);
          const result = await db.execute(sql`select public.faip_create_workspace(
          ${input.name},${company?.industry ?? ""},${company?.country ?? ""},${input.kind},
          ${company?.organisationSize ?? ""},${company?.website ?? ""},
          ${company?.registrationNumber ?? ""},${company?.emailDomain ?? ""}) as id`);
          return { organisationId: z.string().uuid().parse(result.rows[0]?.id) };
        },
        true,
      );
    },
    async provisionPersonalWorkspace(identity: AuthenticatedIdentity) {
      return withIdentity(
        database,
        identity,
        async (db) => {
          await requireProfile(db, identity.userId);
          // Same lock as manual creation. Recheck after acquiring it, so a lost
          // response, concurrent tab or retry hours later cannot duplicate setup.
          await db.execute(
            sql`select pg_advisory_xact_lock(hashtextextended(${identity.userId},419))`,
          );
          const existing = await db.execute(
            sql`select * from public.faip_my_workspaces(2,null::uuid)`,
          );
          if (existing.rows.length) return z.string().uuid().parse(existing.rows[0].id);
          const [user] = await db
            .select({ name: users.displayName, kind: users.onboardingKind, persona: users.persona })
            .from(users)
            .where(eq(users.id, identity.userId));
          if (
            !user ||
            user.kind === "existing-project" ||
            user.kind === "new-company" ||
            user.persona === "organisation"
          )
            throw new ApiError(409, "SETUP_KIND_MISMATCH", "Use your selected account setup");
          const name = `${user.name.slice(0, 180)}'s workspace`;
          const result = await db.execute(sql`select public.faip_create_workspace(
          ${name},'','','personal','','','','') as id`);
          return z.string().uuid().parse(result.rows[0]?.id);
        },
        true,
      );
    },
    async leave(identity: AuthenticatedIdentity, org: string) {
      await withIdentity(
        database,
        identity,
        async (db) => {
          await db.execute(sql`select public.faip_leave_organisation(${org}::uuid)`);
        },
        true,
      );
    },
    async update(
      identity: AuthenticatedIdentity,
      org: string,
      input: z.infer<typeof organisationUpdateSchema>,
    ) {
      await withOrganisation(
        database,
        identity,
        org,
        async (db) => {
          const current = await actor(db, identity, org, "organisation.manage", true);
          if (current.organisation.version !== input.version)
            throw new ApiError(
              409,
              "STALE_ORGANISATION",
              "Workspace changed; reload before saving",
            );
          if (
            current.organisation.workspaceKind === "personal" &&
            (input.industry ||
              input.country ||
              input.organisationSize ||
              input.website ||
              input.registrationNumber ||
              input.emailDomain)
          )
            throw new ApiError(
              422,
              "INVALID_PERSONAL_WORKSPACE",
              "Personal workspaces cannot contain company details",
            );
          if (
            current.organisation.workspaceKind === "company" &&
            (!input.industry.trim() || !input.country.trim())
          )
            throw new ApiError(
              422,
              "COMPANY_DETAILS_REQUIRED",
              "Company country and industry are required",
            );
          await db
            .update(organisations)
            .set({
              name: input.name,
              industry: input.industry,
              country: input.country,
              description: input.description,
              ...(input.organisationSize !== undefined
                ? { organisationSize: input.organisationSize }
                : {}),
              ...(input.website !== undefined ? { website: input.website } : {}),
              ...(input.registrationNumber !== undefined
                ? { registrationNumber: input.registrationNumber }
                : {}),
              ...(input.emailDomain !== undefined ? { emailDomain: input.emailDomain } : {}),
              version: input.version + 1,
            })
            .where(eq(organisations.id, org));
          await audit(db, identity, org, "organisation.updated", "organisation", org);
        },
        true,
      );
      return workspace(identity, org);
    },
    async members(identity: AuthenticatedIdentity, org: string, limit: number, after?: string) {
      return withOrganisation(database, identity, org, async (db) => {
        await actor(db, identity, org, "team.read");
        const rows = (
          await db.execute(
            sql`select * from public.faip_member_directory(${org}::uuid,${limit + 1},${after ?? null}::uuid)`,
          )
        ).rows;
        const items = rows
          .slice(0, limit)
          .map((row) => ({ ...row, acceptedAt: iso(row.acceptedAt) }));
        return memberListSchema.parse({
          items,
          nextCursor: rows.length > limit ? rows[limit - 1]!.id : null,
        });
      });
    },
    async changeMember(
      identity: AuthenticatedIdentity,
      org: string,
      id: string,
      role?: "admin" | "engineer" | "viewer",
    ) {
      await withOrganisation(
        database,
        identity,
        org,
        async (db) => {
          const current = await actor(db, identity, org, "members.manage", true);
          const [target] = await db
            .select()
            .from(memberships)
            .where(and(eq(memberships.id, id), eq(memberships.organisationId, org)));
          if (!target || target.status !== "active") throw notFound();
          if (
            current.member.role === "admin" &&
            (target.role === "owner" || target.role === "admin" || role === "admin")
          )
            throw new ApiError(
              403,
              "PERMISSION_DENIED",
              "Only owners manage administrators and owners",
            );
          if (target.role === "owner") {
            const owners = await db
              .select({ id: memberships.id })
              .from(memberships)
              .where(
                and(
                  eq(memberships.organisationId, org),
                  eq(memberships.role, "owner"),
                  eq(memberships.status, "active"),
                ),
              );
            if (owners.length <= 1)
              throw new ApiError(
                409,
                "LAST_OWNER",
                "Transfer ownership before removing or demoting the last owner",
              );
            requireFreshIdentity(identity);
          }
          await audit(
            db,
            identity,
            org,
            role ? "member.role_changed" : "member.removed",
            "membership",
            id,
          );
          await db
            .update(memberships)
            .set(role ? { role } : { status: "removed" })
            .where(and(eq(memberships.id, id), eq(memberships.organisationId, org)));
        },
        true,
      );
    },
    async transfer(identity: AuthenticatedIdentity, org: string, targetId: string) {
      requireFreshIdentity(identity);
      await withOrganisation(
        database,
        identity,
        org,
        async (db) => {
          const current = await actor(db, identity, org, "ownership.transfer", true);
          if (current.member.id === targetId)
            throw new ApiError(409, "INVALID_TRANSFER", "Select another active member");
          const target = (
            await db.execute(
              sql`select * from public.faip_member_lookup(${org}::uuid,${targetId}::uuid,null::text)`,
            )
          ).rows[0];
          if (!target || target.status !== "active" || !target.accountActive) throw notFound();
          await db
            .update(memberships)
            .set({ role: "owner" })
            .where(and(eq(memberships.id, targetId), eq(memberships.organisationId, org)));
          await audit(db, identity, org, "ownership.transferred", "membership", targetId);
          await db
            .update(memberships)
            .set({ role: "admin" })
            .where(eq(memberships.id, current.member.id));
        },
        true,
      );
    },
    async invitations(identity: AuthenticatedIdentity, org: string, limit: number, after?: string) {
      return withOrganisation(database, identity, org, async (db) => {
        await actor(db, identity, org, "invitations.manage");
        const rows = await db
          .select(inviteColumns)
          .from(invitations)
          .where(
            and(eq(invitations.organisationId, org), after ? gt(invitations.id, after) : undefined),
          )
          .orderBy(asc(invitations.id))
          .limit(limit + 1);
        return invitationListSchema.parse({
          items: rows
            .slice(0, limit)
            .map((row) => invitationDto(row as typeof invitations.$inferSelect)),
          nextCursor: rows.length > limit ? rows[limit - 1]!.id : null,
        });
      });
    },
    async invite(
      identity: AuthenticatedIdentity,
      org: string,
      input: z.infer<typeof invitationInputSchema>,
    ) {
      const token = randomBytes(32).toString("base64url");
      const invite = await withOrganisation(
        database,
        identity,
        org,
        async (db) => {
          const current = await actor(db, identity, org, "invitations.manage", true);
          if (current.organisation.workspaceKind === "personal")
            throw new ApiError(
              403,
              "PERSONAL_WORKSPACE",
              "Personal workspaces do not accept invitations",
            );
          if (current.member.role === "admin" && input.role === "admin")
            throw new ApiError(403, "PERMISSION_DENIED", "Only owners invite administrators");
          // Resolve only fellow members; no global identity enumeration.
          const found = (
            await db.execute(
              sql`select * from public.faip_member_lookup(${org}::uuid,null::uuid,${input.email})`,
            )
          ).rows[0];
          if (found)
            throw new ApiError(409, "MEMBERSHIP_EXISTS", "This colleague already has a membership");
          const existing = await db
            .select(inviteColumns)
            .from(invitations)
            .where(
              and(
                eq(invitations.organisationId, org),
                eq(invitations.email, input.email),
                eq(invitations.status, "pending"),
              ),
            );
          for (const row of existing) {
            if (row.expiresAt.getTime() > Date.now())
              throw new ApiError(409, "INVITATION_EXISTS", "A pending invitation already exists");
            await db
              .update(invitations)
              .set({ status: "expired" })
              .where(eq(invitations.id, row.id));
          }
          const [row] = await db
            .insert(invitations)
            .values({
              organisationId: org,
              email: input.email,
              invitedByUserId: identity.userId,
              role: input.role,
              tokenDigest: invitationDigest(token),
              expiresAt: new Date(Date.now() + 7 * 86400000),
            })
            .returning(inviteColumns);
          await audit(db, identity, org, "member.invited", "invitation", row!.id);
          return row!;
        },
        true,
      );
      const link = new URL(`/accept-invitation?organisationId=${org}`, frontendOrigin);
      link.hash = `token=${token}`;
      try {
        await mailer.send({ to: input.email, kind: "invitation", url: link.toString() });
      } catch {
        await withOrganisation(
          database,
          identity,
          org,
          async (db) => {
            await actor(db, identity, org, "invitations.manage", true);
            const [row] = await db
              .update(invitations)
              .set({ status: "revoked" })
              .where(and(eq(invitations.id, invite.id), eq(invitations.status, "pending")))
              .returning({ id: invitations.id });
            if (row) await audit(db, identity, org, "invitation.revoked", "invitation", row.id);
          },
          true,
        );
        throw new ApiError(
          503,
          "INVITATION_DELIVERY_FAILED",
          "Invitation delivery failed; retry to issue a new link",
        );
      }
      return invitationDto(invite as typeof invitations.$inferSelect);
    },
    async revoke(identity: AuthenticatedIdentity, org: string, id: string) {
      await withOrganisation(
        database,
        identity,
        org,
        async (db) => {
          const current = await actor(db, identity, org, "invitations.manage", true);
          const [row] = await db
            .select(inviteColumns)
            .from(invitations)
            .where(and(eq(invitations.id, id), eq(invitations.organisationId, org)));
          if (!row) throw notFound();
          if (current.member.role === "admin" && row.role === "admin")
            throw new ApiError(
              403,
              "PERMISSION_DENIED",
              "Only owners manage administrator invitations",
            );
          if (row.status !== "pending")
            throw new ApiError(409, "INVITATION_CLOSED", "Invitation is no longer pending");
          await db.update(invitations).set({ status: "revoked" }).where(eq(invitations.id, id));
          await audit(db, identity, org, "invitation.revoked", "invitation", id);
        },
        true,
      );
    },
    async accept(identity: AuthenticatedIdentity, org: string, token: string) {
      return withIdentity(
        database,
        identity,
        async (db) => {
          const result = await db.execute(
            sql`select public.faip_accept_invitation(${org}::uuid,${invitationDigest(token)}) as id`,
          );
          return { organisationId: z.string().uuid().parse(result.rows[0]?.id) };
        },
        true,
      );
    },
  };
}

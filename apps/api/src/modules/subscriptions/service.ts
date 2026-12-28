import { and, eq, sql } from "drizzle-orm";
import {
  billingPlansSchema,
  currentSubscriptionSchema,
  currentEntitlementsSchema,
  customerSubscriptionSummarySchema,
  type AuthenticatedIdentity,
  type SubscriptionConfiguration,
  type EntitlementDecision,
  type SubscriptionState,
  hasOrganisationPermission,
} from "@faip/contracts";
import type { Database } from "../../database/client.js";
import { withIdentity, withOrganisation, type ScopedDatabase } from "../../database/context.js";
import {
  billingPlans,
  billingPlanVersions,
  planEntitlements,
  organisationSubscriptions,
  memberships,
  sandboxBillingAccounts,
} from "../../database/schema.js";
import { ApiError } from "../../shared/errors.js";
import { requireFreshIdentity } from "../organisations/service.js";

export const lifecycle: Record<SubscriptionState, readonly SubscriptionState[]> = {
  free: ["pending_activation", "cancelled", "suspended", "expired"],
  pending_activation: ["free", "active", "trialing", "cancelled", "suspended", "expired"],
  trialing: ["active", "past_due", "cancelled", "suspended", "expired"],
  active: ["past_due", "cancelled", "suspended", "expired"],
  past_due: ["active", "cancelled", "suspended", "expired"],
  suspended: ["active", "free", "pending_activation", "cancelled", "expired"],
  cancelled: ["free", "pending_activation"],
  expired: ["free", "pending_activation"],
};
export function entitlementDecision(input: {
  feature: EntitlementDecision["feature"];
  roleAllowed: boolean;
  status: SubscriptionState | null;
  enabled: boolean;
  limit: number | null;
  used: number;
}): EntitlementDecision {
  const reason =
    input.feature === "predictions.execute"
      ? "model_validation_required"
      : !input.roleAllowed
        ? "role_denied"
        : // Existing workspaces remain readable without a commercial subscription.
          input.feature === "workspace.read"
          ? "allowed"
          : input.status === null
            ? "no_subscription"
            : !["free", "trialing", "active"].includes(input.status)
              ? "subscription_inactive"
              : !input.enabled
                ? "plan_denied"
                : input.limit !== null && input.used >= input.limit
                  ? "usage_exhausted"
                  : "allowed";
  return {
    feature: input.feature,
    allowed: reason === "allowed",
    reason,
    monthlyLimit: input.limit,
    used: input.used,
  };
}
async function role(db: ScopedDatabase, identity: AuthenticatedIdentity, org: string) {
  const result = await db.execute(sql`select public.faip_organisation_role(${org}::uuid) as role`);
  const value = result.rows[0]?.["role"];
  if (!["owner", "admin", "engineer", "viewer"].includes(String(value)))
    throw new ApiError(404, "ORGANISATION_NOT_FOUND", "Organisation not found");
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
  if (!member) throw new ApiError(404, "ORGANISATION_NOT_FOUND", "Organisation not found");
  return member.role;
}
async function current(db: ScopedDatabase, identity: AuthenticatedIdentity, org: string) {
  await role(db, identity, org);
  const result = await db.execute(
    sql`select public.faip_subscription_snapshot(${org}::uuid) as value`,
  );
  return currentSubscriptionSchema.parse(result.rows[0]?.["value"]);
}
export function subscriptionService(database: Database, sandboxEnabled = false) {
  return {
    plans: (identity: AuthenticatedIdentity) =>
      withIdentity(database, identity, async (db) => {
        const rows = await db
          .select({ v: billingPlanVersions, p: billingPlans })
          .from(billingPlanVersions)
          .innerJoin(billingPlans, eq(billingPlanVersions.planCode, billingPlans.code))
          .where(and(eq(billingPlans.enabled, true), eq(billingPlanVersions.published, true)));
        const entitlements = await db.select().from(planEntitlements);
        return billingPlansSchema.parse({
          paymentsEnabled: false,
          plans: rows
            .sort(
              (a, b) =>
                ["free", "professional_team", "enterprise"].indexOf(a.p.code) -
                  ["free", "professional_team", "enterprise"].indexOf(b.p.code) ||
                b.v.version - a.v.version,
            )
            .map(({ v, p }) => ({
              id: v.id,
              code: p.code,
              name: p.name,
              version: v.version,
              minimumSeats: v.minimumSeats,
              maximumSeats: v.maximumSeats,
              commercialTerms:
                p.code === "free"
                  ? "no_payment_required"
                  : p.code === "enterprise"
                    ? "negotiated"
                    : "not_configured",
              entitlements: entitlements
                .filter((e) => e.planVersionId === v.id)
                .map((e) => ({
                  feature: e.feature,
                  enabled: e.enabled,
                  monthlyLimit: e.monthlyLimit,
                })),
            })),
        });
      }),
    summary: (identity: AuthenticatedIdentity, org: string) =>
      withOrganisation(database, identity, org, async (db) => {
        const snapshot = await current(db, identity, org);
        return customerSubscriptionSummarySchema.parse({
          subscription: snapshot.subscription
            ? { planCode: snapshot.subscription.planCode, status: snapshot.subscription.status }
            : null,
          canManage: snapshot.canManage,
          paymentsEnabled: false,
        });
      }),
    current: (identity: AuthenticatedIdentity, org: string) =>
      withOrganisation(database, identity, org, async (db) => {
        if (!hasOrganisationPermission(await role(db, identity, org), "subscription.manage"))
          throw new ApiError(
            403,
            "PERMISSION_DENIED",
            "Organisation billing administrator permission required",
          );
        return current(db, identity, org);
      }),
    configure: (identity: AuthenticatedIdentity, org: string, input: SubscriptionConfiguration) => {
      requireFreshIdentity(identity);
      return withOrganisation(
        database,
        identity,
        org,
        async (db) => {
          if (!hasOrganisationPermission(await role(db, identity, org), "subscription.manage"))
            throw new ApiError(403, "PERMISSION_DENIED", "Organisation owner permission required");
          await db.execute(
            sql`select public.faip_configure_subscription(${org}::uuid,${input.planVersionId}::uuid,${input.seatQuantity},${input.expectedVersion},false)`,
          );
          return current(db, identity, org);
        },
        true,
      );
    },
    cancel: (identity: AuthenticatedIdentity, org: string, expectedVersion: number) => {
      requireFreshIdentity(identity);
      return withOrganisation(
        database,
        identity,
        org,
        async (db) => {
          await db.execute(
            sql`select public.faip_configure_subscription(${org}::uuid,null,1,${expectedVersion},true)`,
          );
          return current(db, identity, org);
        },
        true,
      );
    },
    entitlements: (identity: AuthenticatedIdentity, org: string) =>
      withOrganisation(database, identity, org, async (db) => {
        const memberRole = await role(db, identity, org);
        const [sub] = await db
          .select()
          .from(organisationSubscriptions)
          .where(eq(organisationSubscriptions.organisationId, org));
        const [funding] = await db
          .select()
          .from(sandboxBillingAccounts)
          .where(eq(sandboxBillingAccounts.organisationId, org));
        const funded =
          !funding ||
          (sandboxEnabled &&
            funding.status === "active" &&
            !!funding.paidUntil &&
            funding.paidUntil.getTime() > Date.now() &&
            (!funding.cancelAt || funding.cancelAt.getTime() > Date.now()));
        const settings = sub
          ? await db
              .select()
              .from(planEntitlements)
              .where(eq(planEntitlements.planVersionId, sub.planVersionId))
          : [];
        const usage = await db.execute(
          sql`select feature,sum(units)::int as used from public.subscription_usage_events where organisation_id=${org}::uuid and occurred_at >= (date_trunc('month',now() at time zone 'UTC') at time zone 'UTC') and occurred_at<=now() group by feature`,
        );
        return currentEntitlementsSchema.parse({
          organisationId: org,
          modelValidationApproved: false,
          decisions: (["workspace.read", "assessments.write", "predictions.execute"] as const).map(
            (feature) => {
              const setting = settings.find((e) => e.feature === feature);
              return entitlementDecision({
                feature,
                roleAllowed: hasOrganisationPermission(
                  memberRole,
                  feature === "workspace.read" ? "organisation.read" : "assessments.write",
                ),
                status: (funded ? (sub?.status ?? null) : "past_due") as SubscriptionState | null,
                enabled: setting?.enabled ?? false,
                limit: setting?.monthlyLimit ?? null,
                used: Number(usage.rows.find((r) => r["feature"] === feature)?.["used"] ?? 0),
              });
            },
          ),
        });
      }),
  };
}

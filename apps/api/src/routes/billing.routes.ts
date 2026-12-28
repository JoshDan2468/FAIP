import { Router } from "express";
import { and, sql, eq, isNull } from "drizzle-orm";
import {
  sandboxBillingSchema,
  sandboxCheckoutInputSchema,
  sandboxSeatInputSchema,
  sandboxCancelInputSchema,
  sandboxCommandResponseSchema,
  sandboxPreviewInputSchema,
  sandboxRecoveryResponseSchema,
  organisationParamsSchema,
  type AuthenticatedIdentity,
} from "@faip/contracts";
import type { Database } from "../database/client.js";
import { withIdentity, withOrganisation } from "../database/context.js";
import {
  platformAdministrators,
  sandboxBillingAccounts,
  sandboxBillingOperations,
} from "../database/schema.js";
import type { ServerEnv } from "../config/env.js";
import { ApiError } from "../shared/errors.js";
import { parseRequest } from "../middleware/validation.js";
import { requireIdentity, type AuthenticationService } from "../modules/auth/service.js";
import { requireFreshAdministrator } from "../modules/admin/authorization.js";
import type { Interval } from "../modules/subscriptions/provider.js";
import { bounded, type SandboxIntegration } from "../modules/subscriptions/sandbox.js";

export function sandboxRoutes(
  database: Database,
  auth: AuthenticationService,
  env: ServerEnv,
  integration?: SandboxIntegration,
) {
  const router = Router();
  router.get("/organisations/:organisationId/billing", async (req, res) => {
    const identity = await requireIdentity(auth, req),
      org = parseRequest(organisationParamsSchema, req.params).organisationId;
    await requirePlatformBillingAdministrator(database, identity);
    res.setHeader("Cache-Control", "private, no-store");
    res.json(
      await withOrganisation(database, identity, org, async (db) => {
        const result = await db.execute(
          sql`select public.faip_organisation_role(${org}::uuid) as role`,
        );
        const canManage = result.rows[0]?.["role"] === "owner";
        const [a] = await db
          .select()
          .from(sandboxBillingAccounts)
          .where(eq(sandboxBillingAccounts.organisationId, org));
        const ops = await db.execute(
          sql`select id,kind,state,transaction_id as "transactionId",seats,interval,reason_code as "reasonCode",created_at as "createdAt" from public.sandbox_billing_operations where organisation_id=${org}::uuid order by created_at desc,id limit 10`,
        );
        return sandboxBillingSchema.parse({
          mode: "sandbox",
          enabled: !!integration,
          reason: integration
            ? null
            : "Sandbox credentials, price mappings and restricted payment database are required.",
          clientToken: integration && canManage ? env.PADDLE_CLIENT_TOKEN : null,
          canManage,
          version: a?.version ?? 0,
          fixture: {
            currency: "USD",
            monthlyMinor: 2000,
            annualMinor: 20000,
            minimumSeats: 2,
            taxMode: "exclusive",
          },
          agreement: a
            ? {
                status: a.status,
                seats: a.seats,
                interval: a.interval,
                paidUntil: a.paidUntil?.toISOString() ?? null,
                recoveryUntil: a.recoveryUntil?.toISOString() ?? null,
                pendingSeats: a.pendingSeats,
                changeAt: a.changeAt?.toISOString() ?? null,
                cancelAt: a.cancelAt?.toISOString() ?? null,
                providerReference: a.providerSubscriptionId ?? "pending",
              }
            : null,
          operations: ops.rows.map((r) => ({
            ...r,
            createdAt: new Date(String(r["createdAt"])).toISOString(),
          })),
        });
      }),
    );
  });
  router.post("/organisations/:organisationId/billing/preview", async (req, _res) => {
    const identity = await requireIdentity(auth, req),
      org = parseRequest(organisationParamsSchema, req.params).organisationId,
      input = parseRequest(sandboxPreviewInputSchema, req.body);
    await requirePlatformBillingAdministrator(database, identity);
    if (!integration) throw new ApiError(503, "BILLING_DISABLED", "Sandbox billing unavailable");
    const a = await withOrganisation(database, identity, org, async (db) => {
      const role = await db.execute(
        sql`select public.faip_organisation_role(${org}::uuid) as role`,
      );
      if (role.rows[0]?.["role"] !== "owner")
        throw new ApiError(403, "PERMISSION_DENIED", "Owner required");
      const [a] = await db
        .select()
        .from(sandboxBillingAccounts)
        .where(eq(sandboxBillingAccounts.organisationId, org));
      return a;
    });
    if (
      !a?.providerSubscriptionId ||
      a.status !== "active" ||
      a.version !== input.expectedVersion ||
      input.seats <= a.seats
    )
      throw new ApiError(409, "ACTION_CONFLICT", "No amendable agreement");
    throw new ApiError(
      409,
      "IMMEDIATE_SEAT_INCREASE_DISABLED",
      "Immediate seat increases are disabled pending an atomic approved-charge guarantee",
    );
  });
  router.post("/organisations/:organisationId/billing/recovery", async (req, res) => {
    const identity = await requireIdentity(auth, req),
      org = parseRequest(organisationParamsSchema, req.params).organisationId,
      input = parseRequest(sandboxCancelInputSchema, req.body);
    await requirePlatformBillingAdministrator(database, identity);
    if (!integration) throw new ApiError(503, "BILLING_DISABLED", "Sandbox billing unavailable");
    const a = await withOrganisation(
      database,
      identity,
      org,
      async (db) => {
        const role = await db.execute(
          sql`select public.faip_organisation_role(${org}::uuid) as role`,
        );
        if (role.rows[0]?.["role"] !== "owner")
          throw new ApiError(403, "PERMISSION_DENIED", "Owner required");
        const [a] = await db
          .select()
          .from(sandboxBillingAccounts)
          .where(eq(sandboxBillingAccounts.organisationId, org));
        if (
          !a ||
          a.version !== input.expectedVersion ||
          a.status !== "past_due" ||
          !a.recoveryUntil ||
          a.recoveryUntil.getTime() <= Date.now()
        )
          throw new ApiError(409, "RECOVERY_UNAVAILABLE", "No recoverable agreement");
        await db.execute(
          sql`insert into public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id) values('organisation',${identity.userId}::uuid,${org}::uuid,'billing.recovery_requested','billing_account',${a.id}::uuid)`,
        );
        return a;
      },
      true,
    );
    res.setHeader("Cache-Control", "private, no-store");
    res.json(
      sandboxRecoveryResponseSchema.parse({
        url: await bounded(integration.adapter.recovery(a.customerId!, a.providerSubscriptionId!)),
      }),
    );
  });
  const command = async (
    identity: AuthenticatedIdentity,
    org: string,
    input: {
      requestId: string;
      expectedVersion: number;
      seats?: number;
      interval?: Interval;
      maximumChargeMinor?: number;
    },
    kind: "checkout" | "seats" | "cancel",
  ) => {
    await requirePlatformBillingAdministrator(database, identity);
    if (!integration)
      throw new ApiError(503, "BILLING_DISABLED", "Sandbox billing is not configured");
    await integration.adapter.checkCatalog();
    return withOrganisation(
      database,
      identity,
      org,
      async (db) => {
        const role = await db.execute(
          sql`select public.faip_organisation_role(${org}::uuid) as role`,
        );
        if (role.rows[0]?.["role"] !== "owner")
          throw new ApiError(403, "PERMISSION_DENIED", "Owner required");
        const [a] = await db
          .select()
          .from(sandboxBillingAccounts)
          .where(eq(sandboxBillingAccounts.organisationId, org));
        const seats = input.seats ?? a?.seats ?? 2,
          interval = input.interval ?? a?.interval ?? "month";
        const opKind =
          kind === "seats" ? (seats > (a?.seats ?? 0) ? "increase" : "decrease") : kind;
        if (opKind === "increase")
          throw new ApiError(
            409,
            "IMMEDIATE_SEAT_INCREASE_DISABLED",
            "Immediate seat increases are disabled pending an atomic approved-charge guarantee",
          );
        const result = await db.execute(
          sql`select public.faip_sandbox_request(${org}::uuid,${opKind},${interval},${seats},${input.expectedVersion},${input.requestId}::uuid,${input.maximumChargeMinor ?? null}) as id`,
        );
        const [op] = await db
          .select()
          .from(sandboxBillingOperations)
          .where(eq(sandboxBillingOperations.id, String(result.rows[0]?.["id"])));
        return sandboxCommandResponseSchema.parse({
          operationId: op!.id,
          state: op!.state,
          transactionId: op!.transactionId,
        });
      },
      true,
    );
  };
  for (const kind of ["checkout", "seats", "cancel"] as const)
    router.post(`/organisations/:organisationId/billing/${kind}`, async (req, res) => {
      const identity = await requireIdentity(auth, req),
        org = parseRequest(organisationParamsSchema, req.params).organisationId;
      const input = parseRequest(
        kind === "checkout"
          ? sandboxCheckoutInputSchema
          : kind === "seats"
            ? sandboxSeatInputSchema
            : sandboxCancelInputSchema,
        req.body,
      );
      res.json(await command(identity, org, input, kind));
    });
  return router;
}

async function requirePlatformBillingAdministrator(
  database: Database,
  identity: AuthenticatedIdentity,
) {
  requireFreshAdministrator(identity);
  const authorized = await withIdentity(database, identity, async (db) => {
    const rows = await db
      .select({ userId: platformAdministrators.userId })
      .from(platformAdministrators)
      .where(
        and(
          eq(platformAdministrators.userId, identity.userId),
          isNull(platformAdministrators.revokedAt),
        ),
      );
    return rows.length > 0;
  });
  if (!authorized)
    throw new ApiError(403, "PLATFORM_ACCESS_DENIED", "Platform administrator permission required");
}

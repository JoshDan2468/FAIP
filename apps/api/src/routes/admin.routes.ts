import { requireFreshAdministrator } from "../modules/admin/authorization.js";
import { Router } from "express";
import { and, eq, isNull, sql } from "drizzle-orm";
import {
  adminAccessSchema,
  adminOverviewSchema,
  adminUsersSchema,
  adminOrganisationsSchema,
  adminAuditSchema,
  adminHealthSchema,
  adminUserQuerySchema,
  adminOrganisationQuerySchema,
  adminAuditQuerySchema,
  mfaStatusSchema,
  adminSubscriptionsSchema,
  subscriptionPageQuerySchema,
  type AuthenticatedIdentity,
} from "@faip/contracts";
import type { Database } from "../database/client.js";
import { withIdentity } from "../database/context.js";
import { platformAdministrators } from "../database/schema.js";
import { requireIdentity, type AuthenticationService } from "../modules/auth/service.js";
import { ApiError } from "../shared/errors.js";
import { parseRequest } from "../middleware/validation.js";
import { z } from "zod";
import type { InferenceClient } from "../integrations/inference.js";
import { InferenceError } from "../integrations/inference.js";
import {
  MODEL_DEMO_BASELINE,
  MODEL_DEMO_BASELINE_SHA256,
  MODEL_DEMO_MODEL_VERSION,
  projectInternalModelDemo,
} from "../modules/admin/model-demo.js";

declare const __FAIP_API_VERSION__: string;
export interface AdminModelDemoOptions {
  enabled: boolean;
  inference?: InferenceClient;
}
export function administratorRoutes(
  database: Database,
  authentication: AuthenticationService,
  modelDemo: AdminModelDemoOptions = { enabled: false },
) {
  const router = Router();
  const limits = new Map<string, { start: number; count: number }>();
  const demoLimits = new Map<string, { start: number; count: number }>();
  router.get("/security/mfa", async (req, res) => {
    const identity = await requireIdentity(authentication, req);
    const platformAdministrator = await withIdentity(database, identity, async (db) => {
      const rows = await db
        .select({ id: platformAdministrators.userId })
        .from(platformAdministrators)
        .where(
          and(
            eq(platformAdministrators.userId, identity.userId),
            isNull(platformAdministrators.revokedAt),
          ),
        );
      return rows.length > 0;
    });
    res.json(
      mfaStatusSchema.parse({
        enabled: identity.mfaEnabled === true,
        verifiedAt: identity.mfaVerifiedAt ?? null,
        platformAdministrator,
      }),
    );
  });
  router.use("/admin", async (req, res, next) => {
    const identity = await requireIdentity(authentication, req);
    await withIdentity(database, identity, async (db) => {
      const rows = await db
        .select({ grantedAt: platformAdministrators.grantedAt })
        .from(platformAdministrators)
        .where(
          and(
            eq(platformAdministrators.userId, identity.userId),
            isNull(platformAdministrators.revokedAt),
          ),
        );
      if (!rows.length)
        throw new ApiError(
          403,
          "PLATFORM_ACCESS_DENIED",
          "Platform administrator permission required",
        );
    });
    requireFreshAdministrator(identity);
    const allowedDemoRequest = req.method === "POST" && req.path === "/model-operations/demo";
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !allowedDemoRequest)
      throw new ApiError(
        403,
        "ADMIN_MUTATIONS_DISABLED",
        "Administrative mutations remain disabled pending their own approval controls",
      );
    const now = Date.now();
    for (const [key, value] of limits) if (now - value.start >= 60000) limits.delete(key);
    const rate = limits.get(identity.userId) ?? { start: now, count: 0 };
    if (rate.count >= 120 || (!limits.has(identity.userId) && limits.size >= 5000))
      throw new ApiError(429, "ADMIN_RATE_LIMITED", "Administrative reporting rate exceeded");
    rate.count++;
    limits.set(identity.userId, rate);
    res.locals.adminIdentity = identity;
    next();
  });
  router.get("/admin/access", (_req, res) =>
    res.json(
      adminAccessSchema.parse({
        platformAdministrator: true,
        capabilities: [
          "reporting.read",
          ...(modelDemo.enabled && modelDemo.inference ? ["model.demonstration" as const] : []),
        ],
        mfaImplemented: true,
        mutationsEnabled: false,
      }),
    ),
  );
  router.get("/admin/model-operations/baseline", (_req, res) =>
    res.json({
      modelVersion: MODEL_DEMO_MODEL_VERSION,
      inputSha256: MODEL_DEMO_BASELINE_SHA256,
      inputs: MODEL_DEMO_BASELINE,
    }),
  );
  router.post("/admin/model-operations/demo", async (req, res) => {
    parseRequest(z.object({}).strict(), req.body);
    if (!modelDemo.enabled || !modelDemo.inference)
      throw new ApiError(503, "MODEL_DEMO_DISABLED", "Internal model demonstration is unavailable");
    const identity = res.locals.adminIdentity as AuthenticatedIdentity;
    const now = Date.now();
    for (const [key, value] of demoLimits) if (now - value.start >= 60000) demoLimits.delete(key);
    const rate = demoLimits.get(identity.userId) ?? { start: now, count: 0 };
    if (rate.count >= 3 || (!demoLimits.has(identity.userId) && demoLimits.size >= 5000))
      throw new ApiError(
        429,
        "MODEL_DEMO_RATE_LIMITED",
        "Demonstration limit reached; try again later",
      );
    rate.count++;
    demoLimits.set(identity.userId, rate);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Pragma", "no-cache");
    try {
      const result = await modelDemo.inference.predict(MODEL_DEMO_BASELINE);
      res.json(projectInternalModelDemo(result));
    } catch (error) {
      if (error instanceof InferenceError) {
        if (error.code === "UNAVAILABLE" || error.code === "TIMEOUT")
          throw new ApiError(
            503,
            "MODEL_DEMO_UNAVAILABLE",
            "Internal model service is temporarily unavailable",
          );
        throw new ApiError(
          502,
          "MODEL_DEMO_FAILED",
          "Internal model response could not be accepted",
        );
      }
      if (error instanceof Error && error.message === "MODEL_VERSION_UNEXPECTED")
        throw new ApiError(
          502,
          "MODEL_VERSION_UNEXPECTED",
          "Configured model version does not match the verified demonstration baseline",
        );
      throw new ApiError(502, "MODEL_DEMO_FAILED", "Internal model response could not be accepted");
    }
  });
  async function report(
    identity: AuthenticatedIdentity,
    kind: string,
    query: unknown,
    requestId: string,
  ) {
    return withIdentity(
      database,
      identity,
      async (db) => {
        await db.execute(
          sql`select set_config('app.admin_authenticated_at',${identity.authenticatedAt!},true)`,
        );
        const options = subscriptionPageQuerySchema.safeParse(query);
        const result =
          kind === "subscriptions" && options.success
            ? await db.execute(
                sql`select public.faip_admin_subscriptions(${options.data.page},${options.data.size},${requestId}::uuid) as value`,
              )
            : await db.execute(
                sql`select public.faip_admin_report(${kind},${JSON.stringify(query)}::jsonb,${requestId}::uuid) as value`,
              );
        const value = result.rows[0]?.["value"];
        // Parse inside the transaction so a broken contract rolls back its audit receipt.
        switch (kind) {
          case "subscriptions":
            return adminSubscriptionsSchema.parse(value);
          case "overview":
            return adminOverviewSchema.parse(value);
          case "users":
            return adminUsersSchema.parse(value);
          case "organisations":
            return adminOrganisationsSchema.parse(value);
          case "audit":
            return adminAuditSchema.parse(value);
          default:
            return z.object({ database: z.literal("ok") }).parse(value);
        }
      },
      true,
    );
  }
  router.get("/admin/overview", async (req, res) => {
    parseRequest(z.object({}).strict(), req.query);
    res.json(await report(res.locals.adminIdentity, "overview", {}, res.locals.requestId));
  });
  router.get("/admin/subscriptions", async (req, res) =>
    res.json(
      await report(
        res.locals.adminIdentity,
        "subscriptions",
        parseRequest(subscriptionPageQuerySchema, req.query),
        res.locals.requestId,
      ),
    ),
  );
  router.get("/admin/users", async (req, res) =>
    res.json(
      await report(
        res.locals.adminIdentity,
        "users",
        parseRequest(adminUserQuerySchema, req.query),
        res.locals.requestId,
      ),
    ),
  );
  router.get("/admin/organisations", async (req, res) =>
    res.json(
      await report(
        res.locals.adminIdentity,
        "organisations",
        parseRequest(adminOrganisationQuerySchema, req.query),
        res.locals.requestId,
      ),
    ),
  );
  router.get("/admin/audit", async (req, res) =>
    res.json(
      await report(
        res.locals.adminIdentity,
        "audit",
        parseRequest(adminAuditQuerySchema, req.query),
        res.locals.requestId,
      ),
    ),
  );
  router.get("/admin/health", async (req, res) => {
    parseRequest(z.object({}).strict(), req.query);
    await report(res.locals.adminIdentity, "health", {}, res.locals.requestId);
    res.json(
      adminHealthSchema.parse({
        asOf: new Date().toISOString(),
        api: "ok",
        database: "ok",
        applicationVersion:
          typeof __FAIP_API_VERSION__ !== "undefined"
            ? __FAIP_API_VERSION__
            : (process.env["npm_package_version"] ?? "unavailable"),
        monitoring: "not_configured",
        recentErrorCount: null,
        mfaImplemented: true,
        mutationsEnabled: false,
      }),
    );
  });
  return router;
}

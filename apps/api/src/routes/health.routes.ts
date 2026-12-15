import { Router } from "express";
import { healthResponseSchema } from "@faip/contracts";
import type { AppOptions } from "../config/application.js";
import { checkDatabase } from "../database/client.js";
import { checkPaymentsDatabase } from "../modules/subscriptions/sandbox.js";

export function healthRoutes(options: AppOptions) {
  const router = Router();
  router.get("/health", (_req, res) =>
    res.json(
      healthResponseSchema.parse({ status: "ok", service: "faip-api", database: "not_checked" }),
    ),
  );
  router.get("/health/ready", async (_req, res) => {
    try {
      await checkDatabase(options.database);
      if (options.sandboxIntegration)
        await checkPaymentsDatabase(options.sandboxIntegration.database);
      await options.authIntegration?.checkReady();
      res.json(healthResponseSchema.parse({ status: "ok", service: "faip-api", database: "ok" }));
    } catch {
      res.status(503).json(
        healthResponseSchema.parse({
          status: "unavailable",
          service: "faip-api",
          database: "unavailable",
        }),
      );
    }
  });
  return router;
}

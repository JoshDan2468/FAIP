import { Router } from "express";
import { z } from "zod";
import {
  organisationParamsSchema,
  subscriptionConfigurationSchema,
  subscriptionCancellationSchema,
} from "@faip/contracts";
import { parseRequest } from "../middleware/validation.js";
import type { Database } from "../database/client.js";
import { requireIdentity, type AuthenticationService } from "../modules/auth/service.js";
import { subscriptionService } from "../modules/subscriptions/service.js";

export function subscriptionRoutes(
  database: Database,
  auth: AuthenticationService,
  sandboxEnabled = false,
) {
  const router = Router(),
    service = subscriptionService(database, sandboxEnabled);
  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    next();
  });
  router.get("/plans", async (req, res) => {
    parseRequest(z.object({}).strict(), req.query);
    res.json(await service.plans(await requireIdentity(auth, req)));
  });
  for (const section of ["subscription-summary", "subscription", "seats", "entitlements"] as const)
    router.get(`/organisations/:organisationId/${section}`, async (req, res) => {
      const identity = await requireIdentity(auth, req),
        org = parseRequest(organisationParamsSchema, req.params).organisationId;
      parseRequest(z.object({}).strict(), req.query);
      res.json(
        section === "subscription-summary"
          ? await service.summary(identity, org)
          : section === "entitlements"
            ? await service.entitlements(identity, org)
            : section === "seats"
              ? (await service.current(identity, org)).seats
              : await service.current(identity, org),
      );
    });
  router.post("/organisations/:organisationId/subscription/configure", async (req, res) =>
    res.json(
      await service.configure(
        await requireIdentity(auth, req),
        parseRequest(organisationParamsSchema, req.params).organisationId,
        parseRequest(subscriptionConfigurationSchema, req.body),
      ),
    ),
  );
  router.post("/organisations/:organisationId/subscription/cancel", async (req, res) =>
    res.json(
      await service.cancel(
        await requireIdentity(auth, req),
        parseRequest(organisationParamsSchema, req.params).organisationId,
        parseRequest(subscriptionCancellationSchema, req.body).expectedVersion,
      ),
    ),
  );
  return router;
}

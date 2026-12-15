import { Router } from "express";
import { z } from "zod";
import { registrationInputSchema, professionalProfileInputSchema } from "@faip/contracts";
import type { AppOptions } from "../config/application.js";
import { requireIdentity, type AuthenticationService } from "../modules/auth/service.js";
import { parseRequest } from "../middleware/validation.js";
import { ApiError } from "../shared/errors.js";

export function profileRoutes(options: AppOptions, authentication: AuthenticationService) {
  const router = Router();
  router.get("/me/session", async (req, res) => {
    if (!options.authIntegration)
      throw new ApiError(503, "AUTH_UNAVAILABLE", "Authentication unavailable");
    const identity = await requireIdentity(authentication, req);
    const status = await options.authIntegration.sessionPolicy.status(identity.sessionId);
    if (!status) throw new ApiError(401, "UNAUTHENTICATED", "Sign in again");
    res.setHeader("Cache-Control", "no-store");
    res.json(status);
  });
  router.post("/me/session/activity", async (req, res) => {
    if (!options.authIntegration)
      throw new ApiError(503, "AUTH_UNAVAILABLE", "Authentication unavailable");
    parseRequest(z.object({}).strict(), req.body);
    const identity = await requireIdentity(authentication, req);
    const status = await options.authIntegration.sessionPolicy.status(identity.sessionId, true);
    if (!status) throw new ApiError(401, "UNAUTHENTICATED", "Sign in again");
    res.setHeader("Cache-Control", "no-store");
    res.json(status);
  });
  router.patch("/me/registration", async (req, res) => {
    if (!options.authIntegration)
      throw new ApiError(503, "AUTH_UNAVAILABLE", "Authentication service unavailable");
    const identity = await requireIdentity(authentication, req);
    const input = parseRequest(registrationInputSchema, req.body);
    res.json(await options.authIntegration.saveRegistration(identity, input));
  });
  router.get("/me/profile", async (req, res) => {
    if (!options.authIntegration)
      throw new ApiError(503, "AUTH_UNAVAILABLE", "Authentication service unavailable");
    res.json(await options.authIntegration.readProfile(await requireIdentity(authentication, req)));
  });
  router.patch("/me/profile", async (req, res) => {
    if (!options.authIntegration)
      throw new ApiError(503, "AUTH_UNAVAILABLE", "Authentication service unavailable");
    res.json(
      await options.authIntegration.saveProfile(
        await requireIdentity(authentication, req),
        parseRequest(professionalProfileInputSchema, req.body),
      ),
    );
  });
  router.post("/me/profile/complete", async (req, res) => {
    if (!options.authIntegration)
      throw new ApiError(503, "AUTH_UNAVAILABLE", "Authentication service unavailable");
    parseRequest(z.object({}).strict(), req.body);
    res.json(
      await options.authIntegration.completeProfile(await requireIdentity(authentication, req)),
    );
  });
  return router;
}

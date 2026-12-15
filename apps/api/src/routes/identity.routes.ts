import { Router } from "express";
import {
  currentUserSchema,
  organisationParamsSchema,
  membershipQuerySchema,
  membershipsResponseSchema,
  organisationSummarySchema,
} from "@faip/contracts";
import type { Database } from "../database/client.js";
import { withIdentity, withOrganisation } from "../database/context.js";
import { requireIdentity, type AuthenticationService } from "../modules/auth/service.js";
import { findCurrentUser } from "../modules/users/repository.js";
import { findOrganisation, listOwnMemberships } from "../modules/memberships/repository.js";
import { ApiError } from "../shared/errors.js";
import { parseRequest } from "../middleware/validation.js";

export function identityRoutes(database: Database, auth: AuthenticationService) {
  const router = Router();
  router.get("/me", async (req, res) => {
    const identity = await requireIdentity(auth, req);
    const result = await withIdentity(database, identity, async (db) => {
      const user = await findCurrentUser(db, identity.userId);
      if (!user)
        throw new ApiError(401, "UNAUTHENTICATED", "A valid authenticated session is required");
      return currentUserSchema.parse({
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        status: user.status,
        emailVerified: user.emailVerifiedAt !== null,
        registration: {
          discipline: user.discipline,
          jobTitle: user.jobTitle,
          companyName: user.companyName,
          onboardingKind: user.onboardingKind,
          projectName: user.onboardingProjectName,
          projectId: user.onboardingProjectId,
          required: user.onboardingRequired,
          profileComplete: user.profileCompletedAt !== null,
        },
      });
    });
    res.json(result);
  });
  router.get("/me/memberships", async (req, res) => {
    const identity = await requireIdentity(auth, req);
    const query = parseRequest(membershipQuerySchema, req.query);
    const result = await withIdentity(database, identity, async (db) => {
      const rows = await listOwnMemberships(db, identity.userId, query.limit, query.after);
      const items = rows
        .slice(0, query.limit)
        .map((row) => ({ ...row, acceptedAt: row.acceptedAt?.toISOString() ?? null }));
      return membershipsResponseSchema.parse({
        items,
        nextCursor: rows.length > query.limit ? items.at(-1)!.id : null,
      });
    });
    res.json(result);
  });
  router.get("/organisations/:organisationId", async (req, res) => {
    const identity = await requireIdentity(auth, req);
    const { organisationId } = parseRequest(organisationParamsSchema, req.params);
    const result = await withOrganisation(database, identity, organisationId, async (db) => {
      const org = await findOrganisation(db, organisationId);
      if (!org || org.status !== "active")
        throw new ApiError(404, "ORGANISATION_NOT_FOUND", "Organisation not found");
      return organisationSummarySchema.parse({
        ...org,
        createdAt: org.createdAt.toISOString(),
        updatedAt: org.updatedAt.toISOString(),
      });
    });
    res.json(result);
  });
  return router;
}

import { Router } from "express";
import { z } from "zod";
import {
  organisationInputSchema,
  organisationUpdateSchema,
  organisationParamsSchema,
  membershipQuerySchema,
  invitationInputSchema,
  invitationAcceptanceSchema,
  memberRoleInputSchema,
  ownershipInputSchema,
  workspaceCreateSchema,
} from "@faip/contracts";
import { parseRequest } from "../middleware/validation.js";
import { requireIdentity, type AuthenticationService } from "../modules/auth/service.js";
import { organisationService } from "../modules/organisations/service.js";
import type { Database } from "../database/client.js";
import type { Mailer } from "../integrations/mail.js";
export function organisationManagementRoutes(
  database: Database,
  auth: AuthenticationService,
  mailer: Mailer,
  origin: string,
) {
  const router = Router();
  const service = organisationService(database, mailer, origin);
  const orgParams = (input: unknown) =>
    parseRequest(organisationParamsSchema, input).organisationId;
  const nested = z.object({ organisationId: z.string().uuid(), id: z.string().uuid() }).strict();
  router.get("/me/organisations", async (req, res) => {
    const identity = await requireIdentity(auth, req);
    const query = parseRequest(membershipQuerySchema, req.query);
    res.json(await service.list(identity, query.limit, query.after));
  });
  router.post("/organisations", async (req, res) => {
    const identity = await requireIdentity(auth, req);
    res
      .status(201)
      .json(await service.create(identity, parseRequest(organisationInputSchema, req.body)));
  });
  router.post("/workspaces", async (req, res) => {
    const identity = await requireIdentity(auth, req);
    res
      .status(201)
      .json(await service.createWorkspace(identity, parseRequest(workspaceCreateSchema, req.body)));
  });
  router.delete("/me/organisations/:organisationId", async (req, res) => {
    await service.leave(await requireIdentity(auth, req), orgParams(req.params));
    res.status(204).end();
  });
  router.get("/organisations/:organisationId/workspace", async (req, res) =>
    res.json(await service.workspace(await requireIdentity(auth, req), orgParams(req.params))),
  );
  router.patch("/organisations/:organisationId", async (req, res) =>
    res.json(
      await service.update(
        await requireIdentity(auth, req),
        orgParams(req.params),
        parseRequest(organisationUpdateSchema, req.body),
      ),
    ),
  );
  router.get("/organisations/:organisationId/members", async (req, res) => {
    const identity = await requireIdentity(auth, req),
      org = orgParams(req.params),
      query = parseRequest(membershipQuerySchema, req.query);
    res.json(await service.members(identity, org, query.limit, query.after));
  });
  router.patch("/organisations/:organisationId/members/:id", async (req, res) => {
    const identity = await requireIdentity(auth, req),
      params = parseRequest(nested, req.params);
    await service.changeMember(
      identity,
      params.organisationId,
      params.id,
      parseRequest(memberRoleInputSchema, req.body).role,
    );
    res.status(204).end();
  });
  router.delete("/organisations/:organisationId/members/:id", async (req, res) => {
    const identity = await requireIdentity(auth, req),
      params = parseRequest(nested, req.params);
    await service.changeMember(identity, params.organisationId, params.id);
    res.status(204).end();
  });
  router.post("/organisations/:organisationId/ownership", async (req, res) => {
    const identity = await requireIdentity(auth, req);
    await service.transfer(
      identity,
      orgParams(req.params),
      parseRequest(ownershipInputSchema, req.body).membershipId,
    );
    res.status(204).end();
  });
  router.get("/organisations/:organisationId/invitations", async (req, res) => {
    const identity = await requireIdentity(auth, req),
      query = parseRequest(membershipQuerySchema, req.query);
    res.json(await service.invitations(identity, orgParams(req.params), query.limit, query.after));
  });
  router.post("/organisations/:organisationId/invitations", async (req, res) => {
    res
      .status(201)
      .json(
        await service.invite(
          await requireIdentity(auth, req),
          orgParams(req.params),
          parseRequest(invitationInputSchema, req.body),
        ),
      );
  });
  router.delete("/organisations/:organisationId/invitations/:id", async (req, res) => {
    const identity = await requireIdentity(auth, req),
      params = parseRequest(nested, req.params);
    await service.revoke(identity, params.organisationId, params.id);
    res.status(204).end();
  });
  router.post("/invitations/accept", async (req, res) => {
    const identity = await requireIdentity(auth, req),
      input = parseRequest(invitationAcceptanceSchema, req.body);
    res.json(await service.accept(identity, input.organisationId, input.token));
  });
  return router;
}

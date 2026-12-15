import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { Router } from "express";
import { invitationAcceptanceSchema } from "@faip/contracts";
import { z } from "zod";
import type { ServerEnv } from "../config/env.js";
import type { Database } from "../database/client.js";
import { parseRequest } from "../middleware/validation.js";
import { requireIdentity, type AuthenticationService } from "../modules/auth/service.js";
import { organisationService } from "../modules/organisations/service.js";
import type { Mailer } from "../integrations/mail.js";
import { ApiError } from "../shared/errors.js";
import type { AuthIntegration } from "../modules/auth/better-auth.js";

const name = "faip_pending_invite";
const lifetimeMs = 7 * 86400_000;
const cookiePath = "/api/v1/invitations";
type Pending = { organisationId: string; token: string; expiresAt: number };

function key(secret: string) {
  return createHash("sha256").update("faip-invitation-continuation-v1:").update(secret).digest();
}
function seal(value: Pending, secret: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret), nonce);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString("base64url");
}
function unseal(cookie: string | undefined, secret: string): Pending | null {
  try {
    if (!cookie || cookie.length > 1024) return null;
    const data = Buffer.from(cookie, "base64url");
    if (data.length < 29) return null;
    const decipher = createDecipheriv("aes-256-gcm", key(secret), data.subarray(0, 12));
    decipher.setAuthTag(data.subarray(12, 28));
    const parsed: unknown = JSON.parse(
      Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8"),
    );
    if (!parsed || typeof parsed !== "object") return null;
    const value = parsed as Pending;
    if (value.expiresAt <= Date.now() || value.expiresAt > Date.now() + lifetimeMs) return null;
    return invitationAcceptanceSchema.safeParse({
      organisationId: value.organisationId,
      token: value.token,
    }).success
      ? value
      : null;
  } catch {
    return null;
  }
}
function readCookie(header: string | undefined) {
  return header
    ?.split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}
export function pendingInvitationRoutes(
  database: Database,
  auth: AuthenticationService,
  mailer: Mailer,
  env: ServerEnv,
  completeSetup?: AuthIntegration["completeAccountSetup"],
) {
  const router = Router();
  const service = organisationService(database, mailer, env.FRONTEND_ORIGIN);
  const secret = env.BETTER_AUTH_SECRET;
  const secure = env.AUTH_BASE_URL?.startsWith("https://") ?? false;
  const cookie = { httpOnly: true, secure, sameSite: "lax" as const, path: cookiePath };
  // Kept under the existing cookie path so even pre-M01 invitation cookies
  // reach this operation. A pending invitation must never trigger provisioning.
  router.post("/invitations/setup", async (req, res) => {
    parseRequest(z.object({}).strict(), req.body);
    const identity = await requireIdentity(auth, req);
    const pending = secret ? unseal(readCookie(req.headers.cookie), secret) : null;
    if (!completeSetup) throw new ApiError(503, "AUTH_UNAVAILABLE", "Account setup unavailable");
    const accountType = await completeSetup(identity);
    if (pending) return void res.json({ accountType, pendingInvitation: true, workspaceId: null });
    const existing = await service.list(identity, 2);
    const workspaceId = existing.items.length
      ? null
      : accountType === "individual"
        ? await service.provisionPersonalWorkspace(identity)
        : null;
    res.json({ accountType, pendingInvitation: false, workspaceId });
  });
  router.post("/invitations/pending", (req, res) => {
    if (!secret) throw new ApiError(503, "AUTH_UNAVAILABLE", "Authentication service unavailable");
    const input = parseRequest(invitationAcceptanceSchema, req.body);
    res.cookie(name, seal({ ...input, expiresAt: Date.now() + lifetimeMs }, secret), {
      ...cookie,
      maxAge: lifetimeMs,
    });
    res.json({ pending: true, organisationId: input.organisationId });
  });
  router.get("/invitations/pending", (req, res) => {
    const pending = secret ? unseal(readCookie(req.headers.cookie), secret) : null;
    res.json(
      pending ? { pending: true, organisationId: pending.organisationId } : { pending: false },
    );
  });
  router.post("/invitations/pending/accept", async (req, res) => {
    if (!secret) throw new ApiError(503, "AUTH_UNAVAILABLE", "Authentication service unavailable");
    parseRequest(z.object({}).strict(), req.body);
    const identity = await requireIdentity(auth, req);
    const pending = unseal(readCookie(req.headers.cookie), secret);
    if (!pending)
      throw new ApiError(404, "INVITATION_UNAVAILABLE", "Invitation unavailable or expired");
    const result = await service.accept(identity, pending.organisationId, pending.token);
    res.clearCookie(name, cookie);
    res.json(result);
  });
  router.delete("/invitations/pending", (_req, res) => {
    res.clearCookie(name, cookie);
    res.status(204).end();
  });
  return router;
}

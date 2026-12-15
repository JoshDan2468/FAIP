import { Router, raw } from "express";
import { ApiError } from "../shared/errors.js";
import type { SandboxIntegration } from "../modules/subscriptions/sandbox.js";

export function sandboxWebhook(integration?: SandboxIntegration) {
  const router = Router();
  router.post(
    "/api/webhooks/paddle/sandbox",
    raw({ type: "application/json", limit: "128kb" }),
    async (req, res) => {
      if (!integration)
        throw new ApiError(503, "BILLING_DISABLED", "Sandbox billing is not configured");
      if (!Buffer.isBuffer(req.body)) throw new ApiError(415, "JSON_REQUIRED", "JSON required");
      let event;
      try {
        event = await integration.adapter.verify(req.body, req.get("Paddle-Signature") ?? "");
      } catch {
        throw new ApiError(401, "INVALID_SIGNATURE", "Webhook authentication failed");
      }
      await integration.database.pool.query("select public.faip_sandbox_ingest($1,$2,$3,$4,$5)", [
        event.id,
        event.type,
        event.resourceId,
        event.digest,
        event.occurredAt,
      ]);
      res.status(200).json({ received: true });
    },
  );
  return router;
}

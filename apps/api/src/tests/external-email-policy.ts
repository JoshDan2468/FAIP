import { z } from "zod";
import type { Mailer } from "../integrations/mail.js";

/** Manual fixture only. No recipient wildcards, display names, domains or fallback. */
export function restrictExternalTestMailer(transport: Mailer, recipients: unknown): Mailer {
  const parsed = z.array(z.string().trim().email().max(320)).min(1).max(20).safeParse(recipients);
  if (!parsed.success) throw new Error("An exact external test recipient allowlist is required");
  const allowed = new Set(parsed.data.map((address) => address.toLowerCase()));
  return {
    async send(message) {
      if (!allowed.has(message.to.trim().toLowerCase()))
        throw new Error("External test recipient not authorised");
      await transport.send(message);
    },
  };
}

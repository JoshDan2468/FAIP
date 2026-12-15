import { z } from "zod";
import { auditEvents } from "../../database/schema.js";
import type { ScopedDatabase } from "../../database/context.js";

const auditInput = z
  .object({
    actorUserId: z.string().uuid(),
    organisationId: z.string().uuid(),
    action: z.string().regex(/^[a-z][a-z0-9_.]{1,99}$/),
    targetType: z.string().regex(/^[a-z][a-z0-9_]{1,49}$/),
    targetId: z.string().uuid().optional(),
    metadata: z
      .object({
        requestId: z.string().uuid().optional(),
        outcome: z.enum(["success", "denied"]).optional(),
        reasonCode: z
          .string()
          .regex(/^[A-Z][A-Z0-9_]{0,63}$/)
          .optional(),
      })
      .strict(),
  })
  .strict();

/** Future mutations must use their existing transaction, never a separate audit commit. */
export async function appendOrganisationAudit(
  db: ScopedDatabase,
  input: z.input<typeof auditInput>,
) {
  const value = auditInput.parse(input);
  await db.insert(auditEvents).values({ ...value, scope: "organisation" });
}

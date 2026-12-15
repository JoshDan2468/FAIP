import { z } from "zod";
export const mfaStatusSchema = z.object({
  enabled: z.boolean(),
  verifiedAt: z.string().datetime().nullable(),
  platformAdministrator: z.boolean(),
});

import { z } from "zod";
import { workspaceRequest, emptyResponse } from "@/lib/workspace-client";

const pendingSchema = z.discriminatedUnion("pending", [
  z.object({ pending: z.literal(true), organisationId: z.string().uuid() }),
  z.object({ pending: z.literal(false) }),
]);

export function getPendingInvitation() {
  return workspaceRequest("/invitations/pending", pendingSchema);
}
export function preserveInvitation(organisationId: string, token: string) {
  return workspaceRequest("/invitations/pending", pendingSchema, "POST", { organisationId, token });
}
export function acceptPendingInvitation() {
  return workspaceRequest(
    "/invitations/pending/accept",
    z.object({ organisationId: z.string().uuid() }),
    "POST",
    {},
  );
}
export function clearPendingInvitation() {
  return workspaceRequest("/invitations/pending", emptyResponse, "DELETE", {});
}

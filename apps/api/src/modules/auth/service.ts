import type { Request } from "express";
import { authenticatedIdentitySchema, type AuthenticatedIdentity } from "@faip/contracts";
import { ApiError } from "../../shared/errors.js";
export interface AuthenticationService {
  /** Validate a provider session server-side. Never trust identity/role headers. */
  resolveIdentity(request: Request): Promise<AuthenticatedIdentity | null>;
}
export type UserDisplayNameResolver = (
  userIds: readonly string[],
) => Promise<ReadonlyMap<string, string>>;
export const unconfiguredAuthentication: AuthenticationService = {
  async resolveIdentity() {
    return null;
  },
};
export async function requireIdentity(auth: AuthenticationService, request: Request) {
  const parsed = authenticatedIdentitySchema.safeParse(await auth.resolveIdentity(request));
  if (!parsed.success || Date.parse(parsed.data.expiresAt) <= Date.now())
    throw new ApiError(401, "UNAUTHENTICATED", "A valid authenticated session is required");
  return parsed.data;
}

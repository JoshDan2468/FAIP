import type { AuthenticatedIdentity } from "@faip/contracts";
import { ApiError } from "../../shared/errors.js";

export function requireFreshAdministrator(identity: AuthenticatedIdentity) {
  const age = Date.now() - Date.parse(identity.authenticatedAt ?? "");
  if (!Number.isFinite(age) || age < 0 || age > 300000)
    throw new ApiError(
      403,
      "REAUTHENTICATION_REQUIRED",
      "Sign in again to verify privileged access",
    );
  const mfaAge = Date.now() - Date.parse(identity.mfaVerifiedAt ?? "");
  if (!identity.mfaEnabled || !Number.isFinite(mfaAge) || mfaAge < 0 || mfaAge > 300000)
    throw new ApiError(
      403,
      "MFA_REQUIRED",
      "Enrol and verify your second factor before platform access",
    );
}

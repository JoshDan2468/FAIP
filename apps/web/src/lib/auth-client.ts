import { announceLogout } from "@/lib/session-events";
import { currentUserSchema } from "@faip/contracts";
import { z } from "zod";
export class AuthenticationError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}
const messages: Record<string, string> = {
  EMAIL_ALREADY_REGISTERED: "An account with this email already exists.",
  EMAIL_NOT_VERIFIED: "Verify your email with a six-digit code before signing in.",
  EMAIL_CODE_INVALID:
    "That code could not verify your email. Check the code, or sign in if your email is already verified.",
  EMAIL_CODE_EXPIRED: "This verification code expired. Request a new code.",
  EMAIL_CODE_ATTEMPTS: "Too many attempts for this code. Request a new code.",
  INVALID_REQUEST: "Check your email address and enter all six digits.",
  INTERNAL_ERROR: "Verification is temporarily unavailable. Please try again shortly.",
  INVALID_EMAIL_OR_PASSWORD: "Email or password is incorrect.",
  INVALID_CODE: "That authenticator code was not accepted. Try a current code.",
  INVALID_BACKUP_CODE: "That recovery code was not accepted or has already been used.",
  MFA_REQUIRED: "Verify your authenticator or a recovery code before continuing.",
  REAUTHENTICATION_REQUIRED: "Sign in again, then verify your second factor before continuing.",
  TOO_MANY_REQUESTS: "Too many attempts. Please wait a minute and try again.",
};
export async function authRequest(path: string, body: Record<string, unknown>) {
  let response: Response;
  try {
    response = await fetch(`/api/auth${path}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AuthenticationError("Unable to connect. Please try again.");
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const code = data.error?.code ?? data.code;
    throw new AuthenticationError(
      response.status === 429
        ? "Too many attempts. Please wait a minute and try again."
        : path === "/reset-password" && code === "INVALID_TOKEN"
          ? "The link is invalid, expired or already used. Request a new recovery link."
          : (messages[code] ??
            (response.status >= 500
              ? "This service is temporarily unavailable. Please try again shortly."
              : path === "/reset-password"
                ? "Unable to update your password. Please try again or request a new link."
                : "Unable to complete this request. Check the details or request a new code.")),
      typeof code === "string" ? code : undefined,
    );
  }
  const data: unknown = await response.json().catch(() => ({}));
  return data && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : {};
}
export async function signUp(
  input: {
    email: string;
    password: string;
    privacyAccepted: boolean;
    persona?: "individual-engineer" | "researcher" | "organisation";
    onboardingKind?: "individual" | "new-company" | "existing-project";
  } & ({ fullName: string } | { firstName: string; lastName: string }),
) {
  const name =
    "fullName" in input
      ? input.fullName.trim()
      : input.firstName.trim() && input.lastName.trim()
        ? input.firstName.trim() + " " + input.lastName.trim()
        : "";
  if (input.password.length < 12 || input.password.length > 128 || !name || name.length > 200)
    throw new AuthenticationError("Enter your name and a password between 12 and 128 characters.");
  await authRequest("/sign-up/email", {
    name,
    email: input.email.trim().toLowerCase(),
    password: input.password,
    persona: input.persona,
    onboardingKind: input.onboardingKind,
    privacyAccepted: input.privacyAccepted,
    callbackURL: `${window.location.origin}/verify-email`,
  });
}
export async function signIn(email: string, password: string) {
  return z.object({ twoFactorRedirect: z.boolean().optional() }).parse(
    await authRequest("/sign-in/email", {
      email: email.trim().toLowerCase(),
      password,
      callbackURL: `${window.location.origin}/verify-email`,
    }),
  );
}
export async function signOut() {
  await authRequest("/sign-out", {});
  announceLogout();
}
export async function getCurrentUser() {
  const response = await fetch("/api/v1/me", { credentials: "include", cache: "no-store" });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok)
    throw new AuthenticationError("Unable to verify your session. Please try again.");
  return currentUserSchema.parse(await response.json());
}

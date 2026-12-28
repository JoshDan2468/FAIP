import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { currentUserSchema } from "@faip/contracts";
import { hasSessionCookie } from "./session-cookie";

// Server-only implementation is removed from browser bundles by TanStack Start.
export const getServerSession = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "private, no-store");
  const cookie = getRequestHeader("cookie") ?? "";
  if (!hasSessionCookie(cookie)) return null;
  const base =
    process.env["API_INTERNAL_URL"] ??
    (process.env["NODE_ENV"] !== "production" ? "http://127.0.0.1:4000" : undefined);
  if (!base) throw new Error("Session service is not configured");
  let response: Response;
  try {
    response = await fetch(`${base}/api/v1/me`, {
      headers: { cookie },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // An unavailable or sleeping API must not prevent public login and signup
    // pages from rendering. Protected routes still require a verified session.
    return null;
  }
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error("Session service unavailable");
  return currentUserSchema.parse(await response.json());
});

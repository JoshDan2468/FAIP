import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { currentUserSchema } from "@faip/contracts";

// Server-only implementation is removed from browser bundles by TanStack Start.
export const getServerSession = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "private, no-store");
  const base =
    process.env["API_INTERNAL_URL"] ??
    (process.env["NODE_ENV"] !== "production" ? "http://127.0.0.1:4000" : undefined);
  if (!base) throw new Error("Session service is not configured");
  const response = await fetch(`${base}/api/v1/me`, {
    headers: { cookie: getRequestHeader("cookie") ?? "" },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error("Session service unavailable");
  return currentUserSchema.parse(await response.json());
});

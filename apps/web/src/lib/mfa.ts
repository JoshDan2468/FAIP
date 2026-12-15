import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { mfaStatusSchema } from "@faip/contracts";

export const getServerMfaStatus = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "private, no-store");
  const base =
    process.env["API_INTERNAL_URL"] ??
    (process.env["NODE_ENV"] !== "production" ? "http://127.0.0.1:4000" : undefined);
  if (!base) throw new Error("Security service is not configured");
  const response = await fetch(`${base}/api/v1/security/mfa`, {
    headers: { cookie: getRequestHeader("cookie") ?? "" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Unable to read account security. Sign in again or retry.");
  return mfaStatusSchema.parse(await response.json());
});

import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import {
  billingPlansSchema,
  currentSubscriptionSchema,
  currentEntitlementsSchema,
  organisationParamsSchema,
  sandboxBillingSchema,
} from "@faip/contracts";

async function readBilling(path: string) {
  setResponseHeader("Cache-Control", "private, no-store");
  const base =
    process.env["API_INTERNAL_URL"] ??
    (process.env["NODE_ENV"] !== "production" ? "http://127.0.0.1:4000" : undefined);
  if (!base) throw new Error("Subscription service is not configured");
  const response = await fetch(`${base}/api/v1${path}`, {
    headers: { cookie: getRequestHeader("cookie") ?? "" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Subscription information is unavailable. Please try again.");
  return response.json();
}
export const getServerPlans = createServerFn({ method: "GET" }).handler(async () =>
  billingPlansSchema.parse(await readBilling("/plans")),
);
export const getServerBilling = createServerFn({ method: "GET" })
  .validator(organisationParamsSchema)
  .handler(async ({ data }) => {
    const root = `/organisations/${data.organisationId}`;
    const [current, plans, entitlements] = await Promise.all([
      readBilling(`${root}/subscription`),
      readBilling("/plans"),
      readBilling(`${root}/entitlements`),
    ]);
    return {
      current: currentSubscriptionSchema.parse(current),
      ...billingPlansSchema.parse(plans),
      entitlements: currentEntitlementsSchema.parse(entitlements),
    };
  });
export const getServerSandboxBilling = createServerFn({ method: "GET" })
  .validator(organisationParamsSchema)
  .handler(async ({ data }) =>
    sandboxBillingSchema.parse(await readBilling(`/organisations/${data.organisationId}/billing`)),
  );

import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import {
  billingPlansSchema,
  customerSubscriptionSummarySchema,
  currentSubscriptionSchema,
  currentEntitlementsSchema,
  organisationParamsSchema,
} from "@faip/contracts";
import { getServerWorkspace } from "@/lib/workspaces";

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
export const getServerWorkspaceBillingSummary = createServerFn({ method: "GET" })
  .validator(organisationParamsSchema)
  .handler(async ({ data }) =>
    customerSubscriptionSummarySchema.parse(
      await readBilling(`/organisations/${data.organisationId}/subscription-summary`),
    ),
  );
export const getServerBilling = createServerFn({ method: "GET" })
  .validator(organisationParamsSchema)
  .handler(async ({ data }) => {
    const root = `/organisations/${data.organisationId}`;
    const [current, plans, entitlements] = await Promise.all([
      getServerWorkspaceBillingSummary({ data }),
      readBilling("/plans"),
      readBilling(`${root}/entitlements`),
    ]);
    return {
      current,
      ...billingPlansSchema.parse(plans),
      entitlements: currentEntitlementsSchema.parse(entitlements),
    };
  });
export const getServerBillingPage = createServerFn({ method: "GET" })
  .validator(organisationParamsSchema)
  .handler(async ({ data }) => {
    const [summary, workspace] = await Promise.all([
      getServerBilling({ data }),
      getServerWorkspace({ data }),
    ]);
    const currentDetails =
      summary.current.canManage && workspace.organisation.workspaceKind === "company"
        ? currentSubscriptionSchema.parse(
            await readBilling(`/organisations/${data.organisationId}/subscription`),
          )
        : null;
    return { ...summary, currentDetails };
  });

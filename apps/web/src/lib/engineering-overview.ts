import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { organisationParamsSchema, engineeringSummarySchema } from "@faip/contracts";

async function page(path: string) {
  const base =
    process.env["API_INTERNAL_URL"] ??
    (process.env["NODE_ENV"] !== "production" ? "http://127.0.0.1:4000" : undefined);
  if (!base) throw new Error("Engineering service is not configured.");
  const response = await fetch(base + "/api/v1" + path, {
    headers: { cookie: getRequestHeader("cookie") ?? "" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Unable to load this workspace's engineering records.");
  return response.json();
}

export const getEngineeringOverview = createServerFn({ method: "GET" })
  .validator(organisationParamsSchema)
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const root = "/organisations/" + data.organisationId;
    return engineeringSummarySchema.parse(await page(root + "/engineering-summary"));
  });

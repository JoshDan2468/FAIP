import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { organisationParamsSchema, workspaceSchema, workspaceListSchema } from "@faip/contracts";
async function read(path: string) {
  setResponseHeader("Cache-Control", "private, no-store");
  const base =
    process.env["API_INTERNAL_URL"] ??
    (process.env["NODE_ENV"] !== "production" ? "http://127.0.0.1:4000" : undefined);
  if (!base) throw new Error("Workspace service is not configured");
  const response = await fetch(`${base}/api/v1${path}`, {
    headers: { cookie: getRequestHeader("cookie") ?? "" },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok)
    throw new Error(
      response.status === 404 || response.status === 403
        ? "You do not have access to this workspace."
        : "Workspace service unavailable. Please try again.",
    );
  return response.json();
}
export const getServerOrganisations = createServerFn({ method: "GET" }).handler(async () => {
  const items: ReturnType<typeof workspaceListSchema.parse>["items"] = [];
  const seen = new Set<string>();
  let after: string | null = null;
  do {
    const page = workspaceListSchema.parse(
      await read(`/me/organisations?limit=100${after ? `&after=${after}` : ""}`),
    );
    items.push(...page.items);
    after = page.nextCursor;
    if (after && seen.has(after)) throw new Error("Workspace pagination did not advance");
    if (after) seen.add(after);
  } while (after);
  return { items, nextCursor: null };
});
export const getServerWorkspace = createServerFn({ method: "GET" })
  .validator(organisationParamsSchema)
  .handler(async ({ data }) =>
    workspaceSchema.parse(await read(`/organisations/${data.organisationId}/workspace`)),
  );

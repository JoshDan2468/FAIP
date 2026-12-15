import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import {
  adminAccessSchema,
  adminOverviewSchema,
  adminUsersSchema,
  adminOrganisationsSchema,
  adminAuditSchema,
  adminHealthSchema,
  adminUserQuerySchema,
  adminOrganisationQuerySchema,
  adminAuditQuerySchema,
  adminSubscriptionsSchema,
  subscriptionPageQuerySchema,
  internalModelDemoBaselineSchema,
  internalModelDemoResponseSchema,
  type InternalModelDemoResponse,
} from "@faip/contracts";

export const adminSectionSchema = z.enum([
  "users",
  "organisations",
  "subscriptions",
  "usage",
  "model-operations",
  "audit",
  "health",
  "settings",
]);
export type AdminSection = z.infer<typeof adminSectionSchema>;
export const adminSearchSchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  size: z.coerce.number().int().min(1).max(50).default(25),
  q: z.string().trim().max(100).default(""),
  status: z.enum(["all", "active", "suspended", "disabled", "archived"]).default("all"),
  sort: z.enum(["createdAt", "name", "email", "status"]).default("createdAt"),
  direction: z.enum(["asc", "desc"]).default("desc"),
  verified: z.enum(["all", "yes", "no"]).default("all"),
  action: z
    .string()
    .regex(/^[a-z0-9_.]*$/)
    .max(100)
    .default(""),
  scope: z.enum(["all", "platform", "organisation"]).default("all"),
  organisationId: z.union([z.string().uuid(), z.literal("")]).default(""),
});
export type AdminSearch = z.infer<typeof adminSearchSchema>;

async function readAdmin(path: string) {
  setResponseHeader("Cache-Control", "private, no-store");
  const base =
    process.env["API_INTERNAL_URL"] ??
    (process.env["NODE_ENV"] !== "production" ? "http://127.0.0.1:4000" : undefined);
  if (!base) throw new Error("Platform reporting is not configured");
  const response = await fetch(`${base}/api/v1/admin${path}`, {
    headers: { cookie: getRequestHeader("cookie") ?? "" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok)
    throw new Error(
      response.status === 401 || response.status === 403
        ? "Platform access requires a current grant and a fresh sign-in."
        : "Platform reporting is unavailable. Please try again.",
    );
  return response.json();
}
export const getServerAdminAccess = createServerFn({ method: "GET" }).handler(async () =>
  adminAccessSchema.parse(await readAdmin("/access")),
);
export const getServerAdminOverview = createServerFn({ method: "GET" }).handler(async () =>
  adminOverviewSchema.parse(await readAdmin("/overview")),
);
export const getServerAdminReport = createServerFn({ method: "GET" })
  .validator(z.object({ section: adminSectionSchema, search: adminSearchSchema }))
  .handler(async ({ data: { section, search } }) => {
    // Fixed paths and validated filters only; every backend read checks the current grant.
    if (section === "users") {
      const query = adminUserQuerySchema.parse({
        page: search.page,
        size: search.size,
        q: search.q,
        status: search.status,
        sort: search.sort,
        direction: search.direction,
        verified: search.verified,
      });
      return {
        kind: "users" as const,
        data: adminUsersSchema.parse(
          await readAdmin(
            `/users?${new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]))}`,
          ),
        ),
      };
    }
    if (section === "organisations") {
      const query = adminOrganisationQuerySchema.parse({
        page: search.page,
        size: search.size,
        q: search.q,
        status: search.status,
        sort: search.sort,
        direction: search.direction,
      });
      return {
        kind: "organisations" as const,
        data: adminOrganisationsSchema.parse(
          await readAdmin(
            `/organisations?${new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]))}`,
          ),
        ),
      };
    }
    if (section === "subscriptions") {
      const query = subscriptionPageQuerySchema.parse({ page: search.page, size: search.size });
      return {
        kind: "subscriptions" as const,
        data: adminSubscriptionsSchema.parse(
          await readAdmin(
            `/subscriptions?${new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]))}`,
          ),
        ),
      };
    }
    if (section === "audit") {
      const query = adminAuditQuerySchema.parse({
        page: search.page,
        size: search.size,
        action: search.action,
        scope: search.scope,
        ...(search.organisationId ? { organisationId: search.organisationId } : {}),
      });
      return {
        kind: "audit" as const,
        data: adminAuditSchema.parse(
          await readAdmin(
            `/audit?${new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]))}`,
          ),
        ),
      };
    }
    if (section === "health")
      return { kind: "health" as const, data: adminHealthSchema.parse(await readAdmin("/health")) };
    if (section === "model-operations") {
      const access = adminAccessSchema.parse(await readAdmin("/access"));
      const baseline = internalModelDemoBaselineSchema.parse(
        await readAdmin("/model-operations/baseline"),
      );
      return {
        kind: "model-operations" as const,
        data: { enabled: access.capabilities.includes("model.demonstration"), baseline },
      };
    }
    // Recheck capability even for informational pages; no business data is fabricated.
    await readAdmin("/access");
    return { kind: section, data: null };
  });

export const runServerAdminModelDemo = createServerFn({ method: "POST" })
  .validator(z.object({}).strict())
  .handler(async (): Promise<InternalModelDemoResponse> => {
    setResponseHeader("Cache-Control", "private, no-store");
    const base =
      process.env["API_INTERNAL_URL"] ??
      (process.env["NODE_ENV"] !== "production" ? "http://127.0.0.1:4000" : undefined);
    if (!base) throw new Error("Internal model demonstration is unavailable.");
    let response: Response;
    try {
      response = await fetch(`${base}/api/v1/admin/model-operations/demo`, {
        method: "POST",
        headers: {
          cookie: getRequestHeader("cookie") ?? "",
          origin: getRequestHeader("origin") ?? "",
          "content-type": "application/json",
        },
        body: "{}",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      });
    } catch {
      throw new Error("Internal model service is temporarily unavailable. Please try again.");
    }
    if (!response.ok) {
      if (response.status === 401 || response.status === 403)
        throw new Error(
          "Fresh platform access and MFA verification are required. Refresh your sign-in and try again.",
        );
      if (response.status === 429)
        throw new Error(
          "The demonstration rate limit was reached. Wait a minute before trying again.",
        );
      if (response.status === 503)
        throw new Error("The internal model demonstration is disabled or temporarily unavailable.");
      throw new Error("The model response could not be accepted. Please try again later.");
    }
    try {
      return internalModelDemoResponseSchema.parse(await response.json());
    } catch {
      throw new Error("The model response could not be validated. Please try again later.");
    }
  });

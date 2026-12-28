import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import {
  projectListSchema,
  projectSchema,
  projectRevisionListSchema,
  pipelineAssetListSchema,
  pipelineAssetSchema,
  pipelineAssetRevisionListSchema,
} from "@faip/contracts";

export const dateTime = (value: string) =>
  new Date(value).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }) + " UTC";

export const engineeringSearchSchema = z.object({
  id: z.string().uuid().optional(),
  after: z.string().uuid().optional(),
  create: z.boolean().optional(),
  projectId: z.string().uuid().optional(),
  section: z.enum(["configuration", "scenarios"]).optional(),
  scenarioId: z.string().uuid().optional(),
});
const pageInput = engineeringSearchSchema.extend({ organisationId: z.string().uuid() });

async function read(path: string) {
  setResponseHeader("Cache-Control", "private, no-store");
  const base =
    process.env["API_INTERNAL_URL"] ??
    (process.env["NODE_ENV"] !== "production" ? "http://127.0.0.1:4000" : undefined);
  if (!base) throw new Error("Engineering service is not configured.");
  const response = await fetch(`${base}/api/v1${path}`, {
    headers: { cookie: getRequestHeader("cookie") ?? "" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    throw new Error(
      response.status === 404 || response.status === 403
        ? "This record is unavailable or you do not have access to it."
        : "Unable to load engineering records. Please try again.",
    );
  }
  return response.json();
}

export const getProjects = createServerFn({ method: "GET" })
  .validator(pageInput)
  .handler(async ({ data }) => {
    const base = `/organisations/${data.organisationId}/projects`;
    const query = new URLSearchParams({
      limit: "50",
      ...(data.after ? { after: data.after } : {}),
    });
    const [page, record, revisions, assets] = await Promise.all([
      read(`${base}?${query}`).then((value) => projectListSchema.parse(value)),
      data.id ? read(`${base}/${data.id}`).then((value) => projectSchema.parse(value)) : null,
      data.id
        ? read(`${base}/${data.id}/revisions`).then((value) =>
            projectRevisionListSchema.parse(value),
          )
        : null,
      data.id
        ? read(`/organisations/${data.organisationId}/assets?limit=50&projectId=${data.id}`).then(
            (value) => pipelineAssetListSchema.parse(value),
          )
        : null,
    ]);
    return { page, record, revisions, assets };
  });

export const getAssets = createServerFn({ method: "GET" })
  .validator(pageInput)
  .handler(async ({ data }) => {
    const root = `/organisations/${data.organisationId}`;
    const query = new URLSearchParams({
      limit: "50",
      ...(data.after ? { after: data.after } : {}),
      ...(data.projectId ? { projectId: data.projectId } : {}),
    });
    const [page, record, revisions, projects] = await Promise.all([
      read(`${root}/assets?${query}`).then((value) => pipelineAssetListSchema.parse(value)),
      data.id
        ? read(`${root}/assets/${data.id}`).then((value) => pipelineAssetSchema.parse(value))
        : null,
      data.id
        ? read(`${root}/assets/${data.id}/revisions`).then((value) =>
            pipelineAssetRevisionListSchema.parse(value),
          )
        : null,
      read(`${root}/projects?limit=100`).then((value) => projectListSchema.parse(value)),
    ]);
    const selectedProjectId = record?.projectId ?? data.projectId;
    const selectedProject = selectedProjectId
      ? (projects.items.find((project) => project.id === selectedProjectId) ??
        projectSchema.parse(await read(`${root}/projects/${selectedProjectId}`)))
      : null;
    const listedProjectIds = new Set(projects.items.map((project) => project.id));
    const missingProjectIds = [...new Set(page.items.map((asset) => asset.projectId))].filter(
      (projectId) => !listedProjectIds.has(projectId),
    );
    const associatedProjects = await Promise.all(
      missingProjectIds.map((projectId) =>
        read(`${root}/projects/${projectId}`).then((value) => projectSchema.parse(value)),
      ),
    );
    return {
      page,
      record,
      revisions,
      projects,
      selectedProject,
      assetProjects: [...projects.items, ...associatedProjects],
    };
  });

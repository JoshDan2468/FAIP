import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import {
  assessmentParamsSchema,
  assessmentSchema,
  projectSchema,
  pipelineAssetSchema,
  type PersistentAssessment,
  type EngineeringProject,
  type EngineeringAsset,
} from "@faip/contracts";

export type CompletedAnalysis = {
  assessment: PersistentAssessment;
  project: EngineeringProject | null;
  asset: EngineeringAsset | null;
};

/** Validate associations as well as DTO shapes; API authorization remains authoritative. */
export async function readCompletedAnalysis(
  params: { organisationId: string; assessmentId: string },
  read: (path: string) => Promise<unknown>,
): Promise<CompletedAnalysis> {
  const { organisationId, assessmentId } = assessmentParamsSchema.parse(params);
  const root = `/organisations/${organisationId}`;
  const assessment = assessmentSchema.parse(await read(`${root}/assessments/${assessmentId}`));
  if (
    assessment.organisationId !== organisationId ||
    assessment.id !== assessmentId ||
    assessment.status !== "completed" ||
    !assessment.modelOutputSnapshot ||
    !assessment.completedAt ||
    assessment.modelOutputSnapshot.modelVersion !== assessment.modelVersion
  )
    throw new Error("Completed analysis unavailable.");
  const [project, asset] = await Promise.all([
    read(`${root}/projects/${assessment.projectId}`).then((value) =>
      value === null ? null : projectSchema.parse(value),
    ),
    read(`${root}/assets/${assessment.assetId}`).then((value) =>
      value === null ? null : pipelineAssetSchema.parse(value),
    ),
  ]);
  if (
    (project &&
      (project.organisationId !== organisationId || project.id !== assessment.projectId)) ||
    (asset &&
      (asset.organisationId !== organisationId ||
        asset.id !== assessment.assetId ||
        asset.projectId !== assessment.projectId))
  )
    throw new Error("Associated engineering records unavailable.");
  return {
    assessment,
    project: project?.deletedAt ? null : project,
    asset: asset?.deletedAt ? null : asset,
  };
}

export const getCompletedAnalysis = createServerFn({ method: "GET" })
  .validator(assessmentParamsSchema)
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const base =
      process.env["API_INTERNAL_URL"] ??
      (process.env["NODE_ENV"] !== "production" ? "http://127.0.0.1:4000" : undefined);
    if (!base) throw new Error("Engineering service unavailable.");
    return readCompletedAnalysis(data, async (path) => {
      const response = await fetch(`${base}/api/v1${path}`, {
        headers: { cookie: getRequestHeader("cookie") ?? "" },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
      if ([403, 404].includes(response.status)) return null;
      if (!response.ok)
        throw new Error("This analysis is unavailable or access is no longer authorized.");
      return response.json();
    });
  });

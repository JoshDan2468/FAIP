import { Router } from "express";
import { createHash } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  assessmentListQuerySchema,
  assessmentListSchema,
  assessmentParamsSchema,
  assessmentPreparationParamsSchema,
  assessmentPreparationRequestSchema,
  assessmentPreparationResponseSchema,
  assessmentSchema,
  assessmentSummarySchema,
  assessmentDemoDiscoverySchema,
  assessmentExecutionRequestSchema,
  assessmentExecutionResponseSchema,
  engineeringParamsSchema,
  engineeringQuerySchema,
  engineeringVersionSchema,
  organisationParamsSchema,
  projectInputSchema,
  projectUpdateSchema,
  projectSchema,
  projectListSchema,
  projectRevisionListSchema,
  pipelineAssetInputSchema,
  pipelineAssetUpdateSchema,
  pipelineAssetSchema,
  pipelineAssetListSchema,
  pipelineAssetRevisionListSchema,
  engineeringSummarySchema,
  modelInputSpecification,
  operatingScenarioCollectionParamsSchema,
  operatingScenarioCreateSchema,
  operatingScenarioDetailSchema,
  operatingScenarioListSchema,
  operatingScenarioParamsSchema,
  operatingScenarioQuerySchema,
  operatingScenarioRevisionListSchema,
  operatingScenarioUpdateSchema,
  scenarioInputSourcesSchema,
  scenarioModelInputsSchema,
  inferenceInputSchema,
  assessmentProvenanceSnapshotSchema,
  hasOrganisationPermission,
  type ProjectInput,
  type PipelineAssetInput,
  type OrganisationPermission,
} from "@faip/contracts";
import type { Database } from "../database/client.js";
import { withOrganisation, type ScopedDatabase } from "../database/context.js";
import { memberships } from "../database/schema.js";
import { requireIdentity, type AuthenticationService } from "../modules/auth/service.js";
import type { UserDisplayNameResolver } from "../modules/auth/service.js";
import { parseRequest } from "../middleware/validation.js";
import { ApiError } from "../shared/errors.js";
import type { createAssessmentExecutionEngine } from "../modules/assessments/execution.js";
import {
  demonstrationLimitation,
  type RestrictedAssessmentDemo,
} from "../modules/assessments/restricted-demo.js";

type Kind = "projects" | "assets";
type Row = Record<string, unknown>;
const ASSESSMENT_MODEL_VERSION = "legacy-v2.1-6dd24a11d145";
const tableNames = { projects: "engineering_projects", assets: "pipeline_assets" } as const;
const revisionNames = {
  projects: "engineering_project_revisions",
  assets: "pipeline_asset_revisions",
} as const;
const scenarioFieldNames = modelInputSpecification.map((field) => field.name);
const scenarioFieldNameSet = new Set<string>(scenarioFieldNames);
const iso = (value: unknown) => new Date(String(value)).toISOString();
function record(kind: Kind, row: Row) {
  const common = {
    id: row.id,
    organisationId: row.organisation_id,
    name: row.name,
    description: row.description,
    status: row.status,
    version: row.version,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    createdByUserId: row.created_by_user_id,
    updatedByUserId: row.updated_by_user_id,
    deletedAt: row.deleted_at ? iso(row.deleted_at) : null,
  };
  if (kind === "projects") return projectSchema.parse(common);
  return pipelineAssetSchema.parse({
    ...common,
    projectId: row.project_id,
    identifier: row.identifier,
    assetType: row.asset_type,
    material: row.material,
    insulation: row.insulation,
    specifications: {
      lengthM: row.length_m,
      outerDiameterMm: row.outer_diameter_mm,
      wallThicknessMm: row.wall_thickness_mm,
      designPressureBarg: row.design_pressure_barg,
      designTemperatureC: row.design_temperature_c,
      waterDepthM: row.water_depth_m,
    },
  });
}
function fields(input: ProjectInput | PipelineAssetInput): Record<string, string | number> {
  const values: Record<string, string | number> = {
    name: input.name,
    description: input.description,
    status: input.status,
  };
  if ("projectId" in input) {
    Object.assign(values, {
      project_id: input.projectId,
      identifier: input.identifier,
      asset_type: input.assetType,
      material: input.material,
      insulation: input.insulation,
      length_m: input.specifications.lengthM,
      outer_diameter_mm: input.specifications.outerDiameterMm,
      wall_thickness_mm: input.specifications.wallThicknessMm,
      design_pressure_barg: input.specifications.designPressureBarg,
      design_temperature_c: input.specifications.designTemperatureC,
      water_depth_m: input.specifications.waterDepthM,
    });
  }
  return values;
}
async function find(
  db: ScopedDatabase,
  kind: Kind,
  org: string,
  id: string,
  includeDeleted = false,
) {
  const result = await db.execute(sql`select * from ${sql.identifier(tableNames[kind])}
    where organisation_id=${org}::uuid and id=${id}::uuid
    ${includeDeleted ? sql`` : sql`and deleted_at is null`}`);
  const row = result.rows[0];
  if (!row) throw new ApiError(404, "ENGINEERING_NOT_FOUND", "Engineering record not found");
  return row;
}
async function authorize(db: ScopedDatabase, org: string, permission: OrganisationPermission) {
  // Shares the organisation lock used for membership mutation and DB engineering guards.
  if (permission !== "engineering.read")
    await db.execute(sql`select id from organisations where id=${org}::uuid for update`);
  const result = await db.execute(sql`select public.faip_organisation_role(${org}::uuid) as role`);
  const role = result.rows[0]?.["role"];
  if (!["owner", "admin", "engineer", "viewer"].includes(String(role)))
    throw new ApiError(404, "ORGANISATION_NOT_FOUND", "Organisation not found");
  if (!hasOrganisationPermission(role as "owner" | "admin" | "engineer" | "viewer", permission))
    throw new ApiError(403, "PERMISSION_DENIED", "Engineering workspace permission required");
}
async function actorDisplayNames(
  db: ScopedDatabase,
  organisationId: string,
  actorIds: readonly string[],
  resolveDisplayNames?: UserDisplayNameResolver,
) {
  const ids = [...new Set(actorIds)];
  if (ids.length === 0) return new Map<string, string>();
  const activeRows = await db
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(
      and(
        eq(memberships.organisationId, organisationId),
        eq(memberships.status, "active"),
        inArray(memberships.userId, ids),
      ),
    );
  const activeIds = new Set(activeRows.map((row) => row.userId));
  let names: ReadonlyMap<string, string> = new Map();
  if (resolveDisplayNames && activeIds.size > 0) {
    try {
      names = await resolveDisplayNames([...activeIds]);
    } catch {
      // Names are optional audit decoration. Preserve access to engineering records if identity lookup is unavailable.
    }
  }
  return new Map(
    ids.map((id) => {
      const name = names.get(id)?.trim();
      return [id, activeIds.has(id) ? name || "Workspace member" : "Former workspace member"];
    }),
  );
}

function scenarioReadiness(modelInputs: unknown, inputSources: unknown) {
  const parsedInputs = scenarioModelInputsSchema.safeParse(modelInputs);
  const parsedSources = scenarioInputSourcesSchema.safeParse(inputSources);
  const inputs = parsedInputs.success ? parsedInputs.data : {};
  const sources = parsedSources.success ? parsedSources.data : {};
  const invalidFields = parsedInputs.success
    ? []
    : [
        ...new Set(
          parsedInputs.error.issues.flatMap((issue) => {
            const field = issue.path[0];
            return typeof field === "string" && scenarioFieldNameSet.has(field) ? [field] : [];
          }),
        ),
      ];
  const present = new Set(
    Object.entries(inputs)
      .filter(([, value]) => value !== undefined)
      .map(([field]) => field),
  );
  const invalid = new Set(invalidFields);
  const missingFields = modelInputSpecification
    .filter((field) => field.required && (!present.has(field.name) || invalid.has(field.name)))
    .map((field) => field.name);
  const sourceNotesMissing = modelInputSpecification
    .filter((field) => present.has(field.name) && !sources[field.name as keyof typeof sources])
    .map((field) => field.name);
  return {
    contractVersion: "legacy-v2.1" as const,
    executionEnabled: false as const,
    status: "blocked" as const,
    requiredInputCount: 18 as const,
    providedInputCount: scenarioFieldNames.length - missingFields.length,
    missingFields,
    invalidFields,
    unresolvedUnitOrDefinitionFields: scenarioFieldNames,
    unapprovedRangeFields: scenarioFieldNames,
    sourceNotesMissing,
    explanation:
      "Preparation only. Scientific units, definitions and operating ranges remain unapproved, so this scenario cannot be executed.",
  };
}

function scenarioDetail(row: Row) {
  return operatingScenarioDetailSchema.parse({
    id: row.id,
    organisationId: row.organisation_id,
    assetId: row.asset_id,
    name: row.name,
    description: row.description,
    status: row.status,
    modelInputs: row.model_inputs,
    inputSources: row.input_sources,
    version: row.version,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    createdByUserId: row.created_by_user_id,
    updatedByUserId: row.updated_by_user_id,
    readiness: scenarioReadiness(row.model_inputs, row.input_sources),
  });
}

function scenarioSummary(row: Row) {
  const inputs = scenarioModelInputsSchema.safeParse(row.model_inputs);
  const providedInputCount = Number.isInteger(row.provided_input_count)
    ? Number(row.provided_input_count)
    : inputs.success
      ? Object.values(inputs.data).filter((value) => value !== undefined).length
      : 0;
  return {
    id: row.id,
    organisationId: row.organisation_id,
    assetId: row.asset_id,
    name: row.name,
    description: row.description,
    status: row.status,
    version: row.version,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    createdByUserId: row.created_by_user_id,
    updatedByUserId: row.updated_by_user_id,
    providedInputCount,
  };
}

function assessmentRecord(row: Row) {
  return assessmentSchema.parse({
    id: row.id,
    organisationId: row.organisation_id,
    projectId: row.project_id,
    assetId: row.asset_id,
    scenarioId: row.scenario_id,
    sourceScenarioRevision: row.source_scenario_revision,
    inputSnapshot: row.input_snapshot,
    inputProvenanceSnapshot: row.input_provenance_snapshot,
    inputSnapshotSha256: row.input_snapshot_sha256,
    modelVersion: row.model_version,
    status: row.status,
    createdAt: iso(row.created_at),
    completedAt: row.completed_at ? iso(row.completed_at) : null,
    executionMetadata: row.execution_metadata ?? null,
    modelOutputSnapshot: row.model_output_snapshot ?? null,
    failureCode: row.failure_code ?? null,
    failureMessage: row.failure_message ?? null,
  });
}

function assessmentSummary(row: Row) {
  return assessmentSummarySchema.parse({
    id: row.id,
    organisationId: row.organisation_id,
    projectId: row.project_id,
    assetId: row.asset_id,
    scenarioId: row.scenario_id,
    sourceScenarioRevision: row.source_scenario_revision,
    inputSnapshotSha256: row.input_snapshot_sha256,
    modelVersion: row.model_version,
    status: row.status,
    createdAt: iso(row.created_at),
    completedAt: row.completed_at ? iso(row.completed_at) : null,
  });
}

function assessmentSnapshotHash(
  inputs: Record<string, number>,
  provenance: Record<string, string>,
) {
  const orderedInputs = Object.fromEntries(
    modelInputSpecification.map(({ name }) => [name, inputs[name]]),
  );
  const orderedProvenance = Object.fromEntries(
    modelInputSpecification.map(({ name }) => [name, provenance[name]]),
  );
  return createHash("sha256")
    .update(JSON.stringify({ inputs: orderedInputs, provenance: orderedProvenance }))
    .digest("hex");
}

export function engineeringRoutes(
  database: Database,
  authentication: AuthenticationService,
  resolveDisplayNames?: UserDisplayNameResolver,
  execution?: ReturnType<typeof createAssessmentExecutionEngine>,
  restrictedDemo?: RestrictedAssessmentDemo,
) {
  const router = Router();
  router.get("/organisations/:organisationId/assessment-demo", async (req, res) => {
    const identity = await requireIdentity(authentication, req);
    const { organisationId } = parseRequest(organisationParamsSchema, req.params);
    const result = restrictedDemo
      ? await restrictedDemo.discovery(identity, organisationId)
      : await withOrganisation(database, identity, organisationId, async (db) => {
          await authorize(db, organisationId, "engineering.read");
          return { available: false as const, limitation: demonstrationLimitation };
        });
    res.setHeader("Cache-Control", "private, no-store");
    res.json(assessmentDemoDiscoverySchema.parse(result));
  });
  router.post(
    "/organisations/:organisationId/assessments/:assessmentId/execute",
    async (req, res) => {
      const identity = await requireIdentity(authentication, req);
      const { organisationId, assessmentId } = parseRequest(assessmentParamsSchema, req.params);
      const { idempotencyKey } = parseRequest(assessmentExecutionRequestSchema, req.body);
      if (!execution)
        throw new ApiError(
          503,
          "ASSESSMENT_EXECUTION_DISABLED",
          "Analysis execution is unavailable pending scientific authorization.",
        );
      const result = await execution.requestExecution(
        identity,
        organisationId,
        assessmentId,
        idempotencyKey,
      );
      res.setHeader("Cache-Control", "private, no-store");
      res.status(result.queued ? 202 : 200).json(assessmentExecutionResponseSchema.parse(result));
    },
  );
  const scenarioCollection = "/organisations/:organisationId/assets/:assetId/scenarios";
  router.get(scenarioCollection, async (req, res) => {
    const identity = await requireIdentity(authentication, req);
    const { organisationId: org, assetId } = parseRequest(
      operatingScenarioCollectionParamsSchema,
      req.params,
    );
    const query = parseRequest(operatingScenarioQuerySchema, req.query);
    const result = await withOrganisation(database, identity, org, async (db) => {
      await authorize(db, org, "engineering.read");
      await find(db, "assets", org, assetId);
      const rows = await db.execute(sql`select * from operating_scenarios
        where organisation_id=${org}::uuid and asset_id=${assetId}::uuid
        ${query.after ? sql`and id>${query.after}::uuid` : sql``}
        order by id limit ${query.limit + 1}`);
      const selected = rows.rows.slice(0, query.limit).map(scenarioSummary);
      return operatingScenarioListSchema.parse({
        items: selected,
        nextCursor: rows.rows.length > query.limit ? selected.at(-1)!.id : null,
      });
    });
    res.json(result);
  });
  router.post(scenarioCollection, async (req, res) => {
    const identity = await requireIdentity(authentication, req);
    const { organisationId: org, assetId } = parseRequest(
      operatingScenarioCollectionParamsSchema,
      req.params,
    );
    const input = parseRequest(operatingScenarioCreateSchema, req.body);
    const result = await withOrganisation(
      database,
      identity,
      org,
      async (db) => {
        await authorize(db, org, "engineering.write");
        await find(db, "assets", org, assetId);
        const created = await db.execute(sql`insert into operating_scenarios
          (organisation_id,asset_id,name,description,status,model_inputs,input_sources,version,created_by_user_id,updated_by_user_id)
          values (${org}::uuid,${assetId}::uuid,${input.name},${input.description},'draft',${JSON.stringify(input.modelInputs)}::jsonb,${JSON.stringify(input.inputSources)}::jsonb,1,${identity.userId}::uuid,${identity.userId}::uuid)
          returning *`);
        return scenarioDetail(created.rows[0]!);
      },
      true,
    );
    res.status(201).json(result);
  });
  router.get(`${scenarioCollection}/:scenarioId/revisions`, async (req, res) => {
    const identity = await requireIdentity(authentication, req);
    const {
      organisationId: org,
      assetId,
      scenarioId,
    } = parseRequest(operatingScenarioParamsSchema, req.params);
    const query = parseRequest(operatingScenarioQuerySchema, req.query);
    const result = await withOrganisation(database, identity, org, async (db) => {
      await authorize(db, org, "engineering.read");
      await find(db, "assets", org, assetId);
      const scenario = await db.execute(sql`select id from operating_scenarios
        where organisation_id=${org}::uuid and asset_id=${assetId}::uuid and id=${scenarioId}::uuid`);
      if (!scenario.rows[0])
        throw new ApiError(404, "SCENARIO_NOT_FOUND", "Operating scenario not found");
      const rows = await db.execute(sql`select * from operating_scenario_revisions
        where organisation_id=${org}::uuid and scenario_id=${scenarioId}::uuid
        ${query.after ? sql`and version < (select version from operating_scenario_revisions where organisation_id=${org}::uuid and scenario_id=${scenarioId}::uuid and id=${query.after}::uuid)` : sql``}
        order by version desc limit ${query.limit + 1}`);
      const selected = rows.rows.slice(0, query.limit).map((row) => ({
        id: row.id,
        organisationId: row.organisation_id,
        scenarioId: row.scenario_id,
        version: row.version,
        action: row.action,
        snapshot: scenarioDetail(row.snapshot as Row),
        changedAt: iso(row.changed_at),
        changedByUserId: row.changed_by_user_id,
      }));
      return operatingScenarioRevisionListSchema.parse({
        items: selected,
        nextCursor: rows.rows.length > query.limit ? selected.at(-1)!.id : null,
      });
    });
    res.json(result);
  });
  router.get(`${scenarioCollection}/:scenarioId`, async (req, res) => {
    const identity = await requireIdentity(authentication, req);
    const {
      organisationId: org,
      assetId,
      scenarioId,
    } = parseRequest(operatingScenarioParamsSchema, req.params);
    const result = await withOrganisation(database, identity, org, async (db) => {
      await authorize(db, org, "engineering.read");
      await find(db, "assets", org, assetId);
      const rows = await db.execute(sql`select * from operating_scenarios
        where organisation_id=${org}::uuid and asset_id=${assetId}::uuid and id=${scenarioId}::uuid`);
      if (!rows.rows[0])
        throw new ApiError(404, "SCENARIO_NOT_FOUND", "Operating scenario not found");
      return scenarioDetail(rows.rows[0]);
    });
    res.json(result);
  });
  router.patch(`${scenarioCollection}/:scenarioId`, async (req, res) => {
    const identity = await requireIdentity(authentication, req);
    const {
      organisationId: org,
      assetId,
      scenarioId,
    } = parseRequest(operatingScenarioParamsSchema, req.params);
    const input = parseRequest(operatingScenarioUpdateSchema, req.body);
    const result = await withOrganisation(
      database,
      identity,
      org,
      async (db) => {
        await authorize(db, org, "engineering.write");
        await find(db, "assets", org, assetId);
        const previous = await db.execute(sql`select version from operating_scenarios
          where organisation_id=${org}::uuid and asset_id=${assetId}::uuid and id=${scenarioId}::uuid`);
        if (!previous.rows[0])
          throw new ApiError(404, "SCENARIO_NOT_FOUND", "Operating scenario not found");
        if (previous.rows[0].version !== input.expectedVersion)
          throw new ApiError(
            409,
            "STALE_OPERATING_SCENARIO",
            "This draft changed. Reload its latest revision before saving.",
          );
        const updated = await db.execute(sql`update operating_scenarios set
          name=${input.name},description=${input.description},model_inputs=${JSON.stringify(input.modelInputs)}::jsonb,input_sources=${JSON.stringify(input.inputSources)}::jsonb,version=version+1
          where organisation_id=${org}::uuid and asset_id=${assetId}::uuid and id=${scenarioId}::uuid and version=${input.expectedVersion}
          returning *`);
        if (!updated.rows[0])
          throw new ApiError(
            409,
            "STALE_OPERATING_SCENARIO",
            "This draft changed. Reload its latest revision before saving.",
          );
        return scenarioDetail(updated.rows[0]);
      },
      true,
    );
    res.json(result);
  });
  router.all(`${scenarioCollection}/:scenarioId/execute`, (_req, _res, next) => {
    next(new ApiError(404, "ROUTE_NOT_FOUND", "This route is not available."));
  });
  const assessmentCollection = "/organisations/:organisationId/assessments";
  router.get(assessmentCollection, async (req, res) => {
    const identity = await requireIdentity(authentication, req);
    const org = parseRequest(organisationParamsSchema, req.params).organisationId;
    const query = parseRequest(assessmentListQuerySchema, req.query);
    const page = await withOrganisation(database, identity, org, async (db) => {
      await authorize(db, org, "engineering.read");
      const rows = await db.execute(sql`select * from engineering_assessments
        where organisation_id=${org}::uuid
        ${query.after ? sql`and (created_at,id)<(select created_at,id from engineering_assessments where organisation_id=${org}::uuid and id=${query.after}::uuid)` : sql``}
        order by created_at desc,id desc limit ${query.limit + 1}`);
      const items = rows.rows.slice(0, query.limit).map(assessmentSummary);
      return assessmentListSchema.parse({
        items,
        nextCursor: rows.rows.length > query.limit ? items.at(-1)!.id : null,
      });
    });
    res.setHeader("Cache-Control", "private, no-store");
    res.json(page);
  });
  router.get(`${assessmentCollection}/:assessmentId`, async (req, res) => {
    const identity = await requireIdentity(authentication, req);
    const { organisationId: org, assessmentId } = parseRequest(assessmentParamsSchema, req.params);
    const assessment = await withOrganisation(database, identity, org, async (db) => {
      await authorize(db, org, "engineering.read");
      const rows = await db.execute(sql`select * from engineering_assessments
        where organisation_id=${org}::uuid and id=${assessmentId}::uuid`);
      if (!rows.rows[0]) throw new ApiError(404, "ASSESSMENT_NOT_FOUND", "Assessment not found");
      return assessmentRecord(rows.rows[0]);
    });
    res.setHeader("Cache-Control", "private, no-store");
    res.json(assessment);
  });
  router.post(
    "/organisations/:organisationId/projects/:projectId/assets/:assetId/scenarios/:scenarioId/assessments",
    async (req, res) => {
      const identity = await requireIdentity(authentication, req);
      const {
        organisationId: org,
        projectId,
        assetId,
        scenarioId,
      } = parseRequest(assessmentPreparationParamsSchema, req.params);
      const input = parseRequest(assessmentPreparationRequestSchema, req.body);
      const result = await withOrganisation(
        database,
        identity,
        org,
        async (db) => {
          await authorize(db, org, "engineering.write");

          const priorRequest = await db.execute(sql`select * from engineering_assessments
            where organisation_id=${org}::uuid and idempotency_key=${input.idempotencyKey}::uuid`);
          if (priorRequest.rows[0]) {
            const prior = priorRequest.rows[0];
            if (
              prior.project_id !== projectId ||
              prior.asset_id !== assetId ||
              prior.scenario_id !== scenarioId ||
              prior.source_scenario_revision !== input.expectedScenarioRevision
            ) {
              throw new ApiError(
                409,
                "ASSESSMENT_IDEMPOTENCY_CONFLICT",
                "This request identifier was already used for another assessment.",
              );
            }
            return { assessment: assessmentRecord(prior), created: false };
          }

          // This organisation lock serializes against scenario edits and assessment preparation.
          // The record locks also keep the selected source revision stable until insertion commits.
          const sourceRows = await db.execute(sql`select
              p.id as project_id,a.id as asset_id,s.id as scenario_id,s.name as scenario_name,
              s.status as scenario_status,s.version as scenario_version
            from engineering_projects p
            join pipeline_assets a on a.organisation_id=p.organisation_id and a.project_id=p.id
            join operating_scenarios s on s.organisation_id=a.organisation_id and s.asset_id=a.id
            where p.organisation_id=${org}::uuid and p.id=${projectId}::uuid
              and a.id=${assetId}::uuid and s.id=${scenarioId}::uuid
              and p.deleted_at is null and a.deleted_at is null
            for share of p,a,s`);
          const source = sourceRows.rows[0];
          if (!source)
            throw new ApiError(
              404,
              "SCENARIO_NOT_FOUND",
              "Scenario is unavailable in this workspace.",
            );
          if (source.scenario_status !== "draft")
            throw new ApiError(
              409,
              "SCENARIO_NOT_PREPARABLE",
              "Only a saved draft scenario can be prepared.",
            );
          if (source.scenario_version !== input.expectedScenarioRevision)
            throw new ApiError(
              409,
              "STALE_SCENARIO_REVISION",
              "This scenario changed. Reload its latest revision before preparing an assessment.",
            );

          const revisionRows =
            await db.execute(sql`select snapshot from operating_scenario_revisions
            where organisation_id=${org}::uuid and scenario_id=${scenarioId}::uuid
              and version=${input.expectedScenarioRevision}`);
          const revisionSnapshot = revisionRows.rows[0]?.snapshot as Row | undefined;
          if (!revisionSnapshot)
            throw new ApiError(
              409,
              "SCENARIO_REVISION_UNAVAILABLE",
              "The selected scenario revision is unavailable.",
            );

          const rawInputs = revisionSnapshot["model_inputs"];
          const rawSources = revisionSnapshot["input_sources"];
          const completeInputs = inferenceInputSchema.safeParse(rawInputs);
          if (!completeInputs.success) {
            const inputRecord =
              rawInputs && typeof rawInputs === "object"
                ? (rawInputs as Record<string, unknown>)
                : {};
            const missing = modelInputSpecification
              .filter(({ name }) => !(name in inputRecord))
              .map(({ name }) => name);
            const invalid = [
              ...new Set(
                completeInputs.error.issues.flatMap((issue) => {
                  const field = issue.path[0];
                  return typeof field === "string" && scenarioFieldNameSet.has(field)
                    ? [field]
                    : [];
                }),
              ),
            ];
            const detail = [...new Set([...missing, ...invalid])];
            throw new ApiError(
              422,
              "ASSESSMENT_INPUTS_INCOMPLETE",
              detail.length
                ? `All 18 inputs must be valid before preparation. Review: ${detail.join(", ")}.`
                : "All 18 inputs must be valid before preparation.",
            );
          }
          const completeSources = assessmentProvenanceSnapshotSchema.safeParse(rawSources);
          if (!completeSources.success) {
            const sourceRecord =
              rawSources && typeof rawSources === "object"
                ? (rawSources as Record<string, unknown>)
                : {};
            const missing = modelInputSpecification
              .filter(
                ({ name }) =>
                  typeof sourceRecord[name] !== "string" || !(sourceRecord[name] as string).trim(),
              )
              .map(({ name }) => name);
            throw new ApiError(
              422,
              "ASSESSMENT_PROVENANCE_INCOMPLETE",
              missing.length
                ? `Record a source note for each input before preparation. Review: ${missing.join(", ")}.`
                : "Each input requires a valid source note before preparation.",
            );
          }

          const existingRevision = await db.execute(sql`select * from engineering_assessments
            where organisation_id=${org}::uuid and scenario_id=${scenarioId}::uuid
              and source_scenario_revision=${input.expectedScenarioRevision}
              and model_version=${ASSESSMENT_MODEL_VERSION}`);
          if (existingRevision.rows[0])
            return { assessment: assessmentRecord(existingRevision.rows[0]), created: false };

          const snapshotInputs = completeInputs.data;
          const provenance = completeSources.data;
          const inputSnapshotSha256 = assessmentSnapshotHash(snapshotInputs, provenance);
          const inserted = await db.execute(sql`insert into engineering_assessments
            (organisation_id,project_id,asset_id,scenario_id,source_scenario_revision,
             input_snapshot,input_provenance_snapshot,input_snapshot_sha256,model_version,
             status,created_by_user_id,idempotency_key)
            values (${org}::uuid,${projectId}::uuid,${assetId}::uuid,${scenarioId}::uuid,
              ${input.expectedScenarioRevision},${JSON.stringify(snapshotInputs)}::jsonb,
              ${JSON.stringify(provenance)}::jsonb,${inputSnapshotSha256},${ASSESSMENT_MODEL_VERSION},
              'awaiting_scientific_authorization',${identity.userId}::uuid,${input.idempotencyKey}::uuid)
            returning *`);
          return { assessment: assessmentRecord(inserted.rows[0]!), created: true };
        },
        true,
      );
      res.setHeader("Cache-Control", "private, no-store");
      res
        .status(result.created ? 201 : 200)
        .json(assessmentPreparationResponseSchema.parse(result));
    },
  );
  router.get("/organisations/:organisationId/engineering-summary", async (req, res) => {
    const identity = await requireIdentity(authentication, req);
    const org = parseRequest(organisationParamsSchema, req.params).organisationId;
    const summary = await withOrganisation(database, identity, org, async (db) => {
      await authorize(db, org, "engineering.read");
      const [projectSummary, assetSummary, scenarioSummaryResult, assessmentSummaryResult] =
        await Promise.all([
          db.execute(sql`select
            (select count(*)::int from engineering_projects
              where organisation_id=${org}::uuid and deleted_at is null) as count,
            coalesce((select json_agg(to_jsonb(recent) order by recent.updated_at desc,recent.id desc)
              from (select * from engineering_projects
                where organisation_id=${org}::uuid and deleted_at is null
                order by updated_at desc,id desc limit 4) recent), '[]'::json) as recent`),
          db.execute(sql`select
            (select count(*)::int from pipeline_assets
              where organisation_id=${org}::uuid and deleted_at is null) as count,
            coalesce((select json_agg(to_jsonb(recent) order by recent.updated_at desc,recent.id desc)
              from (select * from pipeline_assets
                where organisation_id=${org}::uuid and deleted_at is null
                order by updated_at desc,id desc limit 4) recent), '[]'::json) as recent`),
          db.execute(sql`select
            (select count(*)::int from operating_scenarios s
              join pipeline_assets a on a.organisation_id=s.organisation_id and a.id=s.asset_id
              where s.organisation_id=${org}::uuid and a.deleted_at is null) as count,
            coalesce((select json_agg(to_jsonb(recent) order by recent.updated_at desc,recent.id desc)
              from (select s.id,s.organisation_id,s.asset_id,s.name,s.description,s.status,s.version,
                  s.created_by_user_id,s.updated_by_user_id,s.created_at,s.updated_at,
                  (select count(*)::int from jsonb_object_keys(s.model_inputs)) as provided_input_count
                from operating_scenarios s
                join pipeline_assets a on a.organisation_id=s.organisation_id and a.id=s.asset_id
                where s.organisation_id=${org}::uuid and a.deleted_at is null
                order by s.updated_at desc,s.id desc limit 4) recent), '[]'::json) as recent`),
          db.execute(sql`select
            (select count(*)::int from engineering_assessments
              where organisation_id=${org}::uuid) as count,
            coalesce((select json_agg(to_jsonb(recent) order by recent.created_at desc,recent.id desc)
              from (select * from engineering_assessments
                where organisation_id=${org}::uuid
                order by created_at desc,id desc limit 4) recent), '[]'::json) as recent`),
        ]);
      const projectRow = projectSummary.rows[0]!;
      const assetRow = assetSummary.rows[0]!;
      const scenarioRow = scenarioSummaryResult.rows[0]!;
      const assessmentRow = assessmentSummaryResult.rows[0]!;
      return {
        projects: {
          count: Number(projectRow["count"] ?? 0),
          recent: (projectRow["recent"] as Row[]).map((row) => record("projects", row)),
        },
        assets: {
          count: Number(assetRow["count"] ?? 0),
          recent: (assetRow["recent"] as Row[]).map((row) => record("assets", row)),
        },
        scenarios: {
          count: Number(scenarioRow["count"] ?? 0),
          recent: (scenarioRow["recent"] as Row[]).map(scenarioSummary),
        },
        assessments: {
          count: Number(assessmentRow["count"] ?? 0),
          recent: (assessmentRow["recent"] as Row[]).map(assessmentSummary),
        },
      };
    });
    res.json(engineeringSummarySchema.parse(summary));
  });
  for (const kind of ["projects", "assets"] as const) {
    const base = `/organisations/:organisationId/${kind}`;
    router.get(base, async (req, res) => {
      const identity = await requireIdentity(authentication, req);
      const org = parseRequest(organisationParamsSchema, req.params).organisationId;
      const query = parseRequest(
        kind === "projects"
          ? engineeringQuerySchema.omit({ projectId: true })
          : engineeringQuerySchema,
        req.query,
      );
      res.json(
        await withOrganisation(database, identity, org, async (db) => {
          await authorize(db, org, "engineering.read");
          const projectId = "projectId" in query ? query.projectId : undefined;
          const rows = (
            await db.execute(sql`select * from ${sql.identifier(tableNames[kind])}
          where organisation_id=${org}::uuid and deleted_at is null
          ${query.after ? sql`and id>${query.after}::uuid` : sql``}
          ${projectId ? sql`and project_id=${projectId}::uuid` : sql``}
          order by id limit ${query.limit + 1}`)
          ).rows;
          const items = rows.slice(0, query.limit).map((row) => record(kind, row));
          return (kind === "projects" ? projectListSchema : pipelineAssetListSchema).parse({
            items,
            nextCursor: rows.length > query.limit ? items.at(-1)!.id : null,
          });
        }),
      );
    });
    router.get(`${base}/:id`, async (req, res) => {
      const identity = await requireIdentity(authentication, req);
      const { organisationId: org, id } = parseRequest(engineeringParamsSchema, req.params);
      res.json(
        await withOrganisation(database, identity, org, async (db) => {
          await authorize(db, org, "engineering.read");
          const result = record(kind, await find(db, kind, org, id));
          if (kind !== "projects") return result;
          const names = await actorDisplayNames(
            db,
            org,
            [String(result.createdByUserId), String(result.updatedByUserId)],
            resolveDisplayNames,
          );
          return projectSchema.parse({
            ...result,
            createdByDisplayName: names.get(String(result.createdByUserId)),
            updatedByDisplayName: names.get(String(result.updatedByUserId)),
          });
        }),
      );
    });
    router.get(`${base}/:id/revisions`, async (req, res) => {
      const identity = await requireIdentity(authentication, req);
      const { organisationId: org, id } = parseRequest(engineeringParamsSchema, req.params);
      const query = parseRequest(engineeringQuerySchema.omit({ projectId: true }), req.query);
      res.json(
        await withOrganisation(database, identity, org, async (db) => {
          await authorize(db, org, "engineering.read");
          await find(db, kind, org, id, true);
          const rows = (
            await db.execute(sql`select * from ${sql.identifier(revisionNames[kind])}
          where organisation_id=${org}::uuid and record_id=${id}::uuid
          ${query.after ? sql`and version < (select version from ${sql.identifier(revisionNames[kind])} where organisation_id=${org}::uuid and record_id=${id}::uuid and id=${query.after}::uuid)` : sql``}
          order by version desc limit ${query.limit + 1}`)
          ).rows;
          const selectedRows = rows.slice(0, query.limit);
          const names =
            kind === "projects"
              ? await actorDisplayNames(
                  db,
                  org,
                  selectedRows.map((row) => String(row.changed_by_user_id)),
                  resolveDisplayNames,
                )
              : new Map<string, string>();
          const items = selectedRows.map((row) => ({
            id: row.id,
            organisationId: row.organisation_id,
            recordId: row.record_id,
            version: row.version,
            action: row.action,
            snapshot: record(kind, row.snapshot as Row),
            changedAt: iso(row.changed_at),
            changedByUserId: row.changed_by_user_id,
            ...(kind === "projects"
              ? { changedByDisplayName: names.get(String(row.changed_by_user_id)) }
              : {}),
          }));
          return (
            kind === "projects" ? projectRevisionListSchema : pipelineAssetRevisionListSchema
          ).parse({
            items,
            nextCursor: rows.length > query.limit ? items.at(-1)!.id : null,
          });
        }),
      );
    });
    router.post(base, async (req, res) => {
      const identity = await requireIdentity(authentication, req);
      const org = parseRequest(organisationParamsSchema, req.params).organisationId;
      const input =
        kind === "projects"
          ? parseRequest(projectInputSchema, req.body)
          : parseRequest(pipelineAssetInputSchema, req.body);
      res.status(201).json(
        await withOrganisation(
          database,
          identity,
          org,
          async (db) => {
            await authorize(db, org, "engineering.write");
            if ("projectId" in input) await find(db, "projects", org, input.projectId);
            const values = { organisation_id: org, ...fields(input) };
            const rows = await db.execute(sql`insert into ${sql.identifier(tableNames[kind])}
          (${sql.join(
            Object.keys(values).map((key) => sql.identifier(key)),
            sql`,`,
          )})
          values (${sql.join(
            Object.values(values).map((value) => sql`${value}`),
            sql`,`,
          )}) returning *`);
            return record(kind, rows.rows[0]!);
          },
          true,
        ),
      );
    });
    router.patch(`${base}/:id`, async (req, res) => {
      const identity = await requireIdentity(authentication, req);
      const { organisationId: org, id } = parseRequest(engineeringParamsSchema, req.params);
      const input =
        kind === "projects"
          ? parseRequest(projectUpdateSchema, req.body)
          : parseRequest(pipelineAssetUpdateSchema, req.body);
      res.json(
        await withOrganisation(
          database,
          identity,
          org,
          async (db) => {
            await authorize(db, org, "engineering.write");
            const previous = await find(db, kind, org, id);
            if (previous.version !== input.expectedVersion)
              throw new ApiError(
                409,
                "STALE_ENGINEERING_RECORD",
                "This record changed. Reload its latest revision before saving.",
              );
            if ("projectId" in input) await find(db, "projects", org, input.projectId);
            const assignments = Object.entries(fields(input)).map(
              ([key, value]) => sql`${sql.identifier(key)}=${value}`,
            );
            const result = await db.execute(sql`update ${sql.identifier(tableNames[kind])}
          set ${sql.join(assignments, sql`,`)},version=version+1
          where organisation_id=${org}::uuid and id=${id}::uuid and version=${input.expectedVersion} returning *`);
            return record(kind, result.rows[0]!);
          },
          true,
        ),
      );
    });
    router.delete(`${base}/:id`, async (req, res) => {
      const identity = await requireIdentity(authentication, req);
      const { organisationId: org, id } = parseRequest(engineeringParamsSchema, req.params);
      const input = parseRequest(engineeringVersionSchema, req.body);
      await withOrganisation(
        database,
        identity,
        org,
        async (db) => {
          await authorize(db, org, "engineering.delete");
          const previous = await find(db, kind, org, id);
          if (previous.version !== input.expectedVersion)
            throw new ApiError(
              409,
              "STALE_ENGINEERING_RECORD",
              "This record changed. Reload before deleting.",
            );
          if (kind === "projects") {
            const children = await db.execute(
              sql`select id from pipeline_assets where organisation_id=${org}::uuid and project_id=${id}::uuid and deleted_at is null limit 1`,
            );
            if (children.rows.length)
              throw new ApiError(
                409,
                "PROJECT_HAS_ASSETS",
                "Delete or move this project's assets before deleting the project.",
              );
          }
          await db.execute(sql`update ${sql.identifier(tableNames[kind])}
          set deleted_at=clock_timestamp(),version=version+1
          where organisation_id=${org}::uuid and id=${id}::uuid and version=${input.expectedVersion}`);
        },
        true,
      );
      res.status(204).end();
    });
  }
  return router;
}

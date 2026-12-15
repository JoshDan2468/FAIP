import { createHash, randomUUID } from "node:crypto";
import {
  assessmentExecutionResultSchema,
  assessmentProvenanceSnapshotSchema,
  hasOrganisationPermission,
  inferenceInputSchema,
  inferenceResponseSchema,
  modelInputSpecification,
  type AuthenticatedIdentity,
} from "@faip/contracts";
import { sql } from "drizzle-orm";
import { ZodError } from "zod";
import type { Database } from "../../database/client.js";
import { withOrganisation } from "../../database/context.js";
import type { InferenceClient } from "../../integrations/inference.js";
import { InferenceError } from "../../integrations/inference.js";
import { ApiError } from "../../shared/errors.js";
import type { RestrictedAssessmentDemo } from "./restricted-demo.js";

type EntitlementReader = {
  entitlements(
    identity: AuthenticatedIdentity,
    organisationId: string,
  ): Promise<{
    decisions: readonly { feature: string; allowed: boolean; reason: string }[];
  }>;
};

type WorkerClaim = {
  id: string;
  organisation_id: string;
  created_by_user_id: string;
  model_version: string;
  input_snapshot: unknown;
  input_provenance_snapshot: unknown;
  input_snapshot_sha256: string;
  execution_attempt_count: number;
  lease_id: string;
};

export type AssessmentExecutionDependencies = {
  applicationDatabase: Database;
  workerDatabase: Database;
  inference: Pick<InferenceClient, "predict">;
  entitlements: EntitlementReader;
  /** A server-side kill switch. Defaults off and must never be enabled in production. */
  enabled?: boolean;
  /** Required so a production caller cannot accidentally inherit development mode. */
  environment: "development" | "test" | "staging" | "production";
  /**
   * Background recheck. The production implementation must resolve the current
   * workspace entitlement; the fail-closed default prevents unattended runs.
   */
  workerEntitlement?: (organisationId: string, createdByUserId: string) => Promise<boolean>;
  maxJobsPerCycle?: number;
  restrictedDemo?: RestrictedAssessmentDemo;
};

export type AssessmentExecutionCycleResult = {
  claimed: number;
  completed: number;
  failed: number;
  deferred: number;
};

function executionAllowed(deps: AssessmentExecutionDependencies) {
  const environment = deps.environment;
  if (environment === "production" || environment === "staging" || deps.enabled !== true)
    throw new ApiError(
      503,
      "ASSESSMENT_EXECUTION_DISABLED",
      "Assessment execution is unavailable pending scientific authorization.",
    );
}

function assessmentSnapshotHash(inputs: Record<string, number>, sources: Record<string, string>) {
  const orderedInputs = Object.fromEntries(modelInputSpecification.map(({ name }) => [name, inputs[name]]));
  const orderedSources = Object.fromEntries(modelInputSpecification.map(({ name }) => [name, sources[name]]));
  return createHash("sha256")
    .update(JSON.stringify({ inputs: orderedInputs, provenance: orderedSources }))
    .digest("hex");
}

function safeResult(response: ReturnType<typeof inferenceResponseSchema.parse>) {
  return assessmentExecutionResultSchema.parse({
    modelVersion: response.modelVersion,
    classification: response.prediction.classification,
    severity: response.prediction.severity,
    riskLabel: response.prediction.risk_level,
    hydrateFlag: response.prediction.physics.hydrate_flag,
    maxSubcooling: response.prediction.physics.max_subcooling,
    transient: {
      time: response.prediction.transient.time,
      temperatureProfile: response.prediction.transient.temperature_profile,
      hydrateEquilibrium: response.prediction.transient.hydrate_equilibrium,
      maxSubcooling: response.prediction.transient.max_subcooling,
      minTemperature: response.prediction.transient.min_temperature,
    },
  });
}

function safeFailureCode(error: unknown) {
  if (error instanceof ZodError) return "INVALID_MODEL_RESPONSE";
  if (!(error instanceof InferenceError)) return "EXECUTION_FAILED";
  if (error.code === "UNAVAILABLE") return "MODEL_UNAVAILABLE";
  if (error.code === "TIMEOUT") return "MODEL_TIMEOUT";
  if (error.code === "INVALID_RESPONSE") return "INVALID_MODEL_RESPONSE";
  if (error.code === "MODEL_REJECTED" || error.code === "INVALID_INPUT") return "EXECUTION_FAILED";
  return "EXECUTION_FAILED";
}

function hasDatabaseCode(error: unknown, code: string) {
  if (!error || typeof error !== "object") return false;
  if ("code" in error && error.code === code) return true;
  if ("cause" in error && error.cause && typeof error.cause === "object"
    && "code" in error.cause && error.cause.code === code) return true;
  return false;
}

function databaseMessage(error: unknown): string {
  if (!error || typeof error !== "object") return "";
  if ("cause" in error && error.cause && typeof error.cause === "object" && "message" in error.cause)
    return String(error.cause.message);
  return "message" in error ? String(error.message) : "";
}

async function claimOne(database: Database, leaseId: string): Promise<WorkerClaim | null> {
  const result = await database.pool.query<WorkerClaim>(
    "select * from public.faip_assessment_claim($1::uuid,$2::integer)",
    [leaseId, 120],
  );
  return result.rows[0] ?? null;
}

export function createAssessmentExecutionEngine(dependencies: AssessmentExecutionDependencies) {
  const maxJobs = dependencies.maxJobsPerCycle ?? 10;
  if (!Number.isInteger(maxJobs) || maxJobs < 1 || maxJobs > 25)
    throw new Error("Invalid assessment execution batch size");
  const demoRequests = new Map<string, { started: number; requests: Set<string> }>();

  async function requestExecution(
    identity: AuthenticatedIdentity,
    organisationId: string,
    assessmentId: string,
    requestId: string,
  ) {
    executionAllowed(dependencies);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))
      throw new ApiError(400, "INVALID_REQUEST", "Invalid execution request identifier.");

    // Existing subscription policy intentionally returns model_validation_required.
    // No caller-provided flag can override that decision.
    const entitlements = await dependencies.entitlements.entitlements(identity, organisationId);
    const prediction = entitlements.decisions.find((item) => item.feature === "predictions.execute");
    const demoAllowed = dependencies.restrictedDemo
      ? await dependencies.restrictedDemo.authorize(identity, organisationId, assessmentId)
      : false;
    if (!prediction?.allowed && !demoAllowed)
      throw new ApiError(
        403,
        "MODEL_VALIDATION_REQUIRED",
        "Prediction execution remains unavailable pending scientific authorization.",
      );
    if (demoAllowed) {
      const now = Date.now();
      for (const [key, value] of demoRequests) if (now - value.started >= 60000) demoRequests.delete(key);
      const key = `${identity.userId}:${organisationId}`;
      const bucket = demoRequests.get(key) ?? { started: now, requests: new Set<string>() };
      if (!bucket.requests.has(requestId)) {
        if (bucket.requests.size >= 3 || (!demoRequests.has(key) && demoRequests.size >= 5000))
          throw new ApiError(429, "DEMONSTRATION_RATE_LIMITED", "Demonstration limit reached. Please wait before starting another analysis.");
        bucket.requests.add(requestId);
        demoRequests.set(key, bucket);
      }
    }

    return withOrganisation(
      dependencies.applicationDatabase,
      identity,
      organisationId,
      async (db) => {
        const roleResult = await db.execute(
          sql`select public.faip_organisation_role(${organisationId}::uuid) as role`,
        );
        const role = String(roleResult.rows[0]?.["role"] ?? "");
        if (!hasOrganisationPermission(role as "owner" | "admin" | "engineer" | "viewer", "engineering.write"))
          throw new ApiError(403, "PERMISSION_DENIED", "Engineering write permission required.");
        try {
          const queued = await db.execute(
            sql`select public.faip_assessment_enqueue(${organisationId}::uuid,${assessmentId}::uuid,${requestId}::uuid) as status`,
          );
          const status = String(queued.rows[0]?.["status"] ?? "");
          if (!status) throw new ApiError(503, "ASSESSMENT_EXECUTION_UNAVAILABLE", "Assessment execution is unavailable.");
          return { assessmentId, status, queued: status === "queued" };
        } catch (error) {
          if (error instanceof ApiError) throw error;
          if (hasDatabaseCode(error, "P0002"))
            throw new ApiError(404, "ASSESSMENT_NOT_FOUND", "Assessment not found.");
          if (hasDatabaseCode(error, "42501") && databaseMessage(error).includes("Scientific model approval required"))
            throw new ApiError(409, "SCIENTIFIC_APPROVAL_REQUIRED", "The assessment model version is not scientifically approved.");
          if (hasDatabaseCode(error, "42501"))
            throw new ApiError(403, "PERMISSION_DENIED", "Engineering execution permission required.");
          if (hasDatabaseCode(error, "P0003") || hasDatabaseCode(error, "23505"))
            throw new ApiError(409, "ASSESSMENT_EXECUTION_CONFLICT", "The assessment cannot accept this execution request.");
          throw new ApiError(503, "ASSESSMENT_EXECUTION_UNAVAILABLE", "Assessment execution is unavailable.");
        }
      },
      true,
    );
  }

  async function runCycle(): Promise<AssessmentExecutionCycleResult> {
    executionAllowed(dependencies);
    await checkAssessmentWorkerDatabase(dependencies.workerDatabase);
    const result: AssessmentExecutionCycleResult = { claimed: 0, completed: 0, failed: 0, deferred: 0 };
    await dependencies.workerDatabase.pool.query("select public.faip_assessment_reap_expired()");

    for (let index = 0; index < maxJobs; index += 1) {
      const claim = await claimOne(dependencies.workerDatabase, randomUUID());
      if (!claim) break;
      result.claimed += 1;

      try {
        const approval = await dependencies.workerDatabase.pool.query<{ approved: boolean }>(
          "select public.faip_assessment_model_is_approved($1) as approved",
          [claim.model_version],
        );
        const hasEntitlement = await (dependencies.workerEntitlement ?? (async () => false))(
          claim.organisation_id,
          claim.created_by_user_id,
        );
        const demoAllowed = await dependencies.restrictedDemo?.workerAuthorized(claim.id) ?? false;
        if (!(approval.rows[0]?.approved === true && hasEntitlement) && !demoAllowed) {
          await dependencies.workerDatabase.pool.query(
            "select public.faip_assessment_release($1::uuid,$2::uuid)",
            [claim.id, claim.lease_id],
          );
          result.deferred += 1;
          continue;
        }

        let inputs;
        let sources;
        try {
          inputs = inferenceInputSchema.parse(claim.input_snapshot);
          sources = assessmentProvenanceSnapshotSchema.parse(claim.input_provenance_snapshot);
        } catch {
          await dependencies.workerDatabase.pool.query(
            "select public.faip_assessment_fail($1::uuid,$2::uuid,$3)",
            [claim.id, claim.lease_id, "EXECUTION_FAILED"],
          );
          result.failed += 1;
          continue;
        }
        if (assessmentSnapshotHash(inputs, sources) !== claim.input_snapshot_sha256) {
          await dependencies.workerDatabase.pool.query(
            "select public.faip_assessment_fail($1::uuid,$2::uuid,$3)",
            [claim.id, claim.lease_id, "EXECUTION_FAILED"],
          );
          result.failed += 1;
          continue;
        }

        let output;
        try {
          const response = inferenceResponseSchema.parse(await dependencies.inference.predict(inputs));
          if (response.modelVersion !== claim.model_version)
            throw new InferenceError("INVALID_RESPONSE");
          output = safeResult(response);
        } catch (error) {
          await dependencies.workerDatabase.pool.query(
            "select public.faip_assessment_fail($1::uuid,$2::uuid,$3)",
            [claim.id, claim.lease_id, safeFailureCode(error)],
          );
          result.failed += 1;
          continue;
        }

        // A workspace entitlement or model approval may have been revoked while
        // the inference request was in flight. Do not persist a result afterward.
        const approvedAtCommit = await dependencies.workerDatabase.pool.query<{ approved: boolean }>(
          "select public.faip_assessment_model_is_approved($1) as approved",
          [claim.model_version],
        );
        const entitledAtCommit = await (dependencies.workerEntitlement ?? (async () => false))(
          claim.organisation_id,
          claim.created_by_user_id,
        );
        const demoAllowedAtCommit = await dependencies.restrictedDemo?.workerAuthorized(claim.id) ?? false;
        if (!(approvedAtCommit.rows[0]?.approved === true && entitledAtCommit) && !demoAllowedAtCommit) {
          await dependencies.workerDatabase.pool.query(
            "select public.faip_assessment_release($1::uuid,$2::uuid)",
            [claim.id, claim.lease_id],
          );
          result.deferred += 1;
          continue;
        }

        try {
          await dependencies.workerDatabase.pool.query(
            "select public.faip_assessment_complete($1::uuid,$2::uuid,$3,$4::jsonb)",
            [claim.id, claim.lease_id, claim.input_snapshot_sha256, JSON.stringify(output)],
          );
          result.completed += 1;
        } catch (error) {
          // A lease may have expired or been reclaimed while inference was running.
          // Never let a stale worker overwrite a newer attempt or completed result.
          if (!hasDatabaseCode(error, "P0003")) throw error;
          result.deferred += 1;
        }
      } catch (error) {
        if (hasDatabaseCode(error, "P0003")) {
          result.deferred += 1;
          continue;
        }
        // Database, authorization and response failures stay generic at the service boundary.
        throw new ApiError(503, "ASSESSMENT_EXECUTION_UNAVAILABLE", "Assessment execution is unavailable.");
      }
    }
    return result;
  }

  return { requestExecution, runCycle };
}

/** Verifies the worker login is separate and cannot read snapshots directly. */
export async function checkAssessmentWorkerDatabase(database: Database) {
  const role = await database.pool.query<{ safe: boolean }>(`
    SELECT pg_has_role(current_user,'faip_assessment_worker','MEMBER')
      AND NOT pg_has_role(current_user,'faip_runtime','MEMBER')
      AND NOT pg_has_role(current_user,'faip_auth','MEMBER')
      AND NOT pg_has_role(current_user,'faip_billing','MEMBER')
      AND NOT pg_has_role(current_user,'faip_payments','MEMBER')
      AND NOT pg_has_role(current_user,'faip_reporting','MEMBER')
      AND NOT pg_has_role(current_user,'faip_org_policy','MEMBER')
      AND NOT pg_has_role(current_user,'faip_assessment_policy','MEMBER')
      AND NOT pg_has_role(current_user,'faip_assessment_approver','MEMBER')
      AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreatedb AND NOT rolcreaterole
      AND NOT has_table_privilege(current_user,'public.engineering_assessments','SELECT')
      AND NOT has_table_privilege(current_user,'public.engineering_assessments','INSERT')
      AND NOT has_table_privilege(current_user,'public.engineering_assessments','UPDATE')
      AND NOT has_table_privilege(current_user,'public.engineering_assessments','DELETE')
      AND NOT has_table_privilege(current_user,'public.faip_scientific_model_approvals','SELECT')
      AND NOT has_table_privilege(current_user,'public.faip_scientific_model_approvals','INSERT')
      AND NOT has_table_privilege(current_user,'public.faip_scientific_model_approvals','UPDATE')
      AND NOT has_table_privilege(current_user,'public.faip_scientific_model_approvals','DELETE')
      AND NOT has_table_privilege(current_user,'public.audit_events','SELECT')
      AND NOT has_table_privilege(current_user,'public.audit_events','INSERT')
      AND NOT has_any_column_privilege(current_user,'public.auth_sessions','SELECT')
      AND NOT has_any_column_privilege(current_user,'public.organisation_memberships','SELECT')
      AND has_function_privilege(current_user,'public.faip_assessment_claim(uuid,integer)','EXECUTE')
      AND has_function_privilege(current_user,'public.faip_assessment_complete(uuid,uuid,text,jsonb)','EXECUTE')
      AND NOT has_function_privilege(current_user,'public.faip_assessment_enqueue(uuid,uuid,uuid)','EXECUTE') AS safe
    FROM pg_roles WHERE rolname=current_user`);
  const schema = await database.pool.query<{ safe: boolean }>(`
    SELECT count(*)=2 AND bool_and(relrowsecurity AND relforcerowsecurity) AS safe
    FROM pg_class WHERE oid=ANY(ARRAY[
      'public.engineering_assessments'::regclass,
      'public.faip_scientific_model_approvals'::regclass
    ])`);
  if (role.rows[0]?.safe !== true || schema.rows[0]?.safe !== true)
    throw new Error("Unsafe assessment worker principal or missing forced RLS");
}

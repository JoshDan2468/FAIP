import { sql } from "drizzle-orm";
import type { AuthenticatedIdentity } from "@faip/contracts";
import { assessmentDemoDiscoverySchema, modelInputSpecification } from "@faip/contracts";
import type { Database } from "../../database/client.js";
import { withOrganisation } from "../../database/context.js";
import { MODEL_DEMO_BASELINE } from "../admin/model-demo.js";

export const demonstrationLimitation =
  "Restricted internal demonstration using the original model baseline. Research-model outputs are not scientifically validated for operational engineering decisions. Units and operating limits remain unapproved.";

export type RestrictedAssessmentDemo = ReturnType<typeof createRestrictedAssessmentDemo>;

/** Only the disposable launcher supplies this policy. server.ts never enables it. */
export function createRestrictedAssessmentDemo(options: {
  applicationDatabase: Database;
  workerDatabase: Database;
  environment: "development" | "test" | "staging" | "production";
  disposable: boolean;
}) {
  if (!options.disposable || !["development", "test"].includes(options.environment))
    throw new Error("Restricted demonstrations require an explicit disposable development environment");
  const sources = Object.fromEntries(modelInputSpecification.map(({ name }) => [
    name, "Original model source baseline; internal demonstration only; not scientifically validated.",
  ]));
  return {
    async discovery(identity: AuthenticatedIdentity, organisationId: string) {
      const available = await withOrganisation(options.applicationDatabase, identity, organisationId, async db => {
        const result = await db.execute(sql`select public.faip_demo_operator_allowed(${organisationId}::uuid) as allowed`);
        return result.rows[0]?.allowed === true;
      });
      return assessmentDemoDiscoverySchema.parse(available
        ? { available: true, limitation: demonstrationLimitation, inputs: MODEL_DEMO_BASELINE, sources }
        : { available: false, limitation: demonstrationLimitation });
    },
    async authorize(identity: AuthenticatedIdentity, organisationId: string, assessmentId: string) {
      return withOrganisation(options.applicationDatabase, identity, organisationId, async db => {
        const result = await db.execute(sql`select public.faip_demo_request_allowed(${organisationId}::uuid,${assessmentId}::uuid) as allowed`);
        return result.rows[0]?.allowed === true;
      });
    },
    async workerAuthorized(assessmentId: string) {
      const result = await options.workerDatabase.pool.query<{ allowed: boolean }>(
        "select public.faip_demo_assessment_allowed($1::uuid) as allowed", [assessmentId],
      );
      return result.rows[0]?.allowed === true;
    },
  };
}

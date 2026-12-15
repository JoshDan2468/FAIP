import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema.js";
import type { Logger } from "pino";

export function createDatabase(connectionString: string, max = 10, logger?: Logger) {
  const pool = new pg.Pool({
    connectionString,
    max,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 10000,
    statement_timeout: 5000,
    query_timeout: 6000,
    application_name: "faip-api",
  });
  pool.on("error", () =>
    logger?.error({ code: "DATABASE_POOL_ERROR" }, "idle database connection failed"),
  );
  return { pool, db: drizzle(pool, { schema }), close: () => pool.end() };
}
export type Database = ReturnType<typeof createDatabase>;

export async function checkDatabase(database: Database) {
  const result = await database.pool.query<{ safe: boolean }>(`
    SELECT count(c.oid) = 23 AND bool_and(
      NOT r.rolsuper AND NOT r.rolbypassrls AND NOT r.rolcreaterole AND NOT r.rolcreatedb
      AND NOT pg_has_role(current_user, c.relowner, 'MEMBER')
      AND c.relrowsecurity AND c.relforcerowsecurity)
      AND has_table_privilege(current_user, 'public.users', 'SELECT')
      AND NOT pg_has_role(current_user, 'faip_auth', 'MEMBER')
      AND NOT pg_has_role(current_user, 'faip_reporting', 'MEMBER')
      AND NOT pg_has_role(current_user, 'faip_org_policy', 'MEMBER')
      AND NOT pg_has_role(current_user, 'faip_billing', 'MEMBER')
      AND NOT pg_has_role(current_user, 'faip_payments', 'MEMBER')
      AND NOT pg_has_role(current_user, 'faip_assessment_worker', 'MEMBER')
      AND NOT has_table_privilege(current_user, 'public.organisation_subscriptions', 'INSERT,UPDATE,DELETE')
      AND NOT has_table_privilege(current_user, 'public.subscription_seat_allocations', 'INSERT,UPDATE,DELETE')
      AND NOT has_table_privilege(current_user, 'public.subscription_usage_events', 'INSERT,UPDATE,DELETE')
      AND has_table_privilege(current_user, 'public.engineering_assessments', 'SELECT')
      AND has_table_privilege(current_user, 'public.engineering_assessments', 'INSERT')
      AND NOT has_table_privilege(current_user, 'public.engineering_assessments', 'UPDATE,DELETE')
      AND NOT has_table_privilege(current_user, 'public.faip_scientific_model_approvals', 'SELECT')
      AND NOT has_table_privilege(current_user, 'public.faip_scientific_model_approvals', 'INSERT')
      AND NOT has_table_privilege(current_user, 'public.faip_scientific_model_approvals', 'UPDATE')
      AND NOT has_table_privilege(current_user, 'public.faip_scientific_model_approvals', 'DELETE')
      AND has_function_privilege(current_user, 'public.faip_assessment_enqueue(uuid,uuid,uuid)', 'EXECUTE')
      AND NOT has_function_privilege(current_user, 'public.faip_assessment_claim(uuid,integer)', 'EXECUTE')
      AND has_function_privilege(current_user, 'public.faip_scenario_payload_valid(jsonb,jsonb)', 'EXECUTE')
      AND has_function_privilege(current_user, 'public.faip_assessment_payload_valid(jsonb,jsonb)', 'EXECUTE')
      AND NOT has_any_column_privilege(current_user, 'public.auth_accounts', 'SELECT')
      AND NOT has_any_column_privilege(current_user, 'public.auth_sessions', 'SELECT')
      AND NOT has_any_column_privilege(current_user, 'public.auth_two_factors', 'SELECT')
      AND NOT has_table_privilege(current_user, 'public.engineering_project_revisions', 'INSERT,UPDATE,DELETE')
      AND NOT has_table_privilege(current_user, 'public.pipeline_asset_revisions', 'INSERT,UPDATE,DELETE')
      AND has_function_privilege(current_user, 'public.faip_my_workspaces(integer,uuid)', 'EXECUTE')
      AND has_function_privilege(current_user, 'public.faip_create_workspace(text,text,text,text,text,text,text,text)', 'EXECUTE')
      AND has_function_privilege(current_user, 'public.faip_leave_organisation(uuid)', 'EXECUTE')
      AND NOT has_column_privilege(current_user, 'public.organisations', 'verification_status', 'UPDATE')
      AND has_table_privilege(current_user, 'public.organisation_memberships', 'SELECT') AS safe
    FROM unnest(ARRAY['users','organisations','organisation_memberships','organisation_invitations','audit_events','billing_plans','billing_plan_versions','plan_entitlements','organisation_subscriptions','subscription_seat_allocations','subscription_usage_events','sandbox_billing_accounts','sandbox_billing_operations','sandbox_billing_events','sandbox_billing_transactions','engineering_projects','pipeline_assets','engineering_project_revisions','pipeline_asset_revisions','operating_scenarios','operating_scenario_revisions','engineering_assessments','faip_scientific_model_approvals']) expected(name)
    LEFT JOIN pg_class c ON c.relname = expected.name AND c.relnamespace = 'public'::regnamespace
    JOIN pg_roles r ON r.rolname = current_user`);
  if (result.rows[0]?.safe !== true)
    throw new Error("Unsafe runtime role or incomplete required schema/migrations");
}

import type { Database } from "./client.js";
export async function checkIdentityDatabase(database: Database) {
  const result = await database.pool.query<{ safe: boolean }>(
    `SELECT count(c.oid)=7 AND bool_and(NOT r.rolsuper AND NOT r.rolbypassrls AND NOT r.rolcreatedb AND NOT r.rolcreaterole AND NOT pg_has_role(current_user,c.relowner,'MEMBER') AND c.relrowsecurity AND c.relforcerowsecurity) AND has_column_privilege(current_user,'public.users','country','UPDATE') AND has_column_privilege(current_user,'public.users','profile_version','UPDATE') AND NOT has_any_column_privilege(current_user,'public.organisations','SELECT') AND NOT has_any_column_privilege(current_user,'public.organisation_memberships','SELECT') AS safe FROM unnest(ARRAY['users','auth_sessions','auth_accounts','auth_verifications','auth_rate_limits','auth_two_factors','auth_mfa_sessions']) e(name) LEFT JOIN pg_class c ON c.relname=e.name AND c.relnamespace='public'::regnamespace JOIN pg_roles r ON r.rolname=current_user`,
  );
  if (result.rows[0]?.safe !== true)
    throw new Error("Unsafe identity database role or incomplete schema");
}

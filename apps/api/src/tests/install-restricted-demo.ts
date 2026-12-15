// Disposable fixture installation only. This is deliberately NOT a migration and
// is never imported by the production server or database migration runner.
import type pg from "pg";
import { MODEL_DEMO_BASELINE, MODEL_DEMO_MODEL_VERSION } from "../modules/admin/model-demo.js";

export async function installRestrictedAssessmentDemo(options: {
  owner: pg.Client;
  databaseName: string;
  operatorId: string;
  organisationId: string;
  expiresAt: Date;
  disposable: true;
}) {
  const { owner } = options;
  const current = await owner.query<{ name: string }>("select current_database() as name");
  if (options.disposable !== true || !/^faip_test_[a-f0-9]{16}$/.test(options.databaseName)
    || current.rows[0]?.name !== options.databaseName
    || options.expiresAt.getTime() <= Date.now()
    || options.expiresAt.getTime() > Date.now() + 8 * 3600000)
    throw new Error("Restricted demonstration installation requires its exact disposable fixture");
  await owner.query("BEGIN");
  try {
    await owner.query(`
      CREATE TABLE public.faip_internal_demo_grants(
        operator_id uuid NOT NULL REFERENCES public.users(id),
        organisation_id uuid NOT NULL REFERENCES public.organisations(id),
        model_version text NOT NULL,
        input_set_id text NOT NULL CHECK(length(btrim(input_set_id)) BETWEEN 1 AND 100),
        approved_inputs jsonb NOT NULL,
        expires_at timestamptz NOT NULL,
        PRIMARY KEY(operator_id,organisation_id,model_version,input_set_id)
      );
      CREATE TABLE public.faip_internal_demo_assessments(
        assessment_id uuid PRIMARY KEY REFERENCES public.engineering_assessments(id),
        enrolled_at timestamptz NOT NULL DEFAULT clock_timestamp()
      );
      ALTER TABLE public.faip_internal_demo_grants ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.faip_internal_demo_grants FORCE ROW LEVEL SECURITY;
      ALTER TABLE public.faip_internal_demo_assessments ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.faip_internal_demo_assessments FORCE ROW LEVEL SECURITY;
      CREATE POLICY demo_grants_policy_read ON public.faip_internal_demo_grants FOR SELECT TO faip_org_policy USING(true);
      CREATE POLICY demo_enrolment_read ON public.faip_internal_demo_assessments FOR SELECT TO faip_assessment_policy USING(true);
      CREATE POLICY demo_enrolment_insert ON public.faip_internal_demo_assessments FOR INSERT TO faip_assessment_policy WITH CHECK(true);
      GRANT SELECT ON public.faip_internal_demo_grants TO faip_org_policy;
      GRANT SELECT,INSERT ON public.faip_internal_demo_assessments TO faip_assessment_policy;
      REVOKE ALL ON public.faip_internal_demo_grants,public.faip_internal_demo_assessments FROM PUBLIC,faip_runtime,faip_auth,faip_assessment_worker;
      CREATE FUNCTION public.faip_demo_grant_matches(p_user uuid,p_org uuid,p_model text,p_inputs jsonb)
      RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
        SELECT EXISTS(SELECT FROM public.faip_internal_demo_grants g
          JOIN public.users u ON u.id=g.operator_id
          JOIN public.organisations o ON o.id=g.organisation_id
          JOIN public.organisation_memberships m ON m.user_id=g.operator_id AND m.organisation_id=g.organisation_id
          WHERE g.operator_id=p_user AND g.organisation_id=p_org AND g.model_version=p_model
            AND g.approved_inputs=p_inputs AND g.expires_at>clock_timestamp()
            AND u.status='active' AND u.email_verified_at IS NOT NULL AND NOT u.onboarding_required
            AND o.status='active' AND m.status='active' AND m.role IN('owner','admin','engineer'))
      $$;
      CREATE FUNCTION public.faip_demo_operator_allowed(p_org uuid)
      RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
        SELECT EXISTS(SELECT FROM public.faip_internal_demo_grants g
          WHERE g.operator_id=nullif(current_setting('app.user_id',true),'')::uuid
            AND g.organisation_id=p_org
            AND nullif(current_setting('app.organisation_id',true),'')::uuid=p_org
            AND public.faip_demo_grant_matches(g.operator_id,g.organisation_id,g.model_version,g.approved_inputs))
      $$;
      CREATE FUNCTION public.faip_demo_request_allowed(p_org uuid,p_id uuid)
      RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
        SELECT EXISTS(SELECT FROM public.engineering_assessments a WHERE a.id=p_id AND a.organisation_id=p_org
          AND nullif(current_setting('app.organisation_id',true),'')::uuid=p_org
          AND a.created_by_user_id=nullif(current_setting('app.user_id',true),'')::uuid
          AND public.faip_demo_grant_matches(a.created_by_user_id,a.organisation_id,a.model_version,a.input_snapshot))
      $$;
      CREATE FUNCTION public.faip_demo_assessment_allowed(p_id uuid)
      RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
        SELECT EXISTS(SELECT FROM public.engineering_assessments a
          JOIN public.faip_internal_demo_assessments d ON d.assessment_id=a.id
          WHERE a.id=p_id AND public.faip_demo_grant_matches(a.created_by_user_id,a.organisation_id,a.model_version,a.input_snapshot))
      $$;
      CREATE FUNCTION public.faip_demo_metadata(p_id uuid,p_metadata jsonb)
      RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
        SELECT CASE WHEN EXISTS(SELECT FROM public.faip_internal_demo_assessments WHERE assessment_id=p_id)
          THEN p_metadata || '{"demoOnly":true}'::jsonb ELSE p_metadata END
      $$;
      GRANT CREATE ON SCHEMA public TO faip_org_policy,faip_assessment_policy;
      ALTER FUNCTION public.faip_demo_grant_matches(uuid,uuid,text,jsonb) OWNER TO faip_org_policy;
      ALTER FUNCTION public.faip_demo_operator_allowed(uuid) OWNER TO faip_org_policy;
      ALTER FUNCTION public.faip_demo_request_allowed(uuid,uuid) OWNER TO faip_assessment_policy;
      ALTER FUNCTION public.faip_demo_assessment_allowed(uuid) OWNER TO faip_assessment_policy;
      ALTER FUNCTION public.faip_demo_metadata(uuid,jsonb) OWNER TO faip_assessment_policy;
      REVOKE CREATE ON SCHEMA public FROM faip_org_policy,faip_assessment_policy;
      REVOKE ALL ON FUNCTION public.faip_demo_grant_matches(uuid,uuid,text,jsonb),public.faip_demo_operator_allowed(uuid),
        public.faip_demo_request_allowed(uuid,uuid),public.faip_demo_assessment_allowed(uuid),public.faip_demo_metadata(uuid,jsonb) FROM PUBLIC;
      GRANT EXECUTE ON FUNCTION public.faip_demo_grant_matches(uuid,uuid,text,jsonb) TO faip_assessment_policy;
      GRANT EXECUTE ON FUNCTION public.faip_demo_operator_allowed(uuid),public.faip_demo_request_allowed(uuid,uuid) TO faip_runtime;
      GRANT EXECUTE ON FUNCTION public.faip_demo_assessment_allowed(uuid) TO faip_assessment_worker;
    `);
    await owner.query(
      "INSERT INTO public.faip_internal_demo_grants(operator_id,organisation_id,model_version,input_set_id,approved_inputs,expires_at) VALUES($1,$2,$3,'original-baseline',$4::jsonb,$5)",
      [options.operatorId, options.organisationId, MODEL_DEMO_MODEL_VERSION, JSON.stringify(MODEL_DEMO_BASELINE), options.expiresAt],
    );
    // Retain every existing lifecycle/immutability/lease/audit check. Only replace
    // version approval predicates with approval OR this exact enrolled demo row.
    // No global model_is_approved function or scientific approval row is changed.
    const functions = [
      "faip_engineering_assessment_guard()", "faip_assessment_enqueue(uuid,uuid,uuid)",
      "faip_assessment_claim(uuid,integer)", "faip_assessment_complete(uuid,uuid,text,jsonb)",
      "faip_assessment_fail(uuid,uuid,text)", "faip_assessment_release(uuid,uuid)", "faip_assessment_reap_expired()",
    ];
    for (const signature of functions) {
      const result = await owner.query<{ source: string }>("SELECT pg_get_functiondef($1::regprocedure) as source", [`public.${signature}`]);
      let source = result.rows[0]!.source;
      if (signature.startsWith("faip_engineering_assessment_guard")) {
        const pattern = /EXISTS\(SELECT FROM public\.faip_scientific_model_approvals a\s+WHERE a\.model_version=(NEW|OLD)\.model_version AND a\.status='approved'\)/g;
        let matches = 0;
        source = source.replace(pattern, (original, row: string) => { matches++; return `(${original} OR public.faip_demo_assessment_allowed(${row}.id))`; });
        if (matches !== 3) throw new Error("Unexpected assessment guard; refusing demo installation");
      } else {
        source = source.replace(/public\.faip_assessment_model_is_approved\((a\.)?model_version\)/g,
          (original, alias: string | undefined) => `(${original} OR public.faip_demo_assessment_allowed(${alias ?? ""}id))`);
      }
      if (signature.startsWith("faip_assessment_enqueue")) {
        const marker = "IF a.execution_request_id IS NOT NULL";
        if (!source.includes(marker)) throw new Error("Unexpected enqueue function");
        source = source.replace(marker, `IF public.faip_demo_request_allowed(p_org,p_id) THEN
          INSERT INTO public.faip_internal_demo_assessments(assessment_id) VALUES(p_id) ON CONFLICT DO NOTHING;
        END IF;
        ${marker}`);
      }
      source = wrapMetadata(source, signature.startsWith("faip_assessment_enqueue") ? "p_id"
        : signature.startsWith("faip_assessment_claim") ? "a.id"
          : signature.startsWith("faip_assessment_reap") ? "id" : "p_id");
      await owner.query(source);
    }
    await owner.query("COMMIT");
  } catch (error) {
    await owner.query("ROLLBACK");
    throw error;
  }
}

function wrapMetadata(source: string, id: string) {
  const marker = "execution_metadata=jsonb_build_object(";
  let cursor = 0;
  while ((cursor = source.indexOf(marker, cursor)) !== -1) {
    const start = cursor + "execution_metadata=".length;
    let end = start + "jsonb_build_object(".length;
    let depth = 1;
    for (; end < source.length && depth > 0; end++) {
      if (source[end] === "(") depth++;
      if (source[end] === ")") depth--;
    }
    if (depth) throw new Error("Unexpected lifecycle metadata expression");
    const replacement = `public.faip_demo_metadata(${id},${source.slice(start, end)})`;
    source = source.slice(0, start) + replacement + source.slice(end);
    cursor = start + replacement.length;
  }
  return source;
}
